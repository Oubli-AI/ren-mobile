package com.hiron.ren.browser

import android.net.Uri
import android.webkit.WebResourceResponse
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.nio.charset.StandardCharsets

/**
 * Distinct-origin MCP App sandbox (`https://sandbox.androidplatform.net/sandbox.html`) matching
 * `@modelcontextprotocol/ext-apps` two-origin isolation for Android WebView pages hosted on
 * `https://appassets.androidplatform.net`.
 */
public object McpAppSandbox {
    public const val HOST: String = "sandbox.androidplatform.net"
    public const val ORIGIN: String = "https://$HOST"

    private val INVALID_DOMAIN = Regex("""[;\r\n'"\s]""")

    public fun intercept(uri: Uri): WebResourceResponse? {
        if (uri.host != HOST) return null
        if (uri.path != "/sandbox.html") {
            return WebResourceResponse(
                "text/plain",
                "utf-8",
                404,
                "Not Found",
                mapOf("Cache-Control" to "no-store"),
                ByteArrayInputStream("Not Found".toByteArray(StandardCharsets.UTF_8)),
            )
        }
        val csp = uri.getQueryParameter("csp")?.let { raw -> runCatching { JSONObject(raw) }.getOrNull() }
        val headers = mapOf(
            "Content-Security-Policy" to buildCspHeader(csp),
            "Cache-Control" to "no-store",
            "X-Content-Type-Options" to "nosniff",
        )
        return WebResourceResponse(
            "text/html",
            "utf-8",
            200,
            "OK",
            headers,
            ByteArrayInputStream(SANDBOX_HTML.toByteArray(StandardCharsets.UTF_8)),
        )
    }

    internal fun buildCspHeader(csp: JSONObject?): String {
        val resourceDomains = sanitize(csp?.optJSONArray("resourceDomains")).joinToString(" ")
        val connectDomains = sanitize(csp?.optJSONArray("connectDomains")).joinToString(" ")
        val frameDomains = sanitize(csp?.optJSONArray("frameDomains")).joinToString(" ").ifEmpty { null }
        val baseUriDomains = sanitize(csp?.optJSONArray("baseUriDomains")).joinToString(" ").ifEmpty { null }

        return listOf(
            "default-src 'self' 'unsafe-inline'",
            "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: data: $resourceDomains".trim(),
            "style-src 'self' 'unsafe-inline' blob: data: $resourceDomains".trim(),
            "img-src 'self' data: blob: $resourceDomains".trim(),
            "font-src 'self' data: blob: $resourceDomains".trim(),
            "media-src 'self' data: blob: $resourceDomains".trim(),
            "connect-src 'self' $connectDomains".trim(),
            "worker-src 'self' blob: $resourceDomains".trim(),
            if (frameDomains != null) "frame-src $frameDomains" else "frame-src 'none'",
            "object-src 'none'",
            if (baseUriDomains != null) "base-uri $baseUriDomains" else "base-uri 'none'",
        ).joinToString("; ")
    }

    private fun sanitize(array: JSONArray?): List<String> {
        if (array == null) return emptyList()
        return buildList {
            for (i in 0 until array.length()) {
                val entry = array.optString(i, "")
                if (entry.isNotEmpty() && !INVALID_DOMAIN.containsMatchIn(entry)) add(entry)
            }
        }
    }

    private val SANDBOX_HTML = """<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>MCP App Sandbox</title>
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: transparent; }
    iframe { width: 100%; height: 100%; border: none; display: block; }
  </style>
</head>
<body>
<script>
(function () {
  var ALLOWED_REFERRER = /^https:\/\/appassets\.androidplatform\.net(\/|$)/;
  var RESOURCE_READY = "ui/notifications/sandbox-resource-ready";
  var PROXY_READY = "ui/notifications/sandbox-proxy-ready";

  if (window.self === window.top) {
    throw new Error("MCP App sandbox may only load inside an iframe.");
  }

  var expectedHostOrigin = "https://appassets.androidplatform.net";
  if (document.referrer && !ALLOWED_REFERRER.test(document.referrer)) {
    throw new Error("Embedding origin not allowed: " + document.referrer);
  }
  var ownOrigin = new URL(window.location.href).origin;

  var inner = document.createElement("iframe");
  inner.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms");
  document.body.appendChild(inner);

  function buildAllowAttr(permissions) {
    if (!permissions || typeof permissions !== "object") return "";
    var list = [];
    if (permissions.camera) list.push("camera");
    if (permissions.microphone) list.push("microphone");
    if (permissions.geolocation) list.push("geolocation");
    if (permissions.clipboardWrite) list.push("clipboard-write");
    return list.join("; ");
  }

  window.addEventListener("message", function (event) {
    if (event.source === window.parent) {
      if (event.origin !== expectedHostOrigin) return;
      var data = event.data;
      if (data && data.method === RESOURCE_READY && data.params) {
        var params = data.params;
        if (typeof params.sandbox === "string") inner.setAttribute("sandbox", params.sandbox);
        var allowAttr = buildAllowAttr(params.permissions);
        if (allowAttr) inner.setAttribute("allow", allowAttr);
        if (typeof params.html === "string") {
          var doc = inner.contentDocument || (inner.contentWindow && inner.contentWindow.document);
          if (doc) { doc.open(); doc.write(params.html); doc.close(); }
          else { inner.srcdoc = params.html; }
        }
      } else if (inner && inner.contentWindow) {
        inner.contentWindow.postMessage(data, "*");
      }
    } else if (event.source === inner.contentWindow) {
      if (event.origin !== ownOrigin) return;
      window.parent.postMessage(event.data, expectedHostOrigin);
    }
  });

  window.parent.postMessage({ jsonrpc: "2.0", method: PROXY_READY, params: {} }, expectedHostOrigin);
})();
</script>
</body>
</html>"""
}
