package com.hiron.ren.voice

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.MediaPlayer
import android.util.Base64
import androidx.core.content.ContextCompat
import com.hiron.ren.BuildConfig
import com.hiron.ren.core.Activity
import com.hiron.ren.core.ChatMessage
import com.hiron.ren.core.RenState
import com.hiron.ren.core.RenVoice
import com.hiron.ren.core.RenStore
import com.hiron.ren.core.Settings
import com.hiron.ren.device.ScreenOperator
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okio.ByteString.Companion.toByteString
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.util.UUID
import java.util.concurrent.TimeUnit

/** One model in a provider's live catalogue on the workspace VM. */
public data class TextModel(val id: String, val ownedBy: String)

/** A provider's live models and the model the VM runs when none is chosen. */
public data class Catalogue(val models: List<TextModel>, val default: String)

/**
 * Ren's Strands agents on the workspace VM (`deploy/vm/gemini/app.py`), with the text model on Gemini, NVIDIA NIM,
 * Mistral or Telnyx: a text session is the Strands harness, a voice session a BidiAgent on Gemini Live with this phone's
 * microphone and speaker ([GeminiAudio]). Each opens a WebSocket with the user's id, their `perm_*` grants, the
 * provider, text model and reasoning level, and the agents reach the phone tools, `request_approval` and the searches
 * through the phone's MCP server. The chat is built from Strands' events ([GeminiEvents]).
 *
 * The user's id is the signed-in ren account's ([account]), so the agents journal into and search the same second
 * brain as ren's pages and the Context widget; signed out, it is this install's id.
 */
public class StrandsAgent(
    private val context: Context,
    private val settings: Settings,
    private val http: OkHttpClient,
    private val update: ((RenState) -> RenState) -> Unit,
    private val scope: CoroutineScope,
    private val account: () -> String,
) : Assistant {
    // Main thread only. Every start and stop moves [generation] on, so a stale callback can tell.
    private var generation = 0
    private var socket: WebSocket? = null
    private val wsHttp: OkHttpClient = http.newBuilder().pingInterval(WS_PING_SECONDS, TimeUnit.SECONDS).build()
    private val audio = GeminiAudio(scope)
    private var speaker: MediaPlayer? = null

    // The harness session the VM keeps this chat in. Every text session opens it by this id, so one that starts
    // again (the socket dropped, the app came back) resumes the chat from the VM's snapshot and buffered events.
    private var conversation = UUID.randomUUID().toString()
    private var lastSeq = 0
    private var inFlight = false
    private var reconnectNeeded = false
    private var reconnectAttempts = 0
    private var reconnectJob: Job? = null

    @Volatile
    override var mode: AgentMode? = null
        private set

    override fun start(mode: AgentMode, firstMessage: String?) {
        val preserveInFlight = mode == AgentMode.Text && (inFlight || firstMessage != null)
        stop()
        val gen = generation
        this.mode = mode
        this.inFlight = preserveInFlight
        update { it.copy(voice = mode == AgentMode.Voice) }
        if (mode == AgentMode.Voice && !hasMicrophone()) {
            fail(gen, RenAgent.NEEDS_MICROPHONE)
            return
        }
        val request = Request.Builder().url(url(mode)).header("Authorization", "Bearer ${settings.geminiToken}").build()
        // OkHttp holds messages sent before the connection opens and sends them once it does.
        socket = wsHttp.newWebSocket(request, listener(gen, mode)).also { live -> firstMessage?.let(live::send) }
    }

    override fun sendText(text: String): String {
        val id = said(text)
        inFlight = true
        val live = socket
        if (mode != AgentMode.Text || live == null || !live.send(text)) start(AgentMode.Text, firstMessage = text)
        return id
    }

    /** Reattaches an active text conversation after Android backgrounding or a transient socket drop. */
    public fun reconnectIfNeeded() {
        scope.launch(Dispatchers.Main) {
            if ((reconnectNeeded || inFlight) && mode == AgentMode.Text && socket == null) {
                reconnectAttempts = 0
                start(AgentMode.Text)
            }
        }
    }

    override fun switchMode(mode: AgentMode) {
        if (this.mode != mode) start(mode)
    }

    override fun stop() {
        generation++
        reconnectJob?.cancel()
        reconnectJob = null
        reconnectNeeded = false
        reconnectAttempts = 0
        inFlight = false
        val ending = socket
        socket = null
        audio.stop()
        speaker?.release()
        speaker = null
        mode = null
        ending?.close(NORMAL_CLOSURE, null)
        update { it.copy(activity = if (it.activity == Activity.Listening) Activity.Idle else it.activity, voice = false) }
    }

    /** The next session starts a new chat on the VM instead of resuming this one. */
    public fun newConversation() {
        conversation = UUID.randomUUID().toString()
        lastSeq = 0
        inFlight = false
        reconnectNeeded = false
    }

    override fun hasMicrophone(): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    /** The [provider]'s live models, as the VM lists them from the provider itself. */
    public suspend fun models(provider: Provider): Catalogue {
        val json = get(SERVICE.toHttpUrl().newBuilder().addPathSegment("models").addQueryParameter("provider", provider.strands).build())
        val models = json.getJSONArray("models")
        return Catalogue(
            (0 until models.length()).map { models.getJSONObject(it) }.map { TextModel(it.getString("id"), it.optString("owned_by")) },
            json.getString("default"),
        )
    }

    /** The reasoning levels [model] accepts, lowest first; empty when it has none to choose from. */
    public suspend fun efforts(provider: Provider, model: String): List<String> {
        val url = SERVICE.toHttpUrl().newBuilder().addPathSegment("efforts")
            .addQueryParameter("provider", provider.strands).addQueryParameter("model", model).build()
        val efforts = get(url).getJSONArray("efforts")
        return (0 until efforts.length()).map(efforts::getString)
    }

    /**
     * Ren's number answers with [provider], as the agent panel does: ElevenLabs' voice agent, or this service's voice
     * agent on Gemini Live with [provider]'s text model for its helpers (`PUT /gemini/answering`).
     */
    public suspend fun answerWith(provider: Provider): Unit = withContext(Dispatchers.IO) {
        val choice = JSONObject()
            .put("provider", provider.strands ?: "elevenlabs")
            .put("effort", settings.effort(provider))
            .put("user_id", account().ifEmpty { settings.userId })
            .apply { settings.textModel(provider)?.let { put("model", it) } }
            .apply { settings.renVoice?.takeIf { it.live }?.let { put("voice", it.id) } }
        val request = Request.Builder().url(SERVICE.toHttpUrl().newBuilder().addPathSegment("answering").build())
            .header("Authorization", "Bearer ${settings.geminiToken}")
            .put(choice.toString().toRequestBody("application/json".toMediaType()))
            .build()
        http.newCall(request).execute().use { response ->
            if (!response.isSuccessful) throw IOException("The workspace answered ${response.code}")
        }
    }

    private suspend fun get(url: HttpUrl): JSONObject = withContext(Dispatchers.IO) {
        http.newCall(Request.Builder().url(url).header("Authorization", "Bearer ${settings.geminiToken}").build()).execute().use { response ->
            val body = response.body?.string().orEmpty()
            if (!response.isSuccessful) throw IOException("The workspace answered ${response.code}")
            JSONObject(body)
        }
    }

    private fun url(mode: AgentMode): HttpUrl {
        val provider = settings.provider
        return SERVICE.toHttpUrl().newBuilder()
            .addPathSegment(if (mode == AgentMode.Voice) "voice" else "text")
            .addQueryParameter("conversation", conversation)
            .apply { if (mode == AgentMode.Text && lastSeq > 0) addQueryParameter("after", lastSeq.toString()) }
            .addQueryParameter("provider", provider.strands)
            .apply { settings.textModel(provider)?.let { addQueryParameter("model", it) } }
            .addQueryParameter("effort", settings.effort(provider))
            .addQueryParameter("user_id", account().ifEmpty { settings.userId })
            .apply { settings.workFolder?.let { addQueryParameter("work", it) } }
            .apply { voice(mode)?.let { addQueryParameter("voice", it.id).addQueryParameter("voice_provider", it.provider) } }
            .apply { settings.permissionVariables().forEach { (name, value) -> addQueryParameter(name, value) } }
            .build()
    }

    private fun listener(gen: Int, mode: AgentMode) = object : WebSocketListener() {
        override fun onOpen(webSocket: WebSocket, response: Response) {
            onMain(gen) {
                reconnectNeeded = false
                reconnectAttempts = 0
                if (mode == AgentMode.Voice) listen(gen, webSocket)
            }
        }

        override fun onMessage(webSocket: WebSocket, text: String) {
            val event = runCatching { JSONObject(text) }.getOrNull() ?: return
            if (mode == AgentMode.Voice) sound(gen, event)
            onMain(gen) {
                val seq = event.optInt("seq", 0)
                if (mode == AgentMode.Text && seq > 0) {
                    if (seq <= lastSeq) return@onMain
                    lastSeq = seq
                }
                if (event.has("stop_reason") || event.has("error")) inFlight = false
                if (event.has("speech")) speak(event.optString("speech"))
                if (event.optString("type") == "bidi_transcript_block" && event.optString("role") == "user") ScreenOperator.resume()
                update { GeminiEvents.apply(it, event) }
            }
        }

        override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
            onMain(gen) {
                if (mode == AgentMode.Text && code != NORMAL_CLOSE) {
                    detachAndReconnect(gen, ENDED_BY_WORKSPACE + reason.ifBlank { "code $code" })
                    return@onMain
                }
                stop()
                // Anything but a normal close is the workspace ending the conversation on an error.
                if (code != NORMAL_CLOSE) failed(ENDED_BY_WORKSPACE + reason.ifBlank { "code $code" })
            }
        }

        override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
            onMain(gen) {
                if (mode == AgentMode.Text) {
                    detachAndReconnect(gen, COULD_NOT_REACH)
                    return@onMain
                }
                stop()
                failed(COULD_NOT_REACH)
            }
        }
    }

    /** Detaches a dropped text socket without cancelling the server-owned turn and schedules replay reconnect. */
    private fun detachAndReconnect(gen: Int, error: String) {
        if (gen != generation) return
        socket = null
        reconnectNeeded = true
        if (!inFlight) return
        if (reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
            failed(error)
            return
        }
        val attempt = reconnectAttempts++
        val delayMs = RECONNECT_BASE_MS * (1L shl attempt.coerceAtMost(3))
        reconnectJob?.cancel()
        reconnectJob = scope.launch(Dispatchers.Main) {
            delay(delayMs)
            if (gen == generation && mode == AgentMode.Text && socket == null && inFlight) {
                val request = Request.Builder().url(url(AgentMode.Text)).header("Authorization", "Bearer ${settings.geminiToken}").build()
                socket = wsHttp.newWebSocket(request, listener(gen, AgentMode.Text))
            }
        }
    }

    /**
     * Ren's voice from Vibe: Gemini Live talks in it when it can; otherwise the VM reads each typed reply in it
     * (`speech` events), since Live speaks only Google's studio voices.
     */
    private fun voice(mode: AgentMode): RenVoice? = settings.renVoice?.takeIf { it.live == (mode == AgentMode.Voice) }

    /** Plays a typed reply the VM read aloud in Ren's voice. */
    private fun speak(speech: String) {
        val file = File(context.cacheDir, "ren-voice")
        file.writeBytes(Base64.decode(speech, Base64.DEFAULT))
        speaker?.release()
        speaker = MediaPlayer().apply {
            setDataSource(file.path)
            setOnPreparedListener { it.start() }
            prepareAsync()
        }
    }

    /** The microphone goes to the agent once the voice session is open. */
    private fun listen(gen: Int, webSocket: WebSocket) {
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            fail(gen, RenAgent.NEEDS_MICROPHONE)
            stop()
            return
        }
        audio.start(send = { webSocket.send(it.toByteString()) })
        update { it.copy(activity = Activity.Listening) }
    }

    /** The voice: Ren's audio plays as it arrives, and a barge-in drops what hasn't played. */
    private fun sound(gen: Int, event: JSONObject) {
        when (event.optString("type")) {
            "bidi_audio_delta" -> audio.play(Base64.decode(event.optString("audio"), Base64.DEFAULT))
            "bidi_audio_start" -> onMain(gen) { update { it.copy(activity = Activity.Idle) } }
            "bidi_barge_in", "bidi_response_stop" -> {
                if (event.optString("type") == "bidi_barge_in") audio.clear()
                onMain(gen) { update { it.copy(activity = Activity.Listening) } }
            }
            // `end_conversation` cancelled the agent.
            "bidi_connection_stop" -> onMain(gen) { stop() }
        }
    }

    private fun onMain(gen: Int, block: () -> Unit) {
        scope.launch(Dispatchers.Main) { if (gen == generation) block() }
    }

    /** Adds the user's typed message to the conversation; returns its id. */
    private fun said(text: String): String {
        // The user asking Ren anything lifts a Stop they pressed on the app operator.
        ScreenOperator.resume()
        val message = ChatMessage("agent:" + UUID.randomUUID().toString().take(12), true, text)
        update { it.copy(messages = it.messages + message, activity = Activity.Thinking, lastError = null) }
        return message.id
    }

    private fun fail(gen: Int, error: String) {
        if (gen != generation) return
        mode = null
        failed(error)
    }

    private fun failed(error: String) =
        update { RenStore.note(it.copy(lastError = error, activity = Activity.Failed), System.currentTimeMillis(), "error", error) }

    public companion object {
        /** The Strands service on the workspace VM, behind Caddy's bearer token. */
        public val SERVICE: String = "https://${BuildConfig.WORKSPACE_HOST}/gemini"
        public const val ENDED_BY_WORKSPACE: String = "The agents on the workspace ended the conversation: "
        private const val NORMAL_CLOSE = 1000
        public const val COULD_NOT_REACH: String = "Couldn't reach the agents on the workspace. Check your connection and try again."
        private const val NORMAL_CLOSURE = 1000
        private const val WS_PING_SECONDS = 20L
        private const val RECONNECT_BASE_MS = 1_500L
        private const val MAX_RECONNECT_ATTEMPTS = 5
    }
}
