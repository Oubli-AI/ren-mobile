package com.hiron.ren.mcp

import com.hiron.ren.browser.Browser
import com.hiron.ren.browser.SearchLevel
import com.hiron.ren.core.Vault
import com.hiron.ren.core.VaultItem
import io.modelcontextprotocol.kotlin.sdk.server.Server
import io.modelcontextprotocol.kotlin.sdk.server.ServerOptions
import io.modelcontextprotocol.kotlin.sdk.types.CallToolRequest
import io.modelcontextprotocol.kotlin.sdk.types.CallToolResult
import io.modelcontextprotocol.kotlin.sdk.types.Implementation
import io.modelcontextprotocol.kotlin.sdk.types.ServerCapabilities
import io.modelcontextprotocol.kotlin.sdk.types.TextContent
import io.modelcontextprotocol.kotlin.sdk.types.Tool
import io.modelcontextprotocol.kotlin.sdk.types.success
import okhttp3.OkHttpClient
import org.json.JSONObject

/**
 * Oubli's phone as one MCP server: the phone tools, `request_approval`, the search tools, the browser's tools and the
 * vault's. The device tools go to [run], the same function the client tools use, `request_approval` to [approve] and the
 * search tools to [search] (served only with one). Each answers what the agent is told, or throws, which the SDK answers;
 * the `browser_*` tools drive [browser], and they and the `vault_*` tools use [vault]'s items, each use after
 * [consent]; `app_crashes` answers with Oubli's own crash log ([crashes]). Every answer leaves with the vault's
 * values taken out ([Vault.scrub]).
 * [version] is the app's version name, reported in `initialize`.
 */
public class PhoneMcpServer(
    private val version: String,
    private val browser: Browser,
    private val level: () -> SearchLevel,
    private val approve: suspend (JSONObject) -> String,
    private val search: (suspend (String, JSONObject) -> String)?,
    private val vault: Vault,
    private val consent: suspend (VaultItem, String) -> Boolean,
    private val http: OkHttpClient,
    private val crashes: () -> JSONObject,
    private val run: suspend (String, JSONObject) -> String,
) {
    public fun build(): Server {
        val server = Server(
            serverInfo = Implementation(name = "ren-phone", version = version, title = "Oubli phone"),
            options = ServerOptions(capabilities = ServerCapabilities(tools = ServerCapabilities.Tools(listChanged = false))),
        )
        fun add(tool: Tool, handle: suspend (JSONObject) -> CallToolResult) = server.addTool(tool) { request -> scrubbed(handle(input(request))) }
        PhoneTools.all.forEach { tool -> add(tool) { CallToolResult.success(run(tool.name, it)) } }
        add(PhoneTools.approval) { CallToolResult.success(approve(it)) }
        add(PhoneTools.crashes) { CallToolResult.success(crashes().toString()) }
        search?.let { search -> PhoneTools.searches.forEach { tool -> add(tool) { CallToolResult.success(search(tool.name, it)) } } }
        val pages = BrowserTools(browser, level, vault, consent)
        pages.tools.forEach { tool -> add(tool) { pages.call(tool.name, it) } }
        val safe = VaultTools(vault, http, consent)
        safe.tools.forEach { tool -> add(tool) { safe.call(tool.name, it) } }
        return server
    }

    private fun scrubbed(result: CallToolResult): CallToolResult =
        result.copy(content = result.content.map { if (it is TextContent) TextContent(vault.scrub(it.text)) else it })

    public companion object {
        /** The MCP arguments as the JSON object [com.hiron.ren.device.DeviceTools] reads; both sides are plain JSON. */
        internal fun input(request: CallToolRequest): JSONObject = request.arguments?.let { JSONObject(it.toString()) } ?: JSONObject()

        /** The arguments as the map the client tools' handlers read, the way the ElevenLabs SDK hands them over. */
        public fun parameters(input: JSONObject): Map<String, Any> = input.keys().asSequence().associateWith { input.get(it) }
    }
}
