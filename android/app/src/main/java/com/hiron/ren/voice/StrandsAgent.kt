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
import com.hiron.ren.core.RenStore
import com.hiron.ren.core.RenVoice
import com.hiron.ren.core.Settings
import com.hiron.ren.device.ScreenOperator
import io.ktor.client.HttpClient
import io.ktor.client.engine.cio.CIO
import io.ktor.client.plugins.HttpRequestRetry
import io.ktor.client.plugins.ResponseException
import io.ktor.client.plugins.expectSuccess
import io.ktor.client.plugins.sse.SSE
import io.ktor.client.plugins.sse.SSEClientException
import io.ktor.client.plugins.sse.sse
import io.ktor.client.request.get
import io.ktor.client.request.header
import io.ktor.client.request.parameter
import io.ktor.client.request.post
import io.ktor.client.request.setBody
import io.ktor.client.statement.bodyAsText
import io.ktor.http.ContentType
import io.ktor.http.HttpMethod
import io.ktor.http.HttpStatusCode
import io.ktor.http.contentType
import io.ktor.sse.ServerSentEvent
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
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
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/** One model in a provider's live catalogue on the workspace VM. */
public data class TextModel(val id: String, val ownedBy: String, val provider: Provider)

/** Every provider's live models, the model each runs when none is chosen, and why a provider's could not be read. */
public data class Catalogue(val models: List<TextModel>, val defaults: Map<Provider, String>, val errors: Map<Provider, String>)

/**
 * Oubli on the server, with the text model on Gemini, NVIDIA NIM, Mistral, DeepSeek, Telnyx or xAI:
 * - Text is the server's one Oubli, the same agent Oubli desktop talks to (Oubli's `POST /chat` with `device` `phone`, so
 *   the phone's tools are its own from the first message), while [ChatService] holds the active turn in the background. The
 *   answer comes back as the message's own stream. After it, or when the line drops, `GET /sessions/{id}/events` brings the
 *   rest, as Strands' guide has it (https://strandsagents.com/docs/user-guide/sdk/streaming/streaming-to-the-browser-guide/):
 *   Ktor's SSE client reconnects with `Last-Event-ID` until the server's 204. A message while Oubli works steers it
 *   (`POST /sessions/{id}/steer`); a reply to Oubli's question answers it (`interrupt_response`).
 * - Voice is the same Oubli's Live agent, a `BidiAgent` on Gemini Live (Oubli's `/bidi` with `device` `phone`, on the same
 *   conversation as text), with this phone's microphone and speaker ([GeminiAudio]).
 *
 * The user's id is the signed-in Oubli account's ([account]), so the agents journal into and search the same second
 * brain as Oubli's pages and the Context widget; signed out, it is this install's id.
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
    private var textJob: Job? = null
    private val audio = GeminiAudio(scope)

    override val presence: VoicePresence = VoicePresence()

    /** God's Eye View's tool calls waiting on their results, by id (the socket's thread adds and takes them). */
    private val globeCalls = ConcurrentHashMap<String, JSONObject>()

    private val _muted = MutableStateFlow(false)
    override val muted: StateFlow<Boolean> = _muted.asStateFlow()
    private var speaker: MediaPlayer? = null

    // Ktor's own clients for the chat. [once] posts a message, which never goes out twice. [again] asks again while the server is
    // away (HttpRequestRetry: no connection, a gateway's 502 to 504, or any failure to read) and, when a stream drops, goes on from
    // the last event with Last-Event-ID until the server's 204 (SSE).
    private val once = HttpClient(CIO) { install(SSE) }
    private val again = HttpClient(CIO) {
        install(SSE) { maxReconnectionAttempts = 1 }
        install(HttpRequestRetry) {
            retryIf(maxRetries = Int.MAX_VALUE) { request, response ->
                response.status.value in (if (request.method == HttpMethod.Get) 500..599 else 502..504)
            }
            retryOnException(retryOnTimeout = true)
            constantDelay()
        }
    }

    private var conversation = UUID.randomUUID().toString()
    private var conversationConfig: String? = null

    /** The chat after this one: a new one, or what the next message starts once the model or the work folder was changed. */
    private var nextConversation = UUID.randomUUID().toString()
    private var lastEventId = 0L

    /** The run the last event shown is from. */
    private var lastRun = ""
    private var inFlight = false

    /** What the user did last, until the server has it: what they do next, a message or Stop, goes out after it. */
    private var sending: Job? = null

    // The questions Oubli is waiting on (Strands interrupts); the user's next message answers them.
    @Volatile
    private var pendingInterrupts: List<String> = emptyList()

    @Volatile
    override var mode: AgentMode? = null
        private set

    /** Opens Gemini Live 1 Duplex for Ask Oubli's voice: the server's `ask` purpose, with the page [context] it is about. */
    public fun duplex(purpose: String, context: JSONObject = JSONObject()): Unit = open(AgentMode.Voice, null, purpose, context)

    override fun start(mode: AgentMode, firstMessage: String?): Unit = open(mode, firstMessage, null, JSONObject())

    private fun open(mode: AgentMode, firstMessage: String?, duplex: String?, context: JSONObject) {
        stop()
        val gen = generation
        this.mode = mode
        update { it.copy(voice = mode == AgentMode.Voice) }
        if (mode == AgentMode.Text) {
            if (firstMessage != null) launchTextTurn(gen, firstMessage)
            return
        }
        if (!hasMicrophone()) {
            fail(gen, RenAgent.NEEDS_MICROPHONE)
            return
        }
        presence.start()
        val request = Request.Builder().url(voiceUrl(duplex)).header(REN_TOKEN, settings.geminiToken).build()
        val opening = JSONObject().put("type", "context").put("context", context).toString()
        socket = http.newWebSocket(request, voiceListener(gen, firstMessage, opening))
    }

    override fun sendText(text: String): String {
        val id = said(text)
        if (mode == AgentMode.Voice) stop()
        if (!inFlight && changed()) newConversation()
        conversationConfig = currentConfigKey()
        mode = AgentMode.Text
        val gen = generation
        if (inFlight) {
            val conv = conversation
            val uid = currentUserId()
            val before = sending
            sending = scope.launch(Dispatchers.IO) {
                before?.join()
                val steered = runCatching { steer(conv, uid, text) }.getOrNull()
                onMain(gen) {
                    if (steered == null) {
                        launchTextTurn(gen, text)
                    } else if (steered.optString("status") == "applied") {
                        // The run was over by then, and the message started the next one.
                        val previous = textJob
                        textJob = scope.launch(Dispatchers.IO) {
                            previous?.cancel()
                            follow(gen, conv, uid)
                        }
                    }
                }
            }
            return id
        }
        launchTextTurn(gen, text)
        return id
    }

    override fun switchMode(mode: AgentMode) {
        if (this.mode != mode) start(mode)
    }

    override fun stop() {
        val cancelConv = if (mode == AgentMode.Text && inFlight) conversation else null
        val cancelUid = if (cancelConv != null) currentUserId() else null
        generation++
        val answer = textJob
        textJob = null
        inFlight = false
        val ending = socket
        socket = null
        audio.stop()
        presence.stop()
        _muted.value = false
        speaker?.release()
        speaker = null
        mode = null
        val _ = ending?.close(NORMAL_CLOSURE, null)
        update {
            it.copy(
                activity = if (it.activity == Activity.Listening || cancelConv != null) Activity.Idle else it.activity,
                forceStopReason = null,
                voice = false,
            )
        }
        val before = sending
        sending = scope.launch(Dispatchers.IO) {
            before?.join()
            answer?.cancel()
            if (cancelConv != null && cancelUid != null) {
                val _ = runCatching { tell(cancelConv, "cancel", JSONObject().put("user_id", cancelUid)) }
            }
        }
    }

    /** The next session starts a new chat on the VM instead of resuming this one. */
    public fun newConversation() {
        conversation = nextConversation
        nextConversation = UUID.randomUUID().toString()
        conversationConfig = null
        lastEventId = 0L
        inFlight = false
        sending = null
        pendingInterrupts = emptyList()
    }

    override fun hasMicrophone(): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    private val _catalogue = MutableStateFlow<Catalogue?>(null)

    /** Every provider's models as [readModels] last found them; null until it has. */
    public val catalogue: StateFlow<Catalogue?> = _catalogue.asStateFlow()

    /**
     * Reads every provider's live models, as Oubli lists them from each provider itself (Oubli's `GET /models`). When it can't,
     * the ones it found before stay, with the reason under every provider.
     */
    public suspend fun readModels() {
        _catalogue.value = try {
            catalogue(get("$REN/models".toHttpUrl()))
        } catch (e: Exception) {
            if (e is CancellationException) throw e
            val reason = e.message ?: COULD_NOT_REACH
            (_catalogue.value ?: Catalogue(emptyList(), emptyMap(), emptyMap())).copy(errors = Provider.entries.filter { it.strands != null }.associateWith { reason })
        }
    }

    private fun catalogue(json: JSONObject): Catalogue {
        val models = json.getJSONArray("data")
        fun of(name: String) = Provider.entries.find { it.strands == name }
        fun named(key: String) = json.optJSONObject(key)?.let { all -> all.keys().asSequence().mapNotNull { id -> of(id)?.let { it to all.getString(id) } }.toMap() }.orEmpty()
        return Catalogue(
            (0 until models.length()).map { models.getJSONObject(it) }
                .mapNotNull { model -> of(model.optString("provider"))?.let { TextModel(model.getString("id"), model.optString("owned_by"), it) } },
            named("defaults"), named("errors"),
        )
    }

    /** The reasoning levels [model] accepts, lowest first; empty when it has none to choose from. */
    public suspend fun efforts(provider: Provider, model: String): List<String> {
        val url = "$REN/models".toHttpUrl().newBuilder().addPathSegments(model).addPathSegment("efforts")
            .addQueryParameter("provider", provider.strands).build()
        val efforts = get(url).getJSONArray("efforts")
        return (0 until efforts.length()).map(efforts::getString)
    }

    /**
     * Oubli's number answers with [provider], as the agent panel does: ElevenLabs' voice agent, or Oubli's Live agent
     * (Oubli's `PUT /call/answering`).
     */
    public suspend fun answerWith(provider: Provider): Unit = withContext(Dispatchers.IO) {
        val choice = JSONObject()
            .put("provider", provider.strands ?: "elevenlabs")
            .put("user_id", currentUserId())
            .apply { settings.renVoice?.takeIf { it.live }?.let { val _ = put("voice", it.id) } }
        val request = Request.Builder().url("$REN/call/answering")
            .header(REN_TOKEN, settings.geminiToken)
            .put(choice.toString().toRequestBody(JSON_MEDIA_TYPE))
            .build()
        http.newCall(request).execute().use { response ->
            if (!response.isSuccessful) throw IOException("The workspace answered ${response.code}")
        }
    }

    /**
     * Has the server build the next message's agent and connect its tools ahead of it, so the message goes straight to the
     * model: Oubli's `POST /chat` with `action` `prepare`, as Oubli desktop's panel sends it when a chat opens or its model
     * changes. Until a chat's first message the server follows what is chosen here. Nothing waits for the answer, and
     * nothing is sent while Oubli is at work or talking.
     */
    public fun prepare() {
        if (settings.provider.strands == null || inFlight || mode == AgentMode.Voice) return
        val body = chat(if (changed()) nextConversation else conversation).put("action", "prepare")
        val request = Request.Builder().url("$REN/chat")
            .header(REN_TOKEN, settings.geminiToken)
            .post(body.toString().toRequestBody(JSON_MEDIA_TYPE))
            .build()
        scope.launch(Dispatchers.IO) { val _ = runCatching { http.newCall(request).execute().close() } }
    }

    /** What `POST /chat` says of the chat [conv]: whose it is, and what its agent is built from. */
    private fun chat(conv: String): JSONObject {
        val provider = settings.provider
        return JSONObject()
            .put("session_id", conv)
            .put("user_id", currentUserId())
            .put("device", "phone")
            .put("provider", requireNotNull(provider.strands) { "StrandsAgent requires a Strands provider, got $provider" })
            .put("model", settings.textModel(provider).orEmpty())
            .put("reasoning_effort", settings.effort(provider).takeUnless { it == Settings.AUTO } ?: JSONObject.NULL)
            .put("work", settings.workFolder ?: JSONObject.NULL)
    }

    private fun launchTextTurn(gen: Int, text: String) {
        val conv = conversation
        val uid = currentUserId()
        val answering = pendingInterrupts
        pendingInterrupts = emptyList()
        val payload = chat(conv).apply {
            if (answering.isEmpty()) {
                val _ = put("message", text)
            } else {
                val responses = JSONArray(answering.map { JSONObject().put("interruptId", it).put("response", text) })
                val _ = put("action", "interrupt_response").put("interrupt_responses", responses)
            }
        }

        inFlight = true
        val before = sending
        val previous = textJob
        val taken = Job()
        sending = taken
        val turn = scope.launch(Dispatchers.IO) {
            before?.join()
            // The one before shows nothing more from here on. Joining it too would wait for Ktor's next try to connect, up to 3 seconds.
            previous?.cancel()
            try {
                once.sse(
                    urlString = "$REN/chat",
                    request = {
                        method = HttpMethod.Post
                        header(REN_TOKEN, settings.geminiToken)
                        contentType(ContentType.Application.Json)
                        setBody(payload.toString())
                    },
                ) {
                    val _ = taken.complete()
                    incoming.collect { show(gen, it) }
                }
            } catch (e: SSEClientException) {
                val status = e.response?.status?.value
                val delivered = taken.isCompleted || when (status) {
                    // Oubli is at work on the chat already: the message goes to it, like any other written meanwhile.
                    409 -> runCatching { steer(conv, uid, text) }.isSuccess
                    in 400..499 -> false
                    // The line went before the answer came. The server has the message if the chat has a run the phone hasn't seen.
                    else -> runCatching { isNew(snapshot(once, conv, uid)) }.getOrDefault(false)
                }
                val _ = taken.complete()
                if (!delivered) {
                    // As far as the phone can tell, the message isn't in the chat: the user reads why, and a question it answered still waits.
                    onMain(gen) {
                        inFlight = status == 409
                        pendingInterrupts = answering
                        failed(if (status in 400..499) ENDED_BY_WORKSPACE + "HTTP $status" else COULD_NOT_REACH)
                    }
                    // Once the server answers again, it can turn out to have it, or to be at work still on what came before.
                    val chat = runCatching { snapshot(again, conv, uid) }.getOrNull() ?: return@launch
                    if (!chat.optBoolean("active") && !isNew(chat)) return@launch
                }
            }
            follow(gen, conv, uid)
        }
        val _ = turn.invokeOnCompletion { taken.complete() }
        textJob = turn
    }

    /**
     * Follows the chat from the last event shown until the server has nothing more to come: the rest of a run whose stream
     * dropped, and the run that a message Oubli hadn't read yet starts next (`GET /sessions/{conversation}/events`).
     */
    private suspend fun follow(gen: Int, conv: String, uid: String) {
        var whole = true
        try {
            do {
                try {
                    again.sse(
                        urlString = "$REN/sessions/$conv/events",
                        request = {
                            header(REN_TOKEN, settings.geminiToken)
                            parameter("user_id", uid)
                            parameter("after", lastEventId)
                        },
                    ) {
                        // 204 is the server's word that nothing more comes. Ktor heeds it only from its second request on.
                        if (call.response.status != HttpStatusCode.NoContent) incoming.collect { show(gen, it) }
                    }
                } catch (_: SSEClientException) {
                    // Refused: the server no longer has what came after that event (409 `replay_overflow`). The chat's snapshot says
                    // where to go on, and brings the whole turn at its end.
                    whole = false
                }
            } while (!whole && hydrate(gen, snapshot(again, conv, uid)))
        } catch (refused: ResponseException) {
            onMain(gen) {
                if (inFlight) {
                    inFlight = false
                    failed(ENDED_BY_WORKSPACE + "HTTP ${refused.response.status.value}")
                }
            }
        }
    }

    /** The chat as the server has it (`GET /sessions/{conversation}`). */
    private suspend fun snapshot(client: HttpClient, conv: String, uid: String): JSONObject = JSONObject(
        client.get("$REN/sessions/$conv") {
            header(REN_TOKEN, settings.geminiToken)
            parameter("user_id", uid)
            expectSuccess = true
        }.bodyAsText(),
    )

    /** Whether the chat's last run, in its [snapshot], is one the phone has shown nothing of. */
    private fun isNew(snapshot: JSONObject): Boolean = !snapshot.isNull("run_id") && snapshot.optString("run_id") != lastRun

    /** Takes the chat from its [snapshot]: while Oubli works (true), where to follow it from; once it is done, the whole turn. */
    private fun hydrate(gen: Int, snapshot: JSONObject): Boolean {
        val sequence = snapshot.optLong("sequence")
        // A run the phone has shown nothing of answers the message it took for lost.
        if (isNew(snapshot)) onMain(gen) { update { it.copy(lastError = null) } }
        lastRun = snapshot.optString("run_id")
        if (snapshot.optBoolean("active")) {
            lastEventId = lastEventId.coerceIn(snapshot.optLong("replay_after"), sequence)
            return true
        }
        lastEventId = sequence
        onMain(gen) {
            pendingInterrupts = interruptIds(snapshot.optJSONArray("interrupts"))
            if (inFlight && snapshot.optString("status") == "completed") speak(gen, snapshot.optJSONObject("result"))
            inFlight = false
            update { GeminiEvents.applySnapshot(it, snapshot) }
        }
        return false
    }

    private fun show(gen: Int, sent: ServerSentEvent) {
        sent.id?.toLongOrNull()?.let { lastEventId = it }
        val event = runCatching { JSONObject(sent.data.orEmpty()) }.getOrNull() ?: return
        lastRun = event.optString("run_id")
        val type = event.optString("type")
        onMain(gen) {
            if (type == "interrupt") pendingInterrupts = interruptIds(event.optJSONArray("interrupts"))
            if (type == "run_started") inFlight = true
            if (type == "run_finished") {
                inFlight = false
                if (event.optString("status") == "completed") speak(gen, event.optJSONObject("result"))
            }
            update { GeminiEvents.apply(it, event) }
        }
    }

    private fun interruptIds(interrupts: JSONArray?): List<String> =
        (0 until (interrupts?.length() ?: 0)).mapNotNull { interrupts?.optJSONObject(it)?.optString("id")?.takeIf(String::isNotEmpty) }

    private fun extractReplyText(result: JSONObject?): String {
        val content = result?.optJSONObject("message")?.optJSONArray("content") ?: return ""
        return (0 until content.length()).mapNotNull(content::optJSONObject)
            .filter { it.has("text") }
            .joinToString("") { it.optString("text") }
            .trim()
    }

    /** Reads the reply in [result] aloud, when the voice chosen in Vibe isn't one of Gemini Live's. */
    private fun speak(gen: Int, result: JSONObject?) {
        val chosen = voice(AgentMode.Text) ?: return
        val reply = extractReplyText(result)
        if (reply.isBlank()) return
        val body = JSONObject()
            .put("voice_provider", chosen.provider)
            .put("voice", chosen.id)
            .put("text", reply)
        val request = Request.Builder()
            .url("$REN/vibe/speak")
            .header(REN_TOKEN, settings.geminiToken)
            .post(body.toString().toRequestBody(JSON_MEDIA_TYPE))
            .build()
        scope.launch(Dispatchers.IO) {
            val bytes = runCatching {
                http.newCall(request).execute().use { response ->
                    if (!response.isSuccessful) null else response.body?.bytes()
                }
            }.getOrNull() ?: return@launch
            onMain(gen) { playAudio(bytes) }
        }
    }

    /** Gives Oubli [text] while it works on [conv]: it reads it at its next step, or starts the next run with it (`applied`). */
    private suspend fun steer(conv: String, uid: String, text: String): JSONObject = tell(
        conv, "steer", JSONObject().put("user_id", uid).put("message", text).put("steering_id", UUID.randomUUID().toString()),
    )

    /** Posts [body] to the chat's [action] until the server answers: it takes a steer once, by its id, and Stop can be said twice. */
    private suspend fun tell(conv: String, action: String, body: JSONObject): JSONObject = JSONObject(
        again.post("$REN/sessions/$conv/$action") {
            header(REN_TOKEN, settings.geminiToken)
            contentType(ContentType.Application.Json)
            setBody(body.toString())
            expectSuccess = true
        }.bodyAsText(),
    )

    private suspend fun get(url: HttpUrl): JSONObject = withContext(Dispatchers.IO) {
        val request = Request.Builder().url(url)
            .header(REN_TOKEN, settings.geminiToken)
            .build()
        val answer = try {
            http.newCall(request).execute()
        } catch (e: IOException) {
            throw IOException(COULD_NOT_REACH, e)
        }
        answer.use { response ->
            val body = response.body?.string().orEmpty()
            if (!response.isSuccessful) throw IOException(runCatching { JSONObject(body).getString("detail") }.getOrDefault("The workspace answered ${response.code}"))
            JSONObject(body)
        }
    }

    private fun currentUserId(): String = account().ifEmpty { settings.userId }

    /** What was chosen since this chat's last message differs from what its agent runs on. */
    private fun changed(): Boolean = conversationConfig?.let { it != currentConfigKey() } ?: false

    private fun currentConfigKey(): String {
        val provider = settings.provider
        return listOf(
            provider.strands.orEmpty(),
            settings.textModel(provider).orEmpty(),
            settings.effort(provider),
            settings.workFolder.orEmpty(),
        ).joinToString("|")
    }

    /** [duplex] is Duplex's purpose; without it the voice agent is Gemini Live 1, the server's default. */
    private fun voiceUrl(duplex: String? = null): HttpUrl =
        "$REN/bidi".toHttpUrl().newBuilder()
            .apply { duplex?.let { val _ = addQueryParameter("model", DUPLEX).addQueryParameter("purpose", it) } }
            .addQueryParameter("device", "phone")
            .addQueryParameter("session_id", conversation)
            .addQueryParameter("user_id", currentUserId())
            .apply { settings.workFolder?.let { val _ = addQueryParameter("work", it) } }
            .apply { voice(AgentMode.Voice)?.let { val _ = addQueryParameter("voice", it.id) } }
            .build()

    /** [first], when set, is the user's first message, sent before the microphone (a call alert being answered). */
    private fun voiceListener(gen: Int, first: String?, opening: String) = object : WebSocketListener() {
        override fun onOpen(webSocket: WebSocket, response: Response) {
            val _ = webSocket.send(first?.let { JSONObject().put("text", it) }?.toString() ?: opening)
            onMain(gen) { listen(gen, webSocket) }
        }

        override fun onMessage(webSocket: WebSocket, text: String) {
            val event = runCatching { JSONObject(text) }.getOrNull() ?: return
            sound(gen, event)
            onMain(gen) {
                shown(event)
                if (event.optString("type") == "bidi_transcript_block" && event.optString("role") == "user") ScreenOperator.resume()
                update { GeminiEvents.apply(it, event) }
            }
        }

        override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
            onMain(gen) {
                stop()
                if (code != NORMAL_CLOSURE) failed(ENDED_BY_WORKSPACE + reason.ifBlank { "code $code" })
            }
        }

        override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
            onMain(gen) {
                stop()
                failed(COULD_NOT_REACH)
            }
        }
    }

    /**
     * Oubli's voice from Vibe: Gemini Live talks in it when it can; otherwise the VM reads each typed reply in it
     * (`POST /gemini/vibe/speak`), since Live speaks only Google's studio voices.
     */
    private fun voice(mode: AgentMode): RenVoice? = settings.renVoice?.takeIf { it.live == (mode == AgentMode.Voice) }

    /** Plays a typed reply the VM read aloud in Oubli's voice. */
    private fun playAudio(bytes: ByteArray) {
        val file = File(context.cacheDir, "ren-voice")
        file.writeBytes(bytes)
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
        audio.start(send = {
            if (!_muted.value) {
                presence.heard(it)
                val _ = webSocket.send(audioFrame(it))
            }
        }, played = { pcm, more ->
            presence.audio(pcm)
            presence.speaking(more)
        })
        update { it.copy(activity = Activity.Listening) }
    }

    /** The voice: Oubli's audio plays as it arrives, and a barge-in drops what hasn't played. */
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

    /** The voice screen follows the session: ready, and the agent's tools. */
    private fun shown(event: JSONObject) {
        when (event.optString("type")) {
            "ready" -> presence.connected()
            "bidi_tool_use_blocks" -> event.optJSONArray("tool_uses")?.let { uses ->
                for (use in (0 until uses.length()).mapNotNull(uses::optJSONObject)) {
                    val id = use.optString("toolUseId").ifEmpty { continue }
                    if (use.optString("name").startsWith(GLOBE_TOOLS)) globeCalls[id] = use
                    presence.toolStarted(id)
                }
            }
            "tool_result" -> event.optJSONObject("tool_result")?.let { result ->
                val id = result.optString("toolUseId")
                // The view goes to the voice screen's globe drawer, as the chat's does.
                globeCalls.remove(id)?.let { use ->
                    presence.globe(JSONObject().put("id", id).put("name", use.optString("name")).put("input", use.opt("input") ?: JSONObject())
                        .put("status", result.optString("status")).put("content", result.optJSONArray("content") ?: JSONArray()).toString())
                }
                presence.toolEnded(id)
            }
            "bidi_tool_cancel" -> event.optJSONArray("tool_use_ids")?.let { ids -> for (i in 0 until ids.length()) presence.toolEnded(ids.optString(i)) }
        }
    }

    /** Stops sending the microphone to Gemini Live, or starts again. */
    override fun mute(on: Boolean) {
        if (mode == AgentMode.Voice) _muted.value = on
    }

    /** Drops what hasn't played yet, as a barge-in does. */
    override fun cutIn() {
        if (mode == AgentMode.Voice) audio.clear()
    }

    private fun onMain(gen: Int, block: () -> Unit) {
        scope.launch(Dispatchers.Main) { if (gen == generation) block() }
    }

    /** Adds the user's typed message to the conversation; returns its id. */
    private fun said(text: String): String {
        // The user asking Oubli anything lifts a Stop they pressed on the app operator.
        ScreenOperator.resume()
        val message = ChatMessage("agent:" + UUID.randomUUID().toString().take(12), true, text)
        update { it.copy(messages = it.messages + message, activity = Activity.Thinking, lastError = null, forceStopReason = null) }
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
        /** Oubli on the server, the one agent Oubli desktop talks to; it checks Oubli's pass in `X-Ren-Token`. */
        public val REN: String = "https://${BuildConfig.WORKSPACE_HOST}"
        internal const val REN_TOKEN: String = "X-Ren-Token"

        private const val DUPLEX = "gemini-live-duplex-1"

        /** Strands names the globe's MCP tools `globe_*` (Oubli desktop's src/lib/globe.ts). */
        private const val GLOBE_TOOLS = "globe_"

        /** A microphone chunk as `/bidi` takes it: `{"audio_delta":{"source":{"bytes":<base64 PCM>}}}`. */
        internal fun audioFrame(pcm: ByteArray): String =
            JSONObject().put("audio_delta", JSONObject().put("source", JSONObject().put("bytes", Base64.encodeToString(pcm, Base64.NO_WRAP)))).toString()
        public const val ENDED_BY_WORKSPACE: String = "The agents on the workspace ended the conversation: "
        public const val COULD_NOT_REACH: String = "Couldn't reach the agents on the workspace. Check your connection and try again."
        private const val NORMAL_CLOSURE = 1000
        private val JSON_MEDIA_TYPE = "application/json".toMediaType()
    }
}
