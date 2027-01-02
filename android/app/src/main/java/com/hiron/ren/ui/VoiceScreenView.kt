package com.hiron.ren.ui

import android.annotation.SuppressLint
import android.content.Context
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.Manifest
import android.content.pm.PackageManager
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalView
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hiron.ren.core.ApprovalAnswer
import com.hiron.ren.core.RenRuntime
import com.hiron.ren.device.ScreenOperator
import com.hiron.ren.voice.AgentMode
import com.hiron.ren.voice.Provider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.viewinterop.AndroidView
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.hiron.ren.core.Activity
import com.hiron.ren.core.RenState
import com.hiron.ren.voice.Presence
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.Flow
import org.json.JSONArray
import org.json.JSONObject

public const val VOICE_TAG: String = "voice-screen"

/** The voice screen's page in `assets/ren/web/voice.html` (android/web/src/voice). */
public object VoicePage {
    public const val ORIGIN: String = "https://appassets.androidplatform.net"
    public const val PAGE: String = "$ORIGIN/assets/ren/web/voice.html"
}

/** A line of the conversation: who said it, and what. */
public data class VoiceLine(val id: String, val you: Boolean, val text: String)

/** An approval waiting on the user, on the screen's card. */
public data class VoiceCard(val id: String, val action: String, val details: String)

/**
 * What Oubli's voice screen shows, in the design's own terms (its `look`, `word` and `mic`): the orb's look, the small
 * word under it, the centre button, what is being said and was said, the card, the grey line under what was said, the
 * white button over the drawer, and what else the drawer offers ([more], by id and label).
 */
public data class VoiceShown(
    val look: String,
    val word: String,
    val mic: String,
    val ending: Boolean,
    val lines: List<VoiceLine>,
    val card: VoiceCard? = null,
    val aside: String? = null,
    val offer: String? = null,
    val more: List<Pair<String, String>> = emptyList(),
    val globe: String? = null,
) {
    /** `window.renVoice.show`'s argument (android/web/src/voice). */
    public fun payload(): String {
        fun line(it: VoiceLine) = JSONObject().put("id", it.id).put("who", if (it.you) "you" else "oubli").put("text", it.text)
        return JSONObject()
            .put("look", look).put("word", word).put("mic", mic)
            .put("end", JSONObject().put("label", "End").put("disabled", !ending))
            .put("said", lines.lastOrNull()?.let(::line) ?: JSONObject.NULL)
            .put("lines", JSONArray(lines.map(::line)))
            .put("card", card?.let { JSONObject().put("id", it.id).put("action", it.action).put("details", it.details).put("always", true) } ?: JSONObject.NULL)
            .put("aside", aside ?: JSONObject.NULL)
            .put("offer", offer ?: JSONObject.NULL)
            .put("typing", true)
            .put("more", JSONArray(more.map { (id, label) -> JSONObject().put("id", id).put("label", label) }))
            .put("globe", globe?.let(::JSONObject) ?: JSONObject.NULL)
            .toString()
    }

    public companion object {
        public const val TRY_AGAIN: String = "Try again"
        public const val TURN_ON_MIC: String = "Turn on the microphone"

        /**
         * The screen for [state] and the voice session's [presence], as the design's states table has them. The words
         * it gives are only true ones: "Tap to approve" for a card, since Oubli doesn't take a spoken "Approve".
         */
        public fun of(state: RenState, presence: Presence?, muted: Boolean, micAllowed: Boolean, more: List<Pair<String, String>> = emptyList()): VoiceShown {
            val lines = state.messages.filter { !it.system && it.text.isNotBlank() }.map { VoiceLine(it.id, it.fromUser, it.text) }
            val card = state.approvals.firstOrNull()?.let { VoiceCard(it.id, it.label, it.details.ifBlank { it.label }) }
            val working = state.activity in WORKING || presence?.tools.orEmpty().isNotEmpty()
            val live = state.voice
            fun show(look: String, word: String, mic: String, aside: String? = null, offer: String? = null) =
                VoiceShown(look, word, mic, live, lines, card, aside, offer, more, presence?.globe)
            return when {
                live && (presence == null || presence.connecting) -> show("thinking", "Connecting", "ready")
                card != null -> show("listening", "Tap to approve", "quiet")
                live && presence?.speaking == true -> show("speaking", "Speaking", "stop")
                live && working -> show("thinking", "Thinking", "stop")
                live && muted -> show("asleep", "Muted", "off", aside = "Tap the microphone when you want me.")
                live -> show("listening", "Listening", "on")
                !micAllowed -> show("idle", "Microphone off", "off", aside = state.forceStopReason, offer = TURN_ON_MIC)
                state.activity == Activity.Failed && state.lastError != null -> show("asleep", "No connection", "off", aside = state.lastError, offer = TRY_AGAIN)
                working -> show("thinking", "Thinking", "ready", aside = state.forceStopReason)
                else -> show("idle", "Tap to talk", "ready")
            }
        }

        private val WORKING = setOf(Activity.Thinking, Activity.Searching, Activity.Working, Activity.Texting, Activity.Emailing)
    }
}

/** A tap on the voice screen. */
public sealed interface VoiceTap {
    public data object Mic : VoiceTap
    public data object End : VoiceTap
    public data object Offer : VoiceTap
    public data class Answer(val id: String, val yes: Boolean, val always: Boolean) : VoiceTap
    public data class Send(val text: String) : VoiceTap
    public data class More(val id: String) : VoiceTap
}

/**
 * Oubli's voice screen, the design's own page: every change of [shown] and of the voice's [level] goes to the page as
 * it comes, and every tap comes back through [onTap].
 */
@Composable
public fun VoiceScreenView(shown: VoiceShown, level: Flow<Float>, onTap: (VoiceTap) -> Unit, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val tap by rememberUpdatedState(onTap)
    // A page whose renderer died comes back as a new one.
    var life by remember { mutableIntStateOf(0) }
    key(life) {
        val host = remember { VoiceHost(context, onTap = { tap(it) }, onGone = { life++ }) }
        AndroidView(factory = { host.webView }, onRelease = { it.destroy() }, modifier = modifier.testTag(VOICE_TAG))
        LaunchedEffect(host, shown) { host.show(shown.payload()) }
        LaunchedEffect(host, level) { level.collect(host::level) }
    }
}

/**
 * The voice screen in the agent panel while the user talks with Oubli, and after, until they leave it: the design's
 * screen over the whole panel, under the phone's own status bar. Its centre button starts the conversation ([listen],
 * which asks for the microphone first), mutes and unmutes it, or cuts Oubli off; a card's Approve asks for the
 * fingerprint, as the approval sheet does; typing goes to the text agent, as the composer does. The drawer also offers
 * to set up screen access while Oubli can't see the screen, as the panel's banner does, and between talks with the
 * ElevenLabs voice agent the model it talks with.
 */
@Composable
public fun VoiceHome(runtime: RenRuntime, state: RenState, listen: () -> Unit, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val presence by runtime.presence.collectAsStateWithLifecycle()
    val muted by runtime.muted.collectAsStateWithLifecycle()
    val operator by ScreenOperator.state.collectAsStateWithLifecycle()
    val offReason = remember(operator) { if (operator) null else ScreenOperator.offReason(context) }
    var setup by rememberSaveable { mutableStateOf(false) }
    if (setup) ScreenAccessSheet(onDismiss = { setup = false })
    var picking by rememberSaveable { mutableStateOf(false) }
    if (picking) ModelPickerSheet(runtime, voice = true) { picking = false }
    // What the person picked on Oubli desktop, before they talk.
    LifecycleStartEffect(Unit) {
        runtime.readPicks()
        onStopOrDispose { }
    }
    val model = voiceModelInUse(runtime)
    val more = listOfNotNull(
        if (operator) null else SCREEN to (offReason ?: "Oubli can't see your screen"),
        if (state.voice || runtime.settings.provider != Provider.ElevenLabs) null else MODEL to if (model == null) "Model" else "Model · $model",
    )
    val allowed = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
    val shown = VoiceShown.of(state, presence, muted, allowed, more)
    // Ask Oubli's voice talks with Gemini Live 1 Duplex whatever the provider; the screen follows whichever is on.
    val talking = { if (runtime.strands.mode == AgentMode.Voice) runtime.strands else runtime.agent }
    val view = LocalView.current
    DisposableEffect(view) {
        val window = (view.context as? android.app.Activity)?.window
        val bars = window?.let { WindowCompat.getInsetsController(it, view) }
        val light = bars?.isAppearanceLightStatusBars
        bars?.isAppearanceLightStatusBars = false
        onDispose { if (light != null) bars.isAppearanceLightStatusBars = light }
    }
    VoiceScreenView(shown, runtime.voiceLevel, onTap = { tap ->
        when (tap) {
            VoiceTap.Mic -> when (shown.mic) {
                "ready" -> if (!state.voice) listen()
                "on" -> talking().mute(true)
                "off" -> if (state.voice) talking().mute(false) else listen()
                "stop" -> talking().cutIn()
            }
            VoiceTap.End -> talking().stop()
            VoiceTap.Offer -> listen()
            is VoiceTap.Answer ->
                if (!tap.yes) runtime.answer(tap.id, ApprovalAnswer(false))
                else (context as? FragmentActivity)?.let { authenticate(it, onOk = { runtime.answer(tap.id, ApprovalAnswer(true, tap.always)) }, onError = {}) }
            is VoiceTap.Send -> { val _ = runtime.send(tap.text) }
            is VoiceTap.More -> if (tap.id == SCREEN) setup = true else if (tap.id == MODEL) picking = true
        }
    }, modifier)
}

private const val SCREEN = "screen"
private const val MODEL = "model"

/** The voice page's WebView: it loads only the app's assets and talks back only through the `RenVoice` listener. */
private class VoiceHost(context: Context, private val onTap: (VoiceTap) -> Unit, onGone: () -> Unit) {
    private val ready = CompletableDeferred<Unit>()

    @SuppressLint("SetJavaScriptEnabled")
    val webView: WebView = WebView(context).apply {
        // A WebView that wraps its content gets a 0 px layout viewport and never draws.
        layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        setBackgroundColor(BACKGROUND)
        settings.javaScriptEnabled = true
        // The page's shared chunks read localStorage when they load, as the panel's do.
        settings.domStorageEnabled = true
        settings.allowFileAccess = false
        settings.allowContentAccess = false
        val loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(context))
            .addPathHandler("/res/", WebViewAssetLoader.ResourcesPathHandler(context))
            .build()
        webViewClient = object : WebViewClientCompat() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url) ?: com.hiron.ren.browser.McpAppSandbox.intercept(request.url)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean = true

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                onGone()
                return true
            }
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(this, "RenVoice", setOf(VoicePage.ORIGIN)) { _, message, _, isMainFrame, _ ->
                if (isMainFrame) onMessage(JSONObject(checkNotNull(message.data)))
            }
        }
        // The globe's page and data come from the server's Oubli, whose pass is the cookie the browser keeps (Browser.kt).
        CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
        loadUrl(VoicePage.PAGE)
    }

    suspend fun show(payload: String) {
        ready.await()
        webView.evaluateJavascript("window.renVoice.show($payload)", null)
    }

    fun level(level: Float) {
        if (ready.isCompleted) webView.evaluateJavascript("window.renVoice.level($level)", null)
    }

    private fun onMessage(message: JSONObject) {
        when (message.getString("type")) {
            "ready" -> { val _ = ready.complete(Unit) }
            "mic" -> onTap(VoiceTap.Mic)
            "end" -> onTap(VoiceTap.End)
            "offer" -> onTap(VoiceTap.Offer)
            "answer" -> onTap(VoiceTap.Answer(message.getString("id"), message.getBoolean("yes"), message.getBoolean("always")))
            "send" -> message.getString("text").takeIf { it.isNotBlank() }?.let { onTap(VoiceTap.Send(it)) }
            "more" -> onTap(VoiceTap.More(message.getString("id")))
        }
    }

    private companion object {
        /** The design's background, under the page while it loads. */
        const val BACKGROUND = 0xFF0C0D11.toInt()
    }
}
