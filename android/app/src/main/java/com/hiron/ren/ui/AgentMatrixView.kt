package com.hiron.ren.ui

import android.annotation.SuppressLint
import android.content.Context
import android.view.ViewGroup
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.viewinterop.AndroidView
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.hiron.ren.voice.MatrixShow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.filterNotNull
import org.json.JSONObject

public const val MATRIX_TAG: String = "matrix"

/** The voice agent's Matrix page in `assets/ren/web/matrix/` (android/web/src/matrix). */
public object MatrixPage {
    public const val ORIGIN: String = "https://appassets.androidplatform.net"
    public const val PAGE: String = "$ORIGIN/assets/ren/web/matrix/index.html"
}

/**
 * Oubli as ElevenLabs UI's Matrix while the user talks to the ElevenLabs voice agent, on its own page: every change of
 * [shown] goes to the page as it comes, without recomposing the panel around it.
 */
@Composable
public fun AgentMatrixView(shown: StateFlow<MatrixShow?>, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val background = LocalPalette.current.bg.toArgb()
    val host = remember { MatrixHost(context, background) }
    AndroidView(
        factory = { host.webView },
        onRelease = { it.destroy() },
        modifier = modifier.testTag(MATRIX_TAG).semantics { contentDescription = "Oubli" },
    )
    LaunchedEffect(host) {
        shown.filterNotNull().collect { host.show(it.payload()) }
    }
}

/** The Matrix page's WebView: it loads only the app's assets and talks back only through the `RenMatrix` listener. */
private class MatrixHost(context: Context, background: Int) {
    private var ready = false
    private var pending: String? = null

    @SuppressLint("SetJavaScriptEnabled")
    val webView: WebView = WebView(context).apply {
        // A WebView that wraps its content gets a 0 px layout viewport and never draws.
        layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        setBackgroundColor(background)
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
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse =
                loader.shouldInterceptRequest(request.url) ?: WebResourceResponse("text/plain", "utf-8", 404, "blocked", null, null)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean = true

            // The Matrix's renderer died: the strip stays empty until the panel opens again.
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                ready = false
                view.visibility = android.view.View.GONE
                return true
            }

            override fun onPageFinished(view: WebView, url: String?) {
                if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) onMessage("""{"type":"ready"}""")
            }
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(this, "RenMatrix", setOf(MatrixPage.ORIGIN)) { _, message, _, isMainFrame, _ ->
                if (isMainFrame) onMessage(message.data.orEmpty())
            }
        }
        loadUrl(MatrixPage.PAGE)
    }

    fun show(payload: String) {
        pending = payload
        if (ready) webView.evaluateJavascript("window.renMatrix.show($payload)", null)
    }

    private fun onMessage(data: String) {
        val message = runCatching { JSONObject(data) }.getOrNull() ?: return
        if (message.optString("type") == "ready") {
            ready = true
            pending?.let(::show)
        }
    }
}
