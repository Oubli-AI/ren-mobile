package com.hiron.ren.voice

import com.hiron.ren.core.Settings
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.updateAndGet
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.Transient
import kotlinx.serialization.json.Json
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.IOException
import java.util.concurrent.atomic.AtomicInteger

/**
 * What one of the owner's ElevenLabs agents, the one for [mode], runs on for the person here: every model ElevenLabs offers
 * it, the owner's settings, and the person's own picks. Oubli's server keeps a pick with ElevenLabs, on the person's own
 * version of the agent, so it follows their account to Oubli desktop. It is kept here too, so the picker opens at once and a
 * conversation knows whether it opens on the owner's agent or on the person's version of it.
 */
internal class ElevenLabsPicks(
    private val mode: AgentMode,
    private val settings: Settings,
    private val http: OkHttpClient,
    private val scope: CoroutineScope,
) {
    /** [agent] as [userId] has it; [error] is why its models could not be read or a pick was not kept. */
    @Serializable
    data class State(val userId: String, val agent: ElevenLabsAgent? = null, @Transient val error: String? = null)

    private val _state = MutableStateFlow(
        settings.elevenLabs(mode)?.let { runCatching { JSON.decodeFromString<State>(it) }.getOrNull() } ?: State(userId()),
    )
    val state: StateFlow<State> = _state.asStateFlow()

    /** What the last conversation opened on. It keeps that to its end, so a pick made since counts from the next one. */
    @Volatile
    var opened: ElevenLabsSettings? = null
        private set

    /** Picks go out one after another, so ElevenLabs ends up with the last one, and a conversation waits for it. */
    private val saving = Mutex()
    private val picks = AtomicInteger()

    /** Reads the agent again, with what the person picked elsewhere. */
    suspend fun load() {
        saving.withLock {}
        read()
    }

    private suspend fun read() {
        val user = userId()
        val before = picks.get()
        show { if (it.userId == user) it else State(user) }
        try {
            val read = ask<ElevenLabsAgent>(user)
            // A pick made while this was on its way is the newer one.
            show { now -> if (now.userId != user) now else State(user, if (picks.get() == before) read else read.copy(mine = now.agent?.mine ?: read.mine)) }
        } catch (e: IOException) {
            show { if (it.userId == user) it.copy(error = e.message) else it }
        }
    }

    /** Keeps a pick. It shows at once, and goes back to what ElevenLabs has when ElevenLabs refuses it. */
    fun save(pick: ElevenLabsSettings) {
        val (user, agent) = _state.value
        if (agent == null || agent.mine == pick) return
        val number = picks.incrementAndGet()
        show { State(user, agent.copy(mine = pick)) }
        // Started at once, so the picks wait in the order they were made.
        val _ = scope.launch(start = CoroutineStart.UNDISPATCHED) {
            saving.withLock {
                // Of several picks made in a row, only the last goes out.
                if (picks.get() != number) return@withLock
                try {
                    send(user, pick)
                } catch (e: IOException) {
                    if (picks.get() != number) return@withLock
                    show { if (picks.get() == number) State(user, agent) else it }
                    read()
                    show { it.copy(error = e.message) }
                }
            }
        }
    }

    /** What opens a conversation on the person's own version; null for someone who picked nothing, who gets the owner's agent. */
    suspend fun session(): ElevenLabsSession? {
        saving.withLock {}
        val user = userId()
        if (_state.value.userId != user || _state.value.agent == null) read()
        val agent = _state.value.agent
        opened = agent?.mine
        return if (agent == null || agent.mine == agent.owners) null else ask(user, "/session")
    }

    /** The signed-in account's picks, as on Oubli desktop; signed out, this install's. */
    private fun userId(): String = settings.oubliUserId.ifEmpty { settings.userId }

    private fun show(change: (State) -> State) = settings.setElevenLabs(mode, JSON.encodeToString(_state.updateAndGet(change)))

    private suspend inline fun <reified T> ask(user: String, path: String = ""): T {
        val body = call(Request.Builder().url(address(path).newBuilder().addQueryParameter("user_id", user).build()))
        return try {
            JSON.decodeFromString<T>(body)
        } catch (e: SerializationException) {
            throw IOException("Oubli's server gave an answer this version can't read.", e)
        }
    }

    private suspend fun send(user: String, pick: ElevenLabsSettings) {
        val _ = call(Request.Builder().url(address()).put(JSON.encodeToString(Pick(user, pick)).toRequestBody("application/json".toMediaType())))
    }

    private fun address(path: String = "") = "${StrandsAgent.REN}/elevenlabs/${if (mode == AgentMode.Voice) "voice" else "text"}$path".toHttpUrl()

    /** Oubli's server's answer; a refusal is thrown in ElevenLabs' own words, where it gave them. */
    private suspend fun call(request: Request.Builder): String = withContext(Dispatchers.IO) {
        val answer = try {
            http.newCall(request.header(StrandsAgent.REN_TOKEN, settings.geminiToken).build()).execute()
        } catch (e: IOException) {
            throw IOException(StrandsAgent.COULD_NOT_REACH, e)
        }
        answer.use { response ->
            val body = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                throw IOException(runCatching { JSON.decodeFromString<Refusal>(body).detail }.getOrDefault("The workspace answered ${response.code}"))
            }
            body
        }
    }

    @Serializable
    private data class Pick(@SerialName("user_id") val userId: String, val settings: ElevenLabsSettings)

    @Serializable
    private data class Refusal(val detail: String)

    private companion object {
        /** ElevenLabs tells its kinds of backups apart by `preference`. */
        val JSON = Json {
            ignoreUnknownKeys = true
            classDiscriminator = "preference"
        }
    }
}
