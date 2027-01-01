package com.hiron.ren.ui

import android.annotation.SuppressLint
import android.content.Context
import android.net.Uri
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.viewinterop.AndroidView
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.hiron.ren.core.Activity
import com.hiron.ren.core.ChatMessage
import com.hiron.ren.core.RenState
import com.hiron.ren.core.Answer
import com.hiron.ren.core.ChainOfThought
import com.hiron.ren.core.ImageResult
import com.hiron.ren.core.ImageSearchApiResponse
import com.hiron.ren.core.LlmContextApiResponse
import com.hiron.ren.core.LocalPlaceSearchApiResponse
import com.hiron.ren.core.LocationResult
import com.hiron.ren.core.NewsSearchApiResponse
import com.hiron.ren.core.Reply
import com.hiron.ren.core.SearchKind
import com.hiron.ren.core.SearchResult
import com.hiron.ren.core.ToolState
import com.hiron.ren.core.ToolStep
import com.hiron.ren.core.VideoSearchApiResponse
import com.hiron.ren.core.WebSearchApiResponse
import com.hiron.ren.voice.SearchTools
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import org.json.JSONArray
import org.json.JSONObject
import java.net.URI
import kotlin.math.roundToInt

public const val CHAT_TAG: String = "chat"

/** The agent panel's chat page in `assets/ren/web/panel/` (android/web/src/panel) and what it is sent (its `model.ts`). */
public object ChatPage {
    public const val ORIGIN: String = "https://appassets.androidplatform.net"
    public const val PAGE: String = "$ORIGIN/assets/ren/web/panel/index.html"

    /** The image and video results a step shows: two rows of the page's grid. */
    private const val PICTURES = 6
    private const val VIDEOS = 4

    private val BUSY = setOf(Activity.Thinking, Activity.Searching, Activity.Working, Activity.Texting, Activity.Emailing, Activity.Waiting)

    /** The user's message is in and nothing of Oubli's reply has arrived yet, or only its reasoning, still streaming. */
    public fun working(state: RenState): Boolean = state.activity in BUSY &&
        state.messages.lastOrNull()?.let { it.fromUser || (it.parts.isEmpty() && it.reasoning?.streaming == true) } == true

    /** `window.renChat.show`'s argument. */
    public fun payload(state: RenState): String = JSONObject()
        .put("messages", JSONArray(state.messages.map(::message)))
        .put("working", working(state))
        .put("error", state.lastError ?: JSONObject.NULL)
        .toString()

    private fun message(m: ChatMessage): JSONObject = when {
        m.system -> JSONObject().put("from", "app").put("id", m.id).put("text", m.text)
        m.fromUser -> JSONObject().put("from", "user").put("id", m.id).put("text", m.text)
        else -> JSONObject().put("from", "assistant").put("id", m.id)
            .put(
                "reasoning",
                m.reasoning?.takeIf { it.text.isNotBlank() }?.let {
                    JSONObject().put("text", it.text).put("streaming", it.streaming).put("seconds", it.seconds ?: JSONObject.NULL)
                } ?: JSONObject.NULL,
            )
            .put(
                "parts",
                JSONArray(
                    m.parts.mapNotNull { part ->
                        when (part) {
                            is Reply -> if (part.text.isBlank()) null else JSONObject().put("type", "text").put("id", part.id).put("text", part.text)
                            is ToolStep -> step(part)
                            is ChainOfThought -> JSONObject().put("type", "chain").put("id", part.id)
                                .put("serverToolCalls", JSONArray(part.serverToolCalls.map { JSONObject().put("id", it.id).put("name", it.name).put("arguments", it.arguments) }))
                                .put("citations", JSONArray(part.citations.map { JSONObject().put("title", it.title ?: JSONObject.NULL).put("url", it.url) }))
                        }
                    },
                ),
            )
    }

    private fun step(step: ToolStep): JSONObject {
        val kind = SearchTools.NAMES[step.name]
        val found = step.search?.response
        val links = when (found) {
            is WebSearchApiResponse -> found.web?.results.orEmpty().map(::link)
            is NewsSearchApiResponse -> found.results.map(::link)
            is LlmContextApiResponse -> found.grounding.generic.map { link(it.title, it.url, found.sources[it.url]?.siteName ?: host(it.url)) }
            is LocalPlaceSearchApiResponse -> found.results.orEmpty().map { link(it.title, geo(it), it.title) }
            is Answer -> found.citations.map { link(it.snippet ?: it.url, it.url, host(it.url)) }
            is ImageSearchApiResponse, is VideoSearchApiResponse, null -> emptyList()
        }
        val pictures = images(step).take(PICTURES).mapIndexed { i, image ->
            JSONObject().put("n", i + 1).put("title", image.title).put("thumbnail", image.thumbnail?.src)
        }
        val videos = (found as? VideoSearchApiResponse)?.results.orEmpty().take(VIDEOS).map { video ->
            JSONObject().put("title", video.title).put("url", video.url)
                .put("thumbnail", video.thumbnail?.src ?: JSONObject.NULL).put("duration", video.video?.duration ?: JSONObject.NULL)
        }
        val detail = if (step.state == ToolState.Failed) "Didn't work" else step.search?.query?.takeIf { it.isNotBlank() }?.let { "“$it”" }
        return JSONObject().put("type", "tool").put("id", step.id)
            .put("name", step.name)
            .put("kind", kind?.wire ?: "tool")
            .put("label", label(step, kind))
            .put("detail", detail ?: JSONObject.NULL)
            .put("input", step.input ?: JSONObject.NULL)
            .put("output", step.output ?: JSONObject.NULL)
            .put(
                "state",
                when (step.state) {
                    ToolState.Running -> "running"
                    ToolState.Done -> "done"
                    ToolState.Failed -> "failed"
                },
            )
            .put("links", JSONArray(links))
            .put("pictures", JSONArray(pictures))
            .put("videos", JSONArray(videos))
    }

    /** A search says what it does while it runs and what it did once it's back; any other tool goes by its name. */
    internal fun label(step: ToolStep, kind: SearchKind?): String {
        val running = step.state == ToolState.Running
        return when (kind) {
            SearchKind.Web -> if (running) "Searching the web" else "Searched the web"
            SearchKind.News -> if (running) "Searching the news" else "Searched the news"
            SearchKind.Images -> if (running) "Searching images" else "Searched images"
            SearchKind.Videos -> if (running) "Searching videos" else "Searched videos"
            SearchKind.Places -> if (running) "Searching places" else "Searched places"
            SearchKind.Context -> if (running) "Reading pages" else "Read pages"
            SearchKind.Answers -> if (running) "Looking for an answer" else "Looked for an answer"
            null -> {
                // An MCP tool is named after its server first (`oubliai-telnyx_search`).
                val name = if (step.type == "mcp") step.name.substringAfter('_') else step.name
                name.replace('_', ' ').replaceFirstChar { it.uppercaseChar() }
            }
        }
    }

    private fun link(result: SearchResult) = link(result.title, result.url, result.profile?.name ?: host(result.url))

    private fun link(title: String, url: String, name: String) = JSONObject().put("title", title).put("url", url).put("name", name)

    private fun host(url: String): String = runCatching { URI(url).host }.getOrNull()?.removePrefix("www.") ?: url

    /** Maps' `geo:` search at the place, labelled with its name, or by its address when it has no coordinates. */
    private fun geo(place: LocationResult): String = place.coordinates?.let { (lat, long) -> "geo:0,0?q=$lat,$long(${Uri.encode(place.title)})" }
        ?: "geo:0,0?q=${Uri.encode(place.postalAddress?.displayAddress ?: place.title)}"

    private fun images(step: ToolStep): List<ImageResult> = (step.search?.response as? ImageSearchApiResponse)?.results.orEmpty()

    /** The image result [n] (from 1) of the step [step]. */
    public fun image(state: RenState, step: String, n: Int): ImageResult? = state.messages.asSequence()
        .flatMap { it.parts }
        .filterIsInstance<ToolStep>()
        .firstOrNull { it.id == step }
        ?.let(::images)?.getOrNull(n - 1)
}

/**
 * The conversation as Oubli desktop's agent panel draws it, on its Conversation, Message, Response, Chain of Thought
 * and Tool, on the chat page. Its text follows the system font size.
 * Links open outside Oubli; an image result opens full size here.
 */
@Composable
public fun ChatView(state: RenState, modifier: Modifier = Modifier) {
    val latest by rememberUpdatedState(state)
    val zoom = (LocalDensity.current.fontScale * 100).roundToInt()
    val background = LocalPalette.current.bg.toArgb()
    var viewing by remember { mutableStateOf<Pair<ImageResult, Int>?>(null) }
    // A page whose renderer died comes back as a new one.
    var life by remember { mutableIntStateOf(0) }
    key(life) {
        val context = LocalContext.current
        val host = remember {
            ChatHost(context, background, onImage = { step, n -> ChatPage.image(latest, step, n)?.let { viewing = it to n } }, onGone = { life++ })
        }
        AndroidView(
            factory = { host.webView },
            update = { it.settings.textZoom = zoom },
            onRelease = { it.destroy() },
            modifier = modifier.testTag(CHAT_TAG),
        )
        LaunchedEffect(host) {
            // The newest chat, as often as the page can take it: built off the main thread, at most one a frame.
            snapshotFlow { latest }
                .map(ChatPage::payload)
                .distinctUntilChanged()
                .flowOn(Dispatchers.Default)
                .conflate()
                .collect { payload ->
                    host.show(payload)
                    delay(FRAME_MS)
                }
        }
    }
    viewing?.let { (item, n) -> ImageViewer(item, n) { viewing = null } }
}

private const val FRAME_MS = 32L

/**
 * The chat page's WebView: the page and its chunks load from the app's assets, result pictures from the web, and it
 * talks back through the `RenChat` web message listener.
 */
private class ChatHost(context: Context, background: Int, private val onImage: (String, Int) -> Unit, onGone: () -> Unit) {
    private var ready = false
    private var pending: String? = null

    @SuppressLint("SetJavaScriptEnabled")
    val webView: WebView = WebView(context).apply {
        // A WebView that wraps its content gets a 0 px layout viewport, and the chat never draws.
        layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        setBackgroundColor(background)
        settings.javaScriptEnabled = true
        // The panel page's shared chunks read localStorage when they load; without DOM storage it is null, the
        // script throws, and the chat stays blank.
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

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val _ = openExternally(view.context, request.url.toString())
                return true
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                ready = false
                onGone()
                return true
            }

            override fun onPageFinished(view: WebView, url: String?) {
                if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) onMessage("""{"type":"ready"}""")
            }
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(this, "RenChat", setOf(ChatPage.ORIGIN)) { _, message, _, isMainFrame, _ ->
                if (isMainFrame) onMessage(message.data.orEmpty())
            }
        }
        // The globe's page and data come from the server's Oubli, whose pass is the cookie the browser keeps (Browser.kt).
        CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
        loadUrl(ChatPage.PAGE)
    }

    fun show(payload: String) {
        pending = payload
        if (ready) webView.evaluateJavascript("window.renChat.show($payload)", null)
    }

    private fun onMessage(data: String) {
        val message = runCatching { JSONObject(data) }.getOrNull() ?: return
        when (message.optString("type")) {
            "ready" -> {
                ready = true
                pending?.let(::show)
            }
            "image" -> onImage(message.optString("step"), message.optInt("n"))
        }
    }
}
