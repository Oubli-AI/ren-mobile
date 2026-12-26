package com.hiron.ren.voice

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import androidx.core.content.ContextCompat
import com.hiron.ren.core.Activity
import com.hiron.ren.core.ApprovalAnswer
import com.hiron.ren.core.ApprovalRequest
import com.hiron.ren.core.ChatMessage
import com.hiron.ren.core.RenState
import com.hiron.ren.core.RenStore
import com.hiron.ren.core.PermAction
import com.hiron.ren.core.SearchQuery
import com.hiron.ren.core.SearchResults
import com.hiron.ren.core.Settings
import com.hiron.ren.device.ScreenOperator
import com.hiron.ren.device.ToolResult
import com.hiron.ren.mcp.BrowserTools
import io.elevenlabs.ClientTool
import io.elevenlabs.ClientToolResult
import io.elevenlabs.ConversationClient
import io.elevenlabs.ConversationConfig
import io.elevenlabs.ConversationSession
import io.elevenlabs.models.ConversationMode
import io.elevenlabs.models.ConversationStatus
import io.elevenlabs.models.DisconnectionDetails
import io.modelcontextprotocol.kotlin.sdk.types.TextContent
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/**
 * Oubli's ElevenLabs agents, connected straight through the ElevenLabs Android SDK: [start] a voice or text
 * session, [sendText], [switchMode], [stop]. Every session starts with the user's id and their `perm_*` grants
 * as dynamic variables; the agents call the phone tools, `request_approval`, Oubli's browser ([browse]) and, with a
 * [search], the search tools ([SearchTools]) as client tools. The chat is built from the session's server messages
 * ([ChatEvents]).
 */
public class RenAgent(
    private val context: Context,
    private val settings: Settings,
    private val run: suspend (String, JSONObject) -> ToolResult,
    private val approve: suspend (ApprovalRequest) -> ApprovalAnswer,
    private val update: ((RenState) -> RenState) -> Unit,
    private val scope: CoroutineScope,
    private val search: (suspend (SearchQuery) -> Result<SearchResults>)?,
    private val browse: Map<String, ClientTool>,
    private val connect: suspend (ConversationConfig, Context) -> ConversationSession = { config, context -> ConversationClient.startSession(config, context) },
) : Assistant {
    // Set on the main thread. Every start and stop moves [generation] on, so a stale start or callback can tell.
    @Volatile
    private var generation = 0
    private var session: ConversationSession? = null
    private var starting: Job? = null
    private var queued = mutableListOf<String>()

    override val presence: VoicePresence = VoicePresence()

    private val _muted = MutableStateFlow(false)
    override val muted: StateFlow<Boolean> = _muted.asStateFlow()

    @Volatile
    override var mode: AgentMode? = null
        private set

    override fun start(mode: AgentMode, firstMessage: String?) {
        stop()
        val gen = generation
        val messages = mutableListOf<String>().also { queued = it }
        firstMessage?.let(messages::add)
        this.mode = mode
        if (mode == AgentMode.Voice) presence.start()
        update { it.copy(voice = mode == AgentMode.Voice) }
        starting = scope.launch(Dispatchers.Main) {
            var started: ConversationSession? = null
            try {
                if (mode == AgentMode.Voice && !hasMicrophone()) {
                    fail(gen, NEEDS_MICROPHONE)
                    return@launch
                }
                val connected = CompletableDeferred<Unit>()
                // Not cancellable, so a session that did start is always handed over or ended below.
                started = withContext(NonCancellable) { connect(config(mode, gen, connected), context) }
                ensureActive()
                if (messages.isNotEmpty()) {
                    connected.await()
                    messages.forEach(started::sendUserMessage)
                    messages.clear()
                }
                session = started
                started = null
            } catch (e: Exception) {
                started?.let(::end)
                if (e is CancellationException) throw e
                fail(gen, COULD_NOT_START)
            }
        }
    }

    override fun sendText(text: String): String {
        val id = said(text)
        if (mode == AgentMode.Text && starting?.isActive == true) {
            queued += text
            return id
        }
        val live = session
        if (mode != AgentMode.Text || live == null) {
            start(AgentMode.Text, firstMessage = text)
            return id
        }
        try {
            live.sendUserMessage(text)
        } catch (e: IllegalStateException) {
            start(AgentMode.Text, firstMessage = text)
        }
        return id
    }

    override fun switchMode(mode: AgentMode) {
        if (this.mode != mode) start(mode)
    }

    override fun stop() {
        generation++
        starting?.cancel()
        starting = null
        val ending = session
        session = null
        mode = null
        ending?.let(::end)
        presence.stop()
        _muted.value = false
        update { it.copy(activity = if (it.activity == Activity.Listening) Activity.Idle else it.activity, voice = false) }
    }

    /** The SDK's `setMicMuted`. */
    override fun mute(on: Boolean) {
        val live = session ?: return
        scope.launch(Dispatchers.Main) {
            live.setMicMuted(on)
            _muted.value = on
        }
    }

    /** The ElevenLabs Android SDK has no way to cut the agent off (ConversationSession, 0.13.0); the agent hears the user over it. */
    override fun cutIn() {}

    private fun end(ending: ConversationSession) {
        scope.launch(Dispatchers.Main) { val _ = runCatching { ending.endSession() } }
    }

    private fun config(mode: AgentMode, gen: Int, connected: CompletableDeferred<Unit>): ConversationConfig {
        val voice = mode == AgentMode.Voice
        var heard: ConversationMode? = null
        return ConversationConfig(
            agentId = AGENTS.getValue(mode),
            userId = settings.userId,
            dynamicVariables = settings.permissionVariables() + ("user_id" to settings.userId),
            textOnly = !voice,
            clientTools = AgentTools.build(::runOnPhone) + (AgentTools.REQUEST_APPROVAL to AgentTools.approval(approve)) + browse +
                search?.let { SearchTools.build(it, update) }.orEmpty(),
            onConnect = {
                connected.complete(Unit)
                if (voice) onMain(gen) { presence.connected() }
            },
            onDisconnect = { details ->
                connected.completeExceptionally(IllegalStateException("the agent ended the session"))
                onMain(gen) {
                    // A session ElevenLabs closes with anything but a normal close says why (no credits left, for one).
                    if (details is DisconnectionDetails.Error) {
                        stop()
                        failed(ENDED_BY_ELEVENLABS + (details.exception.message ?: details.reason))
                    } else if (session != null) {
                        stop()
                    }
                }
            },
            // The SDK reports a mode with every data packet; only changes matter.
            onModeChange = { mode ->
                onMain(gen) {
                    if (mode != heard) {
                        heard = mode
                        activity(if (mode == ConversationMode.LISTENING) Activity.Listening else Activity.Idle)
                        if (voice) presence.speaking(mode == ConversationMode.SPEAKING)
                    }
                }
            },
            onUserTranscriptEvent = { text, _ ->
                onMain(gen) {
                    ScreenOperator.resume()
                    update { ChatEvents.userTranscript(it, text, voice) }
                }
            },
            onAgentResponseCorrectionEvent = { corrected, _ ->
                onMain(gen) { update { ChatEvents.agentResponseCorrection(it, corrected) } }
            },
            onAgentToolRequest = { request ->
                onMain(gen) {
                    if (voice) presence.toolStarted(request.toolCallId)
                    update { ChatEvents.toolRequested(it, request.toolCallId, request.toolName, request.toolType) }
                }
            },
            onAgentToolResponse = { name, id, type, isError ->
                onMain(gen) {
                    if (voice) presence.toolEnded(id)
                    update { ChatEvents.toolResponded(it, id, name, type, isError) }
                }
            },
            onAudioFrame = if (voice) { frame -> if (gen == generation) presence.audio(frame) } else null,
            onStatusChange = { status ->
                if (status == ConversationStatus.DISCONNECTED || status == ConversationStatus.ERROR) onMain(gen) { activity(Activity.Idle) }
            },
            // Only for events/fields the ElevenLabs Android SDK 0.13.0 parser does not expose natively (reasoning, MCP progress, full tool payload, response_id, handled client_tool_call).
            onMessage = { source, message -> if (source == "ai") chat(gen, message) },
            onError = { code, message -> note("ElevenLabs error $code${message?.let { ": $it" }.orEmpty()}") },
        )
    }

    private fun chat(gen: Int, message: String) {
        val now = System.currentTimeMillis()
        val event = runCatching { JSONObject(message) }.getOrNull() ?: return
        onMain(gen) {
            update { ChatEvents.apply(it, event, now) }
        }
    }

    private fun onMain(gen: Int, block: () -> Unit) {
        scope.launch(Dispatchers.Main) { if (gen == generation) block() }
    }

    private suspend fun runOnPhone(name: String, input: JSONObject): ToolResult {
        val result = withContext(Dispatchers.Default) { run(name, input) }
        note("$name: ${if (result.ok) "done" else result.data.toString().take(120)}", kind = "device")
        return result
    }

    override fun hasMicrophone(): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    /** Adds the user's typed message to the conversation; returns its id. */
    private fun said(text: String): String {
        // The user asking Oubli anything lifts a Stop they pressed on the app operator.
        ScreenOperator.resume()
        val message = ChatMessage("agent:" + UUID.randomUUID().toString().take(12), true, text)
        update { it.copy(messages = it.messages + message, activity = Activity.Thinking, lastError = null) }
        return message.id
    }

    private fun activity(activity: Activity) = update { it.copy(activity = activity) }

    private fun note(text: String, kind: String = "agent") = update { RenStore.note(it, System.currentTimeMillis(), kind, text) }

    private fun fail(gen: Int, error: String) {
        if (gen != generation) return
        mode = null
        presence.stop()
        failed(error)
    }

    private fun failed(error: String) =
        update { RenStore.note(it.copy(lastError = error, activity = Activity.Failed), System.currentTimeMillis(), "error", error) }

    public companion object {
        /** Oubli's public ElevenLabs agents. */
        public val AGENTS: Map<AgentMode, String> = mapOf(
            AgentMode.Voice to "agent_2901m620nzwrev2r7ekqpydcxe25",
            AgentMode.Text to "agent_9601m623qa72ffs9cyy3ezc0p6tb",
        )

        public const val NEEDS_MICROPHONE: String = "Oubli needs the microphone to talk. Tap the mic to allow it."
        public const val COULD_NOT_START: String = "Couldn't reach the ElevenLabs agent. Check your connection and try again."
        public const val ENDED_BY_ELEVENLABS: String = "ElevenLabs ended the conversation: "
    }
}

/** The phone tools, `request_approval` and Oubli's browser as ElevenLabs client tools. */
public object AgentTools {
    /** Every phone tool the agents call, by its client tool name. */
    public val NAMES: List<String> = listOf(
        "sms_send", "sms_list", "contacts_search", "contact_save", "calls_recent", "phone_call", "calendar_list", "calendar_create",
        "notifications_list", "notification_reply", "reminder_create", "reminders_list", "reminder_cancel", "notify_user", "email_draft",
        "apps_list", "app_open", "device_status", "screen_read", "screen_act", "activity_since", "location_get", "photos_since", "steps_get",
    )

    public const val REQUEST_APPROVAL: String = "request_approval"

    public fun build(run: suspend (String, JSONObject) -> ToolResult): Map<String, ClientTool> = NAMES.associateWith { name ->
        object : ClientTool {
            override suspend fun execute(parameters: Map<String, Any>): ClientToolResult = try {
                result(run(name, json(parameters)))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                ClientToolResult.failure("This action failed on the phone: ${e.message ?: e.javaClass.simpleName}")
            }
        }
    }

    /**
     * `request_approval(action_type, details)`: shows the user the approval and answers
     * `{"approved": …, "remember_decision": …}`.
     */
    public fun approval(approve: suspend (ApprovalRequest) -> ApprovalAnswer): ClientTool = object : ClientTool {
        override suspend fun execute(parameters: Map<String, Any>): ClientToolResult = askApproval(parameters["action_type"] as? String, parameters["details"] as? String, approve).fold(
            onSuccess = { ClientToolResult.success(it) },
            onFailure = { ClientToolResult.failure(it.message.orEmpty()) },
        )
    }

    /** One `request_approval` call: the user's answer as the agent reads it, or why the request couldn't be shown. */
    public suspend fun askApproval(type: String?, details: String?, approve: suspend (ApprovalRequest) -> ApprovalAnswer): Result<String> {
        val action = PermAction.of(type)
            ?: return Result.failure(IllegalArgumentException("Unknown action_type \"$type\". Use one of: ${PermAction.entries.joinToString { it.wire }}."))
        val answer = approve(ApprovalRequest(UUID.randomUUID().toString(), action, details.orEmpty()))
        return Result.success(JSONObject().put("approved", answer.approved).put("remember_decision", answer.remember).toString())
    }

    /**
     * Oubli's browser tools ([BrowserTools], the same ones the phone serves on the hub) as client tools, each answer's
     * text passed through [scrub]. `browser_screenshot` is left out: a client tool answers with text only.
     */
    internal fun browser(pages: BrowserTools, scrub: (String) -> String): Map<String, ClientTool> =
        pages.tools.map { it.name }.filter { it != SCREENSHOT }.associateWith { name ->
            object : ClientTool {
                override suspend fun execute(parameters: Map<String, Any>): ClientToolResult {
                    val answer = pages.call(name, json(parameters))
                    val text = scrub(answer.content.filterIsInstance<TextContent>().joinToString("\n") { it.text })
                    return if (answer.isError == true) ClientToolResult.failure(text.ifBlank { "The browser couldn't do that." }) else ClientToolResult.success(text)
                }
            }
        }

    private const val SCREENSHOT = "browser_screenshot"

    public fun result(result: ToolResult): ClientToolResult {
        val text = when (val data = result.data) {
            null, JSONObject.NULL -> ""
            else -> data.toString()
        }
        return if (result.ok) ClientToolResult.success(text) else ClientToolResult.failure(text.ifBlank { "The action failed on the phone." })
    }

    /** The SDK's parsed parameters (Gson numbers, lists and maps) as the JSON input [com.hiron.ren.device.DeviceTools] reads. */
    public fun json(parameters: Map<String, Any>): JSONObject = JSONObject().apply { parameters.forEach { (k, v) -> put(k, value(v)) } }

    private fun value(v: Any?): Any = when (v) {
        null -> JSONObject.NULL
        is Number -> v.toDouble().let { d -> if (d % 1.0 == 0.0 && kotlin.math.abs(d) < 1e15) d.toLong() else d }
        is Boolean, is String -> v
        is Map<*, *> -> JSONObject().apply { v.forEach { (k, x) -> put(k.toString(), value(x)) } }
        is Iterable<*> -> JSONArray().apply { v.forEach { put(value(it)) } }
        else -> v.toString()
    }

    /**
     * The agent's text without the expressive audio tags (`[warmly]`, `[clears throat]`) its voice performs, as the
     * ElevenLabs widget shows it (convai-widget-core `stripAudioTags`); markdown links like `[docs](url)` stay.
     */
    public fun withoutAudioTags(text: String): String = AUDIO_TAG.replace(text, "").trim()

    private val AUDIO_TAG = Regex("""\[[\w\s]+\](?!\()\s*""")
}
