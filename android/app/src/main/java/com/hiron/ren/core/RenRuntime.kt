package com.hiron.ren.core

import com.hiron.ren.browser.Applications
import com.hiron.ren.browser.Browser
import com.hiron.ren.browser.BrowserDns
import com.hiron.ren.browser.BrowserHistory
import com.hiron.ren.browser.BrowserStore
import com.hiron.ren.browser.ContextWidget
import com.hiron.ren.browser.Favorites
import com.hiron.ren.browser.PhoneChat
import com.hiron.ren.browser.PhoneReport
import com.hiron.ren.browser.PhoneAction
import com.hiron.ren.device.ScreenOperator
import com.hiron.ren.browser.SitePermissionsManager
import android.Manifest
import android.app.Application
import android.app.role.RoleManager
import android.content.Context
import android.content.pm.PackageManager
import android.widget.Toast
import androidx.core.content.ContextCompat
import com.hiron.ren.BuildConfig
import com.hiron.ren.device.AppUsage
import com.hiron.ren.device.DeviceTools
import com.hiron.ren.device.Messaging
import com.hiron.ren.device.RenCallScreening
import com.hiron.ren.device.RenNotificationListener
import com.hiron.ren.device.ReminderStore
import com.hiron.ren.device.ReminderStoreFile
import com.hiron.ren.device.Reminders
import com.hiron.ren.device.ScreenCapture
import com.hiron.ren.device.ToolResult
import com.hiron.ren.mcp.BrowserTools
import com.hiron.ren.mcp.HubLink
import com.hiron.ren.mcp.PhoneMcpServer
import com.hiron.ren.service.Notifications
import com.hiron.ren.ui.ImageLoader
import com.hiron.ren.ui.Plain
import com.hiron.ren.voice.AgentTools
import com.hiron.ren.voice.Assistant
import com.hiron.ren.voice.ChatService
import com.hiron.ren.voice.HeyRen
import com.hiron.ren.voice.Presence
import com.hiron.ren.voice.RenAgent
import com.hiron.ren.voice.Provider
import com.hiron.ren.voice.StrandsAgent
import com.hiron.ren.voice.SearchTools
import com.hiron.ren.voice.TalkService
import com.hiron.ren.widget.RenWidgets
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.merge
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import mozilla.components.lib.publicsuffixlist.PublicSuffixList
import okhttp3.OkHttpClient
import org.json.JSONObject
import java.io.File
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

public class RenApp : Application() {
    public lateinit var runtime: RenRuntime
        private set

    override fun onCreate() {
        super.onCreate()
        Crashes.record(this)
        Notifications.createChannels(this)
        runtime = RenRuntime(this)
        RenWidgets.follow(this, runtime)
    }
}

public val Context.ren: RenRuntime get() = (applicationContext as RenApp).runtime

/**
 * The rendered [state], the phone tools, the agents ([agent], ElevenLabs or Strands) and the
 * approvals they ask for with `request_approval`.
 */
public class RenRuntime(private val app: Context) {
    public val settings: Settings = Settings(app)
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    private val lock = Any()

    private val _state = MutableStateFlow(RenState())
    public val state: StateFlow<RenState> = _state.asStateFlow()


    @Volatile
    private var shown = false

    /**
     * Whether Oubli's screen is in front of the user (lets device tools open apps directly). Coming to the front
     * clears the approval notifications, since the sheet shows those approvals.
     */
    public var visible: Boolean
        get() = shown
        set(value) {
            val appeared = value && !shown
            shown = value
            if (appeared) Notifications.clearApprovals(app, state.value.approvals.map { it.id })
            if (appeared) {
                // Oubli may have become the assistant, or got the microphone, while away.
                checks.value++
                // Android may refuse the microphone service from the background (after a reboot); the app in front may start it.
                if (mic.value != Mic.Off && !TalkService.running) TalkService.start(app)
            }
        }

    public val reminders: Reminders = Reminders(app, ReminderStore(File(app.filesDir, ReminderStoreFile)))
    public val tools: DeviceTools = DeviceTools(app, reminders, { settings.oubliUserId }) { visible }

    /** The user's logins, cards, bank accounts and API tokens, which the agents use without seeing. */
    public val vault: Vault = Vault(File(app.filesDir, "vault.bin"), KeystoreCipher())

    /** Approvals the agents are waiting on, by request id. */
    private val pending = ConcurrentHashMap<String, CompletableDeferred<ApprovalAnswer>>()

    private val pslScope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.Unconfined)
    internal val publicSuffixList: PublicSuffixList = PublicSuffixList(app, Dispatchers.Unconfined, pslScope)
    internal val browserDns: BrowserDns = BrowserDns(app, settings.dnsMode, settings.customDohUrl, settings.shieldsEnabled) { host ->
        !settings.isShieldsEnabledFor(host)
    }

    internal val http: OkHttpClient = OkHttpClient.Builder().dns(browserDns).build()

    /** "Hey Oubli": its listening model ([HeyRen]). */
    internal val heyRen: HeyRen = HeyRen(File(app.filesDir, "hey-ren"))
    private val listening = MutableStateFlow(settings.heyRen)
    private val checks = MutableStateFlow(0)

    /** What the microphone is held for: nothing, listening for "Hey Oubli", or a voice conversation. */
    public enum class Mic { Off, Listen, Talk }

    /**
     * Every voice conversation, the app's (on any provider) or one in Oubli's pages, holds the microphone in [TalkService],
     * so it carries on with the screen off or another app in front, as Android's while-in-use rule for audio capture
     * requires; between conversations it listens for "Hey Oubli" while that is on, Oubli is the phone's assistant and the
     * microphone is allowed.
     */
    public val mic: StateFlow<Mic> by lazy {
        combine(state.map { it.voice }, browser.voice.map { it.isNotEmpty() }, listening, checks) { native, page, hey, _ ->
            when {
                native || page -> Mic.Talk
                hey && heyRen.ready && canListen() -> Mic.Listen
                else -> Mic.Off
            }
        }.stateIn(scope, SharingStarted.Eagerly, Mic.Off)
    }

    private fun canListen(): Boolean =
        ContextCompat.checkSelfPermission(app, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED &&
            app.getSystemService(RoleManager::class.java)?.isRoleHeld(RoleManager.ROLE_ASSISTANT) == true

    /** Turns "Hey Oubli" on or off; on takes effect once its model is on the phone. */
    public fun heyRen(on: Boolean) {
        settings.heyRen = on
        listening.value = on
    }

    /** Brave Search for the agents' search tools, with the keys in Settings. */
    public val search: BraveSearch = BraveSearch(http, settings::braveSearchKey, settings::braveAnswersKey)

    /** [search] for the agents' search tools, which they get only while `braveSearchTools` is on ([BuildConfig.BRAVE_SEARCH_TOOLS]). */
    private val braveSearch: (suspend (SearchQuery) -> Result<SearchResults>)? = if (BuildConfig.BRAVE_SEARCH_TOOLS) search::search else null

    /** The browser's tabs. */
    public val favorites: Favorites = Favorites({ settings.favorites }, { settings.favorites = it })
    internal val history: BrowserHistory = BrowserHistory({ settings.browserHistory }, { settings.browserHistory = it })
    internal val sitePermissions: SitePermissionsManager = SitePermissionsManager(app)
    public val browser: Browser = Browser(
        context = app,
        store = BrowserStore({ settings.browserTabs }, { settings.browserTabs = it }),
        favorites = favorites,
        token = { settings.geminiToken },
        history = history,
        sitePermissions = sitePermissions,
        publicSuffixList = publicSuffixList,
        browserSettings = settings,
        dns = browserDns,
    )

    /** Applies updated DNS, Shields and WebView preferences to [browserDns] and open browser tabs. */
    /** Settings › Browser › Theme changed: Oubli's pages load again to take it. */
    internal fun themeChanged() {
        browser.reloadPages()
        contextWidget.reload()
    }

    internal fun applyBrowserPreferences() {
        browserDns.configure(settings.dnsMode, settings.customDohUrl, settings.shieldsEnabled)
        browser.applyWebPreferences()
    }

    /** The phone's screen for a page's `getDisplayMedia` (Oubli's screen recording, Teach Oubli, the voice screen share). */
    public val screen: ScreenCapture = ScreenCapture(app)

    /** Which apps the user used, for the Context Agent. */
    public val appUsage: AppUsage = AppUsage(app)

    /**
     * Oubli desktop's Context widget and Context Agent, on the Oubli account the pages are signed in to: it hears the
     * browser's pages, the apps the user used and what Oubli did on the phone.
     */
    public val contextWidget: ContextWidget = ContextWidget(app, { settings.geminiToken }, { settings.theme }, ::phoneActivity, { settings.phoneReportedAt }, { settings.phoneReportedAt = it })

    /** The user's developer accounts every agent can use (Settings › Connections), as the agents' user. */
    public val connections: Connections = Connections(http, { settings.geminiToken }) {
        contextWidget.account.value.let { if (it.signedIn) it.userId else "" }.ifEmpty { settings.userId }
    }

    /** The apps OpenCode built for the Oubli account, on Home. */
    public val applications: Applications = Applications(app, http) { settings.geminiToken }

    init {
        scope.launch(Dispatchers.IO) { publicSuffixList.prefetch().await() }
        browser.visited = contextWidget::visit
        browser.accountReported = contextWidget::accountChanged
        browser.installApplication = { id ->
            scope.launch(Dispatchers.Main) {
                applications.refresh()
                val found = applications.list.value.firstOrNull { it.id == id && it.android }
                Toast.makeText(app, found?.let { "Downloading ${it.name}…" } ?: "That app isn't in your Applications.", Toast.LENGTH_SHORT).show()
                found?.let { applications.install(it) }?.let { Toast.makeText(app, it, Toast.LENGTH_LONG).show() }
            }
        }
        // The signed-in account, kept for the server's reads of the phone with the app closed (`activity_since`). The
        // first value is the empty one the widget starts with, before any page has reported.
        scope.launch {
            contextWidget.account.drop(1).collect { settings.oubliUserId = if (it.signedIn) it.userId else "" }
        }
        scope.launch {
            mic.map { it != Mic.Off }.distinctUntilChanged().collect { if (it) TalkService.start(app) else TalkService.stop(app) }
        }
        // Active text turns hold a remoteMessaging foreground service so Android keeps the SSE stream alive when the
        // user leaves the app or turns off the screen.
        scope.launch {
            state.map { !it.voice && (it.activity == Activity.Thinking || it.activity == Activity.Searching || it.activity == Activity.Working || it.activity == Activity.Waiting) }
                .distinctUntilChanged()
                .collect { if (it) ChatService.start(app) else ChatService.stop(app) }
        }
        RenNotificationListener.posted = contextWidget::notification
        contextWidget.asked = ::opened
        scope.launch {
            contextWidget.account.collect {
                applications.userId = if (it.signedIn) it.userId else ""
                applications.refresh()
            }
        }
    }

    private val _attachments = MutableStateFlow<List<PromptAttachment>>(emptyList())

    /** The composer's attachment cards: pastes, and what a page opened with Ask Oubli. They go with the next message. */
    public val attachments: StateFlow<List<PromptAttachment>> = _attachments.asStateFlow()

    private val _opens = MutableStateFlow(0)

    /** Counts what pages opened in Oubli with Ask Oubli; each one opens the agent panel. */
    public val opens: StateFlow<Int> = _opens.asStateFlow()

    /** Adds cards to the composer, at most [PromptAttachments.MAX] in all. */
    public fun attach(items: List<PromptAttachment>) {
        _attachments.value = (_attachments.value + items.filter { item -> _attachments.value.none { it.id == item.id } }).take(PromptAttachments.MAX)
    }

    /** A paste in the composer becomes a card, named from its text. */
    public fun attachPaste(text: String) {
        if (text.isBlank()) return
        attach(listOf(PromptAttachments.pasted(text, _attachments.value.map { it.title })))
    }

    /** Takes a card out of the composer. */
    public fun detach(id: String) {
        _attachments.value = _attachments.value.filterNot { it.id == id }
    }

    /** Sends [typed] with the composer's cards, which leave the composer; returns the id of the user's message. */
    public fun send(typed: String): String {
        val sent = _attachments.value
        _attachments.value = emptyList()
        return ask(PromptAttachments.message(typed, sent))
    }

    /** Ask Oubli from the Context widget: [items] land in the composer, and [text], when there is any, is sent with them. */
    private fun opened(text: String, items: List<PromptAttachment>) {
        attach(items)
        _opens.value++
        if (text.isNotBlank()) {
            val _ = send(text)
        }
    }

    /** The user's chat messages the Context Agent has already heard. */
    private var heard = emptySet<String>()

    /**
     * What happened on the phone between two moments: the apps the user used, what Oubli did for them (the activity
     * log), their calls and texts, and what they said to Oubli since the last report with Oubli's answers.
     */
    private fun phoneActivity(since: Long, until: Long): PhoneReport {
        val messages = state.value.messages.filter { !it.system }
        val chats = messages.mapIndexedNotNull { i, message ->
            if (!message.fromUser || message.id in heard) return@mapIndexedNotNull null
            PhoneChat(message.text, messages.getOrNull(i + 1)?.takeIf { !it.fromUser }?.text.orEmpty())
        }
        heard = messages.filter { it.fromUser }.map { it.id }.toSet()
        val messaging = Messaging(app)
        return PhoneReport(
            apps = appUsage.between(since, until),
            actions = (
                state.value.log.filter { it.at in since until until && it.kind in PHONE_ACTIONS }.map { PhoneAction(Plain.log(it.kind, it.text), it.at) } +
                    ScreenOperator.taken(until).filter { it.at >= since }
                ).sortedBy { it.at },
            calls = messaging.calls(PHONE_ROWS, since),
            sms = messaging.texts(null, PHONE_ROWS, since),
            chats = chats,
        )
    }

    /** Result thumbnails and images, cached in memory only. */
    public val images: ImageLoader = ImageLoader(http)

    /** Oubli's browser as the agents' tools: the ElevenLabs agents' client tools, in the app and in Oubli's pages. */
    internal val browserTools: BrowserTools = BrowserTools(browser, { settings.searchLevel }, vault, ::useVault)

    private val elevenLabs = RenAgent(
        app, settings, ::runTool, ::approve, ::update, scope, braveSearch,
        browse = AgentTools.browser(browserTools, vault::scrub),
    )
    /** Gemini, NVIDIA NIM, Mistral, DeepSeek, Telnyx and xAI in Strands on the workspace VM. */
    public val strands: StrandsAgent = StrandsAgent(app, settings, http, ::update, scope) {
        contextWidget.account.value.let { if (it.signedIn) it.userId else "" }
    }

    /** Where the voice session is, ElevenLabs' or Gemini Live's, or null with none. */
    public val presence: StateFlow<Presence?> = combine(elevenLabs.presence.shown, strands.presence.shown) { eleven, live -> eleven ?: live }
        .stateIn(scope, SharingStarted.Eagerly, null)

    /** How loud whoever is talking in the voice session is, 0 to 1. */
    public val voiceLevel: Flow<Float> = merge(elevenLabs.presence.level, strands.presence.level)

    /** Whether the user muted the voice session's microphone. */
    public val muted: StateFlow<Boolean> = combine(elevenLabs.muted, strands.muted) { eleven, live -> eleven || live }
        .stateIn(scope, SharingStarted.Eagerly, false)

    /** The agents for the provider chosen in Settings. */
    public val agent: Assistant
        get() = when (settings.provider) {
            Provider.ElevenLabs -> elevenLabs
            Provider.Gemini, Provider.Nim, Provider.Mistral, Provider.DeepSeek, Provider.Telnyx, Provider.Xai -> strands
        }

    /** Switches provider; the conversation ends, and the next one starts with [provider]. */
    public fun choose(provider: Provider) {
        if (provider == settings.provider) return
        newChat()
        settings.provider = provider
        answerCalls()
    }

    /** Switches the text model (null: the provider's default) and its reasoning; the next conversation uses them. */
    public fun chooseModel(provider: Provider, model: String?) {
        if (model == settings.textModel(provider)) return
        if (provider == settings.provider) agent.stop()
        settings.setTextModel(provider, model)
        if (provider == settings.provider) answerCalls()
    }

    public fun chooseEffort(provider: Provider, effort: String) {
        if (effort == settings.effort(provider)) return
        if (provider == settings.provider) agent.stop()
        settings.setEffort(provider, effort)
        if (provider == settings.provider) answerCalls()
    }

    /** Oubli's number answers with the provider, model and reasoning chosen here, like the agent panel. */
    private fun answerCalls() {
        val provider = settings.provider
        scope.launch {
            runCatching { strands.answerWith(provider) }.onFailure { error ->
                update { RenStore.note(it, System.currentTimeMillis(), "error", "Oubli's number couldn't switch to ${provider.label}: ${error.message}") }
            }
        }
    }

    /** The phone tools, approvals, searches and the browser's tools as an MCP server, served through Oubli's hub ([hub]). */
    public val phoneServer: PhoneMcpServer = PhoneMcpServer(
        BuildConfig.VERSION_NAME,
        browser,
        level = { settings.searchLevel },
        approve = { input -> AgentTools.askApproval(input.opt("action_type") as? String, input.opt("details") as? String, ::approve) },
        search = braveSearch?.let { brave -> { name, input -> SearchTools.call(name, PhoneMcpServer.parameters(input), brave, ::update) } },
        vault = vault,
        consent = ::useVault,
        http = http,
        crashes = { Crashes.report(app) },
        run = ::runTool,
    )

    /** The phone's link to Oubli's hub, where it serves [phoneServer] and reaches Oubli desktop. */
    public val hub: HubLink = HubLink(scope, { settings.hubUrl }, { settings.geminiToken }, BuildConfig.VERSION_NAME) { phoneServer.build() }

    init {
        RenCallScreening.onIncoming = { number -> note("call", "Incoming call from ${number.ifBlank { "unknown number" }}") }
    }

    /** Sends [text] to the text agent; returns the id of the user's message. */
    public fun ask(text: String): String = agent.sendText(text)

    /** Answers a waiting approval; "Always allow" grants its action to every session from now on. */
    public fun answer(id: String, answer: ApprovalAnswer) {
        val request = state.value.approvals.firstOrNull { it.id == id } ?: return
        if (answer.approved && answer.remember) {
            request.action?.let { settings.grant(it, true) }
            request.vaultItem?.let(vault::allow)
        }
        pending[id]?.complete(answer)
        note("approval", RenStore.answer(request, answer))
    }

    /** A phone tool's answer with every vault value taken out. */
    private suspend fun runTool(name: String, input: JSONObject): ToolResult = tools.run(name, input).let { result ->
        if (result.data == null || result.data == JSONObject.NULL) result else result.copy(data = vault.scrub(result.data.toString()))
    }

    /** Whether a tool may use [item] for what [details] says: at once when the user lets it, else when they approve. */
    private suspend fun useVault(item: VaultItem, details: String): Boolean =
        !item.ask || approve(ApprovalRequest(UUID.randomUUID().toString(), null, details, item.id, item.name)).approved

    /**
     * Shows [request] on the approval sheet (and as a notification while Oubli is in the background) and waits for
     * the user. When the agent stops waiting first, the request leaves the sheet.
     */
    public suspend fun approve(request: ApprovalRequest): ApprovalAnswer {
        // "Always allow" granted this kind of action: the agents (and the connected accounts' changes) go ahead.
        if (request.action?.let(settings::granted) == true) return ApprovalAnswer(approved = true, remember = true)
        val answer = CompletableDeferred<ApprovalAnswer>()
        pending[request.id] = answer
        var answered = false
        return try {
            update { it.copy(approvals = it.approvals + request, activity = Activity.Waiting) }
            if (!visible) Notifications.approval(app, request)
            answer.await().also { answered = true }
        } finally {
            pending.remove(request.id)
            Notifications.clearApproval(app, request.id)
            update { s ->
                val approvals = s.approvals.filterNot { it.id == request.id }
                val activity = if (s.activity == Activity.Waiting && approvals.isEmpty()) Activity.Working else s.activity
                val next = s.copy(approvals = approvals, activity = activity)
                if (answered) next else RenStore.note(next, now(), "approval", RenStore.EXPIRED)
            }
        }
    }

    /**
     * Starts work mode in [folder] on the user's computer, or ends it (null). The running session stops, so the next
     * message opens one with it; the chat carries on.
     */
    public fun work(folder: String?) {
        settings.workFolder = folder
        agent.stop()
    }

    /** Ends the conversation: its session stops and the chat clears, back to Oubli on its stage. */
    public fun newChat() {
        agent.stop()
        strands.newConversation()
        update { it.copy(messages = emptyList(), activity = Activity.Idle, lastError = null) }
    }

    private fun note(kind: String, text: String) = update { RenStore.note(it, now(), kind, text) }

    private fun update(change: (RenState) -> RenState) {
        synchronized(lock) { _state.value = change(_state.value) }
    }

    private fun now() = System.currentTimeMillis()
}

/** The activity log's kinds that are things Oubli did on the phone (its phone tools, approvals and calls), not its own errors or notes. */
private val PHONE_ACTIONS = setOf("device", "approval", "call")

/** The most calls and the most texts one phone report carries, as many as `calls_recent` and `sms_list` return. */
private const val PHONE_ROWS: Int = 100
