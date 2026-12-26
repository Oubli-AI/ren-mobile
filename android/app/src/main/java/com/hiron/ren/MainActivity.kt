package com.hiron.ren

import android.Manifest
import android.app.Activity
import android.app.SearchManager
import android.app.KeyguardManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings as AndroidSettings
import android.widget.Toast
import androidx.core.app.NotificationManagerCompat
import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import android.view.ViewGroup
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.key
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.hiron.ren.R
import com.hiron.ren.browser.ContextLayout
import androidx.compose.ui.platform.testTag
import com.hiron.ren.ui.BrowserScreen
import com.hiron.ren.ui.Motion
import com.hiron.ren.ui.ORB_SLOT
import com.hiron.ren.ui.Page
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.SystemBarStyle
import android.graphics.Color as AndroidColor
import android.content.res.Configuration
import android.graphics.drawable.ColorDrawable
import androidx.compose.ui.graphics.toArgb
import com.hiron.ren.ui.DarkPalette
import com.hiron.ren.ui.LightPalette
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hiron.ren.core.RenRuntime
import com.hiron.ren.core.RenState
import com.hiron.ren.core.ToolStep
import com.hiron.ren.core.ren
import com.hiron.ren.mcp.HubService
import com.hiron.ren.ui.ActivityScreen
import com.hiron.ren.ui.ApprovalSheet
import com.hiron.ren.ui.HomeScreen
import com.hiron.ren.ui.TopBar
import com.hiron.ren.ui.StateWord
import com.hiron.ren.ui.IconKey
import com.hiron.ren.ui.KeyTone
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.EditNote
import com.hiron.ren.ui.LocalImages
import com.hiron.ren.ui.LocalPalette
import com.hiron.ren.ui.FirstRun
import com.hiron.ren.ui.RenTheme
import com.hiron.ren.ui.Quick
import com.hiron.ren.ui.SettingsScreen
import com.hiron.ren.ui.ThemeChoice
import com.hiron.ren.ui.openSettingsPage
import com.hiron.ren.service.Notifications
import com.hiron.ren.ui.VoiceHome
import com.hiron.ren.voice.AgentMode
import com.hiron.ren.voice.RenVoiceService
import com.hiron.ren.widget.RenWidgets
import java.util.function.Consumer
import kotlinx.coroutines.CompletableDeferred
import org.json.JSONObject

public class MainActivity : FragmentActivity() {
    private var listenRequests by mutableIntStateOf(0)
    private var focusRequests by mutableIntStateOf(0)
    private var homeRequests by mutableIntStateOf(0)
    private var linkRequests by mutableIntStateOf(0)
    private var searchRequests by mutableIntStateOf(0)
    private var pendingWebPermissions: CompletableDeferred<Map<String, Boolean>>? = null

    /** Glass's window blur is on (off while the phone saves battery): only then are Oubli's surfaces see-through. */
    private var blurred by mutableStateOf(false)
    private val blurListener = Consumer<Boolean> { blurred = it }

    private val webPermissions = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { results ->
        pendingWebPermissions?.complete(results)
        pendingWebPermissions = null
    }

    // Asked for from the assistant overlay, which has no activity to show the permission dialog itself.
    private val micPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        when {
            granted -> Toast.makeText(this, "Microphone on. Long-press Home to talk to Oubli.", Toast.LENGTH_LONG).show()
            // Denied for good: only the app's settings page can turn it back on.
            !shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO) -> openSettingsPage(
                Intent(AndroidSettings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", packageName, null)),
            )
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        // Glass is a see-through window; changing the theme in Settings recreates the activity.
        val theme = ren.settings.theme
        if (theme == ThemeChoice.Glass) setTheme(R.style.Theme_Ren_Glass)
        super.onCreate(savedInstanceState)
        if (theme == ThemeChoice.Glass && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            blurred = windowManager.isCrossWindowBlurEnabled
            windowManager.addCrossWindowBlurEnabledListener(mainExecutor, blurListener)
        }
        // The window and the system bars follow the app's theme, not the phone's, from the first frame of a recreated
        // activity: a Dark app on a light phone never shows the light window's white behind the bars or light icons on it.
        val systemDark = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
        themeWindow(dark(theme, systemDark), glass = theme == ThemeChoice.Glass)
        // A recreated activity (rotation, theme change) must not replay the request that first opened it.
        if (savedInstanceState == null) handle(intent)
        setContent {
            val dark = dark(theme, isSystemInDarkTheme())
            LaunchedEffect(dark) {
                themeWindow(dark, glass = theme == ThemeChoice.Glass)
            }
            RenTheme(dark = dark, glass = blurred) {
                CompositionLocalProvider(LocalImages provides ren.images) { RenAppUi(ren, listenRequests, focusRequests, homeRequests, linkRequests, searchRequests) }
            }
        }
    }

    private fun dark(theme: ThemeChoice, systemDark: Boolean): Boolean = when (theme) {
        ThemeChoice.Light -> false
        ThemeChoice.Dark -> true
        ThemeChoice.Glass, ThemeChoice.System -> systemDark
    }

    private fun themeWindow(dark: Boolean, glass: Boolean) {
        val bars = if (dark) SystemBarStyle.dark(AndroidColor.TRANSPARENT) else SystemBarStyle.light(AndroidColor.TRANSPARENT, AndroidColor.TRANSPARENT)
        enableEdgeToEdge(statusBarStyle = bars, navigationBarStyle = bars)
        if (!glass) window.setBackgroundDrawable(ColorDrawable((if (dark) DarkPalette else LightPalette).bg.toArgb()))
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handle(intent)
    }

    override fun onStart() {
        super.onStart()
        ren.visible = true
        ren.browser.visible(true)
        ren.sitePermissions.requestOsPermissions = ::requestWebPermissions
        ren.contextWidget.resumed()
        ren.strands.syncIfActive()
    }

    override fun onResume() {
        super.onResume()
        HubService.start(this)
        // Once, Android's own "let app always run in background?" dialog: with battery optimization off, Oubli may start
        // its hub link from the background and keep the network in Doze, so the server can read the phone with the app
        // closed (https://developer.android.com/training/monitoring-device-state/doze-standby).
        if (!ren.settings.askedBattery && getSystemService(PowerManager::class.java)?.isIgnoringBatteryOptimizations(packageName) == false) {
            ren.settings.askedBattery = true
            openSettingsPage(Intent(AndroidSettings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.fromParts("package", packageName, null)))
        }
    }

    override fun onStop() {
        ren.visible = false
        // A tab holding a voice conversation keeps running, so the conversation carries on out of view.
        if (!ren.settings.backgroundMedia && ren.browser.voice.value.isEmpty()) ren.browser.visible(false)
        ren.sitePermissions.requestOsPermissions = null
        super.onStop()
    }

    override fun onDestroy() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) windowManager.removeCrossWindowBlurEnabledListener(blurListener)
        pendingWebPermissions?.complete(emptyMap())
        pendingWebPermissions = null
        super.onDestroy()
    }

    private suspend fun requestWebPermissions(permissions: List<String>): Boolean {
        if (permissions.isEmpty()) return true
        pendingWebPermissions?.complete(emptyMap())
        val deferred = CompletableDeferred<Map<String, Boolean>>()
        pendingWebPermissions = deferred
        return try {
            webPermissions.launch(permissions.toTypedArray())
            val results = deferred.await()
            results.isNotEmpty() && results.values.all { it }
        } catch (_: IllegalStateException) {
            if (pendingWebPermissions === deferred) pendingWebPermissions = null
            false
        }
    }

    /**
     * "Hey Oubli" on a locked phone: shows over the lock screen and asks Android to unlock it, which on a secure lock
     * brings up its own unlock (the fingerprint, face or PIN), then talks; cancelled, it goes back behind the lock
     * (`KeyguardManager.requestDismissKeyguard`, which needs the activity shown over the lock screen).
     */
    private fun unlockThenListen() {
        overLock(true)
        getSystemService(KeyguardManager::class.java).requestDismissKeyguard(
            this,
            object : KeyguardManager.KeyguardDismissCallback() {
                override fun onDismissSucceeded() {
                    overLock(false)
                    listenRequests++
                }

                override fun onDismissCancelled() {
                    overLock(false)
                    moveTaskToBack(true)
                }

                override fun onDismissError() = onDismissCancelled()
            },
        )
    }

    private fun overLock(on: Boolean) {
        setShowWhenLocked(on)
        setTurnScreenOn(on)
    }

    /**
     * Opened as the assistant (long-press Home/Power), from a widget, a launcher shortcut, the assistant overlay, or
     * another app's web link, web search or selected text: talk, type, run a quick key, allow the overlay's microphone,
     * open the link in a tab, or search. A quick key carries only its fixed name, so another app can at most ask Oubli
     * one of those read-only questions.
     */
    private fun handle(intent: Intent?) {
        when (intent?.action) {
            Intent.ACTION_ASSIST, Intent.ACTION_VOICE_COMMAND, RenWidgets.ACTION_LISTEN -> listenRequests++
            RenWidgets.ACTION_TYPE -> focusRequests++
            RenVoiceService.ACTION_ALLOW_MIC -> micPermission.launch(Manifest.permission.RECORD_AUDIO)
            RenVoiceService.ACTION_UNLOCK -> unlockThenListen()
            RenWidgets.ACTION_QUICK -> Quick.of(intent.data?.lastPathSegment)?.let {
                val _ = ren.ask(it.prompt)
                homeRequests++
            }
            // A web link from another app, with Oubli as the browser, or a pinned spreadsheet from the home screen: it
            // opens in a new tab, in front.
            Intent.ACTION_VIEW -> intent.data?.takeIf { it.scheme == "http" || it.scheme == "https" || it.scheme == "ren" }?.let {
                val _ = ren.browser.open(it.toString())
                linkRequests++
            }
            RenWidgets.ACTION_SEARCH -> search(null)
            Intent.ACTION_WEB_SEARCH -> search(intent.getStringExtra(SearchManager.QUERY))
            Intent.ACTION_PROCESS_TEXT -> search(intent.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT)?.toString())
            // Answer on a call alert: the voice conversation opens on what Oubli called about, with whichever provider is selected.
            ANSWER -> {
                NotificationManagerCompat.from(this).cancel(intent.getIntExtra(Notifications.ALERT_ID, 0))
                ren.agent.start(AgentMode.Voice, intent.getStringExtra(ANSWER))
                homeRequests++
            }
            else -> if (intent?.getBooleanExtra(LISTEN, false) == true) listenRequests++
        }
    }

    /** Searches [query] in a new tab, in front; with nothing to search, Home takes the typing with the keyboard up. */
    private fun search(query: String?) {
        if (query.isNullOrBlank()) {
            if (ren.browser.state.value.current?.home != true) {
                val _ = ren.browser.open()
            }
            searchRequests++
        } else {
            val _ = ren.browser.open()
            ren.browser.go(query, ren.settings.searchLevel)
            linkRequests++
        }
    }

    public companion object {
        public const val LISTEN: String = "listen"
        public const val ANSWER: String = "com.hiron.ren.ANSWER"
    }
}

@Composable
private fun RenAppUi(runtime: RenRuntime, listenRequests: Int, focusRequests: Int, homeRequests: Int, linkRequests: Int, searchRequests: Int) {
    val state by runtime.state.collectAsStateWithLifecycle()
    var panel by rememberSaveable { mutableStateOf(false) }
    var page by rememberSaveable { mutableStateOf<Page?>(null) }
    var reviewing by rememberSaveable { mutableStateOf(false) }
    // The voice screen takes the panel while the user talks with Oubli, and stays until they leave it.
    var voiceView by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(state.voice) { if (state.voice) voiceView = true }
    LaunchedEffect(panel) { if (!panel && !state.voice) voiceView = false }
    val context = LocalContext.current

    // The voice agent starts once the microphone is allowed; denied for good, only the app's settings page can allow it.
    val agentMic = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        val activity = context as? Activity
        when {
            granted -> runtime.agent.switchMode(AgentMode.Voice)
            activity != null && !activity.shouldShowRequestPermissionRationale(Manifest.permission.RECORD_AUDIO) -> context.openSettingsPage(
                Intent(AndroidSettings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null)),
            )
            else -> runtime.agent.switchMode(AgentMode.Voice)
        }
    }
    // Ask Oubli's voice and Play Oubli talk with Gemini Live 1 Duplex once the microphone is allowed.
    var duplexWaiting by remember { mutableStateOf<Pair<String, JSONObject>?>(null) }
    val duplexMic = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        duplexWaiting?.takeIf { granted }?.let { (purpose, page) -> runtime.strands.duplex(purpose, page) }
        duplexWaiting = null
    }
    val duplex = { purpose: String, page: JSONObject ->
        panel = true
        runtime.agent.stop()
        if (runtime.strands.hasMicrophone()) runtime.strands.duplex(purpose, page)
        else {
            duplexWaiting = purpose to page
            duplexMic.launch(Manifest.permission.RECORD_AUDIO)
        }
    }
    // The talk key starts the voice agent, or ends its session when one is running.
    val listen = {
        when {
            runtime.strands.mode == AgentMode.Voice -> runtime.strands.stop()
            runtime.agent.mode == AgentMode.Voice -> runtime.agent.stop()
            !runtime.agent.hasMicrophone() -> agentMic.launch(Manifest.permission.RECORD_AUDIO)
            else -> runtime.agent.switchMode(AgentMode.Voice)
        }
    }
    LaunchedEffect(focusRequests, homeRequests) {
        if (focusRequests > 0 || homeRequests > 0) panel = true
    }
    // What a page opened with Ask Oubli waits in the composer as cards: the panel opens on it.
    val opens by runtime.opens.collectAsStateWithLifecycle()
    LaunchedEffect(opens) {
        if (opens > 0) panel = true
    }
    // An opened link or a search shows its tab: the panel and any page over the browser close.
    LaunchedEffect(linkRequests, searchRequests) {
        if (linkRequests > 0 || searchRequests > 0) {
            panel = false
            page = null
        }
    }
    LaunchedEffect(listenRequests) {
        if (listenRequests > 0) {
            panel = true
            listen()
        }
    }
    // First launch: Oubli's opening, an account and the interview, then the setup asks for what Oubli uses, instead of making the user hunt through Settings.
    var onboarded by rememberSaveable { mutableStateOf(runtime.settings.onboarded) }
    val finish = {
        runtime.settings.onboarded = true
        onboarded = true
    }
    Box(Modifier.fillMaxSize()) {
        if (onboarded) {
            BrowserScreen(
                runtime,
                waiting = state.approvals.size,
                searchRequests = searchRequests,
                onAskRen = { panel = true },
                onAskRenVoice = { tab -> duplex("ask", JSONObject().put("page_url", tab.url).put("page_title", tab.title)) },
                onOpen = { page = it },
            )
            ContextOverlay(runtime)
            // While Oubli drives the browser in this turn, the panel takes the lower half, so the page it works on stays in view.
            val browsing = state.messages.lastOrNull()?.takeIf { !it.fromUser }?.parts.orEmpty().any { it is ToolStep && it.name.startsWith(BROWSER_TOOLS) }
            val height by animateFloatAsState(if (browsing) BROWSING_HEIGHT else 1f, tween(Motion.BASE, easing = Motion.Standard), label = "panel height")
            AnimatedVisibility(
                panel,
                modifier = Modifier.align(Alignment.BottomCenter).fillMaxHeight(height),
                enter = slideInVertically(tween(Motion.BASE, easing = Motion.Standard)) { it } + fadeIn(tween(Motion.QUICK)),
                exit = slideOutVertically(tween(Motion.BASE, easing = Motion.Standard)) { it } + fadeOut(tween(Motion.QUICK)),
            ) {
                AgentPanel(runtime, state, voiceView, listen, { reviewing = true }, focusRequests, onClose = { panel = false })
            }
            page?.let { shown ->
                SubPage(shown, runtime, state, onClose = { page = null }, onOpen = { url ->
                    val _ = runtime.browser.open(url)
                    page = null
                })
            }
        } else {
            FirstRun(runtime, onFinish = finish)
        }
    }
    BackHandler(onboarded && page != null) { page = null }
    BackHandler(onboarded && page == null && panel) { panel = false }
    BackHandler(onboarded && page == null && panel && voiceView && !state.voice) { voiceView = false }
    val contextLayout by runtime.contextWidget.layout.collectAsStateWithLifecycle()
    BackHandler(onboarded && page == null && !panel && contextLayout == ContextLayout.Panel) { runtime.contextWidget.close() }
    // On the voice screen the approval is its card.
    if (onboarded && reviewing && state.approvals.isNotEmpty() && !(panel && voiceView)) {
        ApprovalSheet(state.approvals.first(), onAnswer = runtime::answer, onDismiss = { reviewing = false })
    }
    LaunchedEffect(state.approvals.size) {
        reviewing = state.approvals.isNotEmpty()
    }
}

public const val PANEL_TAG: String = "agent-panel"
private const val BROWSER_TOOLS = "browser_"
private const val BROWSING_HEIGHT = 0.5f

/** The agent panel: Oubli over the browser, full height, with the conversation and the composer, or the voice screen. */
@Composable
private fun AgentPanel(runtime: RenRuntime, state: RenState, voice: Boolean, listen: () -> Unit, onReviewApprovals: () -> Unit, focusRequests: Int, onClose: () -> Unit) {
    val p = LocalPalette.current
    if (voice) return VoiceHome(runtime, state, listen, Modifier.fillMaxSize().imePadding().testTag(PANEL_TAG))
    Column(Modifier.fillMaxSize().background(p.bg).imePadding().testTag(PANEL_TAG)) {
        val chatting = state.messages.isNotEmpty() && !state.voice
        TopBar(onClose, center = { StateWord(state) }, end = {
            if (chatting) IconKey(Icons.Outlined.EditNote, "New chat", runtime::newChat, tone = KeyTone.Bare)
        })
        Box(Modifier.weight(1f).fillMaxWidth()) {
            HomeScreen(runtime, state, onListen = listen, onReviewApprovals = onReviewApprovals, focusRequests = focusRequests)
        }
        Spacer(Modifier.navigationBarsPadding())
    }
}

/**
 * Oubli desktop's Context widget over the browser, under the agent panel: its view takes only what the page shows (the
 * orb at the corner above the bottom bar, the orb with a finished run's notice, or the open panel over the whole
 * screen), and stays in place at no size while there is nothing to show, or while the page in front shows a full-screen
 * dialog (an open spreadsheet, whose row actions the orb would cover), so its Context Agent keeps hearing the phone.
 */
@Composable
private fun ContextOverlay(runtime: RenRuntime) {
    val layout by runtime.contextWidget.layout.collectAsStateWithLifecycle()
    val noticeHeight by runtime.contextWidget.noticeHeight.collectAsStateWithLifecycle()
    val browser by runtime.browser.state.collectAsStateWithLifecycle()
    val modal by runtime.browser.modal.collectAsStateWithLifecycle()
    val view = runtime.contextWidget.view() ?: return
    val covered = browser.active in modal
    val size = when {
        layout == ContextLayout.None -> Modifier.size(0.dp)
        layout != ContextLayout.Panel && covered -> Modifier.size(0.dp)
        layout == ContextLayout.Orb -> Modifier.navigationBarsPadding().size(ORB_SLOT)
        layout == ContextLayout.Notice -> Modifier.navigationBarsPadding().width(NOTICE_WIDTH).height(maxOf(NOTICE_HEIGHT, NOTICE_BOTTOM + noticeHeight.dp))
        else -> Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().imePadding()
    }
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.BottomEnd) {
        key(view) {
            AndroidView({ view.also { (it.parent as? ViewGroup)?.removeView(it) } }, size)
        }
    }
}

/** The browser's bottom bar: its 56 dp row. */
private val BOTTOM_BAR = 56.dp

/** A run's or a dream's notice: 300 px wide, over the orb in the bottom bar; taller when the page's notices stack. */
private val NOTICE_WIDTH = 330.dp
private val NOTICE_HEIGHT = 280.dp

/** How far over the view's bottom edge the page's notices sit (`bottom: 60px` in context.css). */
private val NOTICE_BOTTOM = 60.dp

/** Activity or Settings over the browser, under a header that closes back to it. */
@Composable
private fun SubPage(page: Page, runtime: RenRuntime, state: RenState, onClose: () -> Unit, onOpen: (String) -> Unit) {
    val p = LocalPalette.current
    Column(Modifier.fillMaxSize().background(p.bg).imePadding()) {
        when (page) {
            Page.Activity -> {
                TopBar(onClose)
                Box(Modifier.weight(1f).fillMaxWidth()) { ActivityScreen(runtime, state) }
            }
            Page.Settings -> SettingsScreen(runtime, onClose, Modifier.weight(1f).fillMaxWidth(), onOpen)
        }
        Spacer(Modifier.navigationBarsPadding())
    }
}
