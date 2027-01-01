package com.hiron.ren.mcp

import io.ktor.client.HttpClient
import io.ktor.client.engine.cio.CIO
import io.ktor.client.plugins.HttpRequestRetry
import io.ktor.client.plugins.HttpRequestRetryEvent
import io.ktor.client.plugins.retry
import io.ktor.client.plugins.sse.SSE
import io.ktor.client.plugins.websocket.WebSockets
import io.ktor.client.request.bearerAuth
import io.ktor.http.HttpStatusCode
import io.modelcontextprotocol.kotlin.sdk.client.ReconnectionOptions
import io.modelcontextprotocol.kotlin.sdk.client.mcpStreamableHttp
import io.modelcontextprotocol.kotlin.sdk.client.mcpWebSocketTransport
import io.modelcontextprotocol.kotlin.sdk.server.Server
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.jsonPrimitive

/** Where the phone stands with Oubli's hub. */
public sealed interface HubState {
    public data object Connecting : HubState

    /** The phone's tools are served through the hub. */
    public data object Attached : HubState

    /** The last try failed for [reason]; another follows. */
    public data class Retrying(val reason: String) : HubState
}

/**
 * The phone's link to Oubli's hub. A phone can't be called from outside, so it dials the hub and serves its MCP server
 * over that WebSocket (the SDK's WebSocket transport carries either side of MCP; the hub is the client on it). Ktor pings
 * the socket (https://ktor.io/docs/client-websockets.html) and dials again, a little later each time, while the hub can't
 * be reached (https://ktor.io/docs/client-request-retry.html). When the socket closes, the phone attaches again.
 */
public class HubLink(
    private val scope: CoroutineScope,
    /** The hub's WebSocket base, like `wss://<workspace host>/hub`. */
    private val url: () -> String,
    private val token: () -> String,
    private val server: () -> Server,
) {
    private val _state = MutableStateFlow<HubState>(HubState.Connecting)
    public val state: StateFlow<HubState> = _state.asStateFlow()

    private val http = HttpClient(CIO) {
        install(WebSockets) { pingIntervalMillis = 20_000 }
        install(SSE)
        install(HttpRequestRetry) { noRetry() }
    }
    private var job: Job? = null

    init {
        val _ = http.monitor.subscribe(HttpRequestRetryEvent) { _state.value = HubState.Retrying((it.response?.status ?: it.cause).toString()) }
    }

    /** Attaches the phone and keeps it attached for as long as Oubli's process lives. */
    public fun start() {
        if (job?.isActive == true) return
        job = scope.launch(Dispatchers.IO) {
            while (true) {
                _state.value = HubState.Connecting
                attachUntilClosed()
                delay(ReconnectionOptions().initialReconnectionDelay)
            }
        }
    }

    private suspend fun attachUntilClosed() {
        val closed = Job()
        val transport = http.mcpWebSocketTransport("${url().trimEnd('/')}/attach/phone") {
            bearerAuth(token())
            retry {
                retryIf(maxRetries = Int.MAX_VALUE) { _, response -> response.status != HttpStatusCode.SwitchingProtocols }
                retryOnException(retryOnTimeout = true)
            }
        }
        transport.onClose { val _ = closed.complete() }
        server().createSession(transport).onInitialized { _state.value = HubState.Attached }
        closed.join()
    }

    /** Whether Oubli desktop is on the hub too, as the hub's own `hub_peers` tool says. */
    public suspend fun desktopAttached(): Boolean {
        val hub = http.mcpStreamableHttp("${url().trimEnd('/').replaceFirst("ws", "http")}/mcp") { bearerAuth(token()) }
        return try {
            hub.callTool("hub_peers", emptyMap()).structuredContent?.get("desktop")?.jsonPrimitive?.boolean == true
        } finally {
            hub.close()
        }
    }
}
