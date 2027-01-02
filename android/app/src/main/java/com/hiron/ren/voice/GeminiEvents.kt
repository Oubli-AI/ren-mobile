package com.hiron.ren.voice

import com.hiron.ren.core.Activity
import com.hiron.ren.core.ChainOfThought
import com.hiron.ren.core.ChatMessage
import com.hiron.ren.core.ChatPart
import com.hiron.ren.core.Reasoning
import com.hiron.ren.core.RenState
import com.hiron.ren.core.RenStore
import com.hiron.ren.core.Reply
import com.hiron.ren.core.ServerToolCall
import com.hiron.ren.core.ToolState
import com.hiron.ren.core.ToolStep
import com.hiron.ren.core.WebCitation
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/**
 * Builds the chat from the Strands events Oubli on the server sends (`PanelRuntimeManager` v1 SSE envelopes on
 * `/chat` and `/sessions/{id}/events`, plus `/bidi` WebSocket events and tool result `message` blocks).
 * Every step keeps the tool's whole input and output.
 */
public object GeminiEvents {
    /** A turn the model's provider failed (its own words after this). */
    public const val TURN_FAILED: String = "The agent couldn't answer: "

    /** The tools that run on the phone, which the chat shows as the phone's own. */
    private val PHONE = AgentTools.NAMES.toSet() + AgentTools.REQUEST_APPROVAL + SearchTools.NAMES.keys

    /** The agents' private journal (Oubli's `journal` tool), which the chat never shows. */
    private const val JOURNAL = "journal"

    /** What the model writes of its turn. */
    private val WRITTEN = setOf("reasoning_delta", "text_delta", "tool_input")

    /** A gRPC provider's own sentence inside its error's text (`… details = "Your team … spending limit." …`), as on Oubli desktop. */
    private val GRPC_DETAILS = Regex("""\bdetails = "((?:[^"\\]|\\.)*)"""")

    /** [state] after [event]; events the chat doesn't show leave it unchanged. */
    public fun apply(state: RenState, event: JSONObject, now: Long = System.currentTimeMillis()): RenState = when {
        event.optInt("version", 0) == 1 && event.has("type") -> panel(state, event, now)
        event.has("type") -> bidi(state, event)
        event.has("message") -> message(settled(state, now), event.optJSONObject("message") ?: return state)
        else -> state
    }

    /** Hydrates the latest assistant turn from a `PanelRuntimeManager` snapshot when SSE missed events. */
    public fun applySnapshot(state: RenState, snapshot: JSONObject, now: Long = System.currentTimeMillis()): RenState {
        val status = snapshot.optString("status")
        val messages = snapshot.optJSONArray("messages")
        var updated = settled(state, now).copy(lastError = null)
        if (messages != null) {
            val all = (0 until messages.length()).mapNotNull(messages::optJSONObject)
            val lastUserIdx = all.indexOfLast { msg ->
                if (msg.optString("role") != "user") return@indexOfLast false
                val content = msg.optJSONArray("content") ?: return@indexOfLast false
                (0 until content.length()).mapNotNull(content::optJSONObject).none { it.has("toolResult") }
            }
            val tail = if (lastUserIdx >= 0) all.drop(lastUserIdx + 1) else all
            if (tail.isNotEmpty()) {
                updated = RenStore.turn(updated) { it.copy(parts = emptyList(), reasoning = null) }
                for (msg in tail) {
                    val content = msg.optJSONArray("content") ?: continue
                    val blocks = (0 until content.length()).mapNotNull(content::optJSONObject)
                    if (msg.optString("role") == "assistant") {
                        val reasoningText = blocks.mapNotNull { it.optJSONObject("reasoningContent")?.optJSONObject("reasoningText")?.optString("text") }
                            .filter(String::isNotBlank)
                            .joinToString("\n\n")
                        if (reasoningText.isNotEmpty()) {
                            updated = RenStore.turn(updated) { m ->
                                val prev = m.reasoning?.text.orEmpty()
                                val combined = if (prev.isBlank()) reasoningText else "$prev\n\n$reasoningText"
                                m.copy(reasoning = Reasoning(combined, spentMs = m.reasoning?.spentMs ?: 0L))
                            }
                        }
                    }
                    updated = message(updated, msg)
                }
            }
        }
        return when (status) {
            "completed", "cancelled" -> closeStreamingReply(updated).copy(activity = Activity.Done)
            "interrupted" -> ended(closeStreamingReply(updated), extractInterruptReasons(snapshot.optJSONArray("interrupts")))
            "error", "failed" -> {
                val why = reason(snapshot.opt("error")) ?: snapshot.optJSONObject("result")?.optString("stop_reason").orEmpty()
                closeStreamingReply(updated).copy(lastError = TURN_FAILED + why, activity = Activity.Failed)
            }
            else -> updated
        }
    }

    /** Applies a `PanelRuntimeManager` v1 SSE envelope (`agent/api/core/panel_runtime.py`). */
    private fun panel(shown: RenState, event: JSONObject, now: Long): RenState {
        val nested = (event.optJSONArray("node_path")?.length() ?: 0) > 0
        if (nested) return shown
        val type = event.optString("type")
        // Why an attempt failed shows until the model writes again or its answer is complete.
        val over = type in WRITTEN || (type == "run_finished" && event.optString("status") == "completed")
        val state = if (over) shown.copy(lastError = null) else shown
        return when (type) {
            "run_started" -> state.copy(activity = Activity.Thinking, lastError = null)
            "reasoning_delta" -> thought(state, event.optString("data"), now)
            "text_delta" -> streamed(settled(state, now), event.optString("data"))
            "tool_input" -> {
                val closed = closeStreamingReply(settled(state, now))
                val use = JSONObject()
                    .put("toolUseId", event.optString("id"))
                    .put("name", event.optString("name"))
                    .put("input", event.opt("input") ?: JSONObject())
                used(closed, use)
            }
            "tool_result" -> {
                val res = JSONObject()
                    .put("toolUseId", event.optString("id"))
                    .put("status", event.optString("status", "success"))
                    .put("content", event.optJSONArray("content") ?: JSONArray())
                result(settled(state, now), res)
            }
            "citation" -> chain(state, citationFrom(event.optJSONObject("citation"))?.let(::listOf).orEmpty(), emptyList())
            "metadata" -> chain(state, emptyList(), callsFrom(event.optJSONObject("metadata")?.optJSONArray("serverToolCalls")))
            // Strands' own event: a model call failed for good. The server starts over by itself.
            "force_stop" -> state.copy(lastError = TURN_FAILED + reason(event.opt("force_stop_reason")).orEmpty())
            // A tool's retry has the tool's id; the model's answer stands.
            "retry" -> if (event.has("id")) state else startedOver(state, event)
            "error" -> closeStreamingReply(settled(state, now)).copy(lastError = TURN_FAILED + reason(event.opt("error")).orEmpty(), activity = Activity.Failed)
            "run_finished" -> {
                val closed = closeStreamingReply(settled(state, now))
                val status = event.optString("status")
                if (status == "error" || status == "failed") {
                    return closed.copy(lastError = closed.lastError ?: (TURN_FAILED + event.optString("stop_reason")), activity = Activity.Failed)
                }
                val withFallbackText = ensureResultText(closed, event.optJSONObject("result"))
                val interrupts = event.optJSONArray("interrupts") ?: event.optJSONObject("result")?.optJSONArray("interrupts")
                ended(withFallbackText, extractInterruptReasons(interrupts))
            }
            else -> state
        }
    }

    /**
     * Why the model or its run failed: the words of the exception, as Strands has them (`force_stop_reason`) or as the server sends them,
     * `{type, message}` in its `error` and `retry` events and its snapshot. A run without one failed by what made the model stop, its
     * `stop_reason`, as on Oubli desktop (`panel-stream.ts`).
     */
    private fun reason(error: Any?): String? = when (error) {
        is JSONObject -> error.optString("message").ifBlank { error.optString("type") }
        is String -> error
        else -> null
    }?.let { text -> GRPC_DETAILS.find(text)?.groupValues?.get(1)?.replace(Regex("""\\(.)"""), "$1") ?: text }

    /** A model call's citations and server-side tool calls join the Chain of Thought it already has, or start one. */
    private fun chain(state: RenState, citations: List<WebCitation>, calls: List<ServerToolCall>): RenState {
        if (citations.isEmpty() && calls.isEmpty()) return state
        return RenStore.turn(state) { m ->
            val last = m.parts.lastOrNull() as? ChainOfThought
            val current = last ?: ChainOfThought("chain:" + UUID.randomUUID().toString().take(12), emptyList(), emptyList())
            val updated = current.copy(
                serverToolCalls = current.serverToolCalls.filter { known -> calls.none { it.id == known.id } } + calls,
                citations = current.citations + citations.filter { new -> current.citations.none { it.url == new.url } },
            )
            m.copy(parts = if (last != null) m.parts.dropLast(1) + updated else m.parts + updated)
        }
    }

    /** A Strands `Citation` with a web location (`location.web.url`), with its `title` when it has one. */
    private fun citationFrom(citation: JSONObject?): WebCitation? {
        val url = citation?.optJSONObject("location")?.optJSONObject("web")?.optString("url").orEmpty()
        if (url.isEmpty()) return null
        return WebCitation(citation?.optString("title")?.takeIf(String::isNotEmpty), url)
    }

    /** `serverToolCalls` entries with their three fields (strands_xai xAIModel: id, name, arguments). */
    private fun callsFrom(calls: JSONArray?): List<ServerToolCall> = (0 until (calls?.length() ?: 0))
        .mapNotNull { calls?.optJSONObject(it) }
        .filter { it.has("id") && it.has("name") && it.has("arguments") }
        .map { ServerToolCall(it.optString("id"), it.optString("name"), it.optString("arguments")) }

    private fun closeStreamingReply(state: RenState): RenState = RenStore.turn(state) { m ->
        val last = m.parts.lastOrNull()
        if (last is Reply && last.streaming) {
            m.copy(parts = m.parts.dropLast(1) + ChatEvents.reply(last.id, last.raw, streaming = false))
        } else {
            m
        }
    }

    /**
     * The model failed, and Strands (after a rate limit: `reason` is the exception) or the server (after `force_stop`) starts over by
     * itself: the reply it was writing goes, and why it failed shows until it writes again.
     */
    private fun startedOver(state: RenState, event: JSONObject): RenState {
        val why = reason(event.optJSONObject("reason"))
        val last = state.messages.lastOrNull()?.parts?.lastOrNull()
        val kept = if (last is Reply && last.streaming) RenStore.turn(state) { m -> m.copy(parts = m.parts.dropLast(1)) } else state
        return if (why == null) kept else kept.copy(lastError = TURN_FAILED + why)
    }

    private fun ensureResultText(state: RenState, result: JSONObject?): RenState {
        val msg = result?.optJSONObject("message") ?: return state
        val content = msg.optJSONArray("content") ?: return state
        val text = (0 until content.length()).mapNotNull(content::optJSONObject)
            .filter { it.has("text") }
            .joinToString("") { it.optString("text") }
            .trim()
        if (text.isEmpty()) return state
        val last = state.messages.lastOrNull()?.takeIf { !it.fromUser }
        if (last?.parts?.any { it is Reply && it.raw.trim() == text } == true) return state
        return RenStore.turn(state) { m ->
            if (m.parts.lastOrNull() is Reply) m
            else m.copy(parts = m.parts + ChatEvents.reply("reply:" + UUID.randomUUID().toString().take(12), text, streaming = false))
        }
    }

    private fun extractInterruptReasons(interrupts: JSONArray?): JSONArray? {
        if (interrupts == null || interrupts.length() == 0) return null
        val out = JSONArray()
        for (i in 0 until interrupts.length()) {
            val item = interrupts.opt(i)
            val reason = when (item) {
                is JSONObject -> item.opt("reason")?.toString().orEmpty()
                is String -> item
                else -> ""
            }
            if (reason.isNotBlank()) out.put(reason)
        }
        return out
    }

    private fun bidi(state: RenState, event: JSONObject): RenState {
        val user = event.optString("role") == "user"
        return when (event.optString("type")) {
            "bidi_transcript_delta" -> if (user) state else streamed(state, event.optString("delta"))
            "bidi_transcript_block" -> if (user) heard(state, event.optString("transcript")) else spoken(state, event.optString("transcript"))
            "bidi_tool_use_blocks" -> event.optJSONArray("tool_uses")?.let { uses -> (0 until uses.length()).mapNotNull(uses::optJSONObject).fold(state, ::used) } ?: state
            else -> state
        }
    }

    /** Reasoning adds to the turn's one reasoning block; a segment after a reply or a tool call starts a paragraph. */
    private fun thought(state: RenState, text: String, now: Long): RenState = if (text.isEmpty()) state else RenStore.turn(state.copy(activity = Activity.Thinking)) { m ->
        val r = m.reasoning ?: Reasoning("")
        val gap = if (r.streaming || r.text.isBlank() || r.text.endsWith("\n\n")) "" else "\n\n"
        m.copy(reasoning = r.copy(text = r.text + gap + text, openedAt = r.openedAt ?: now))
    }

    /** The reasoning segment that was streaming ends when the model writes its reply, calls a tool or stops. */
    private fun settled(state: RenState, now: Long): RenState {
        val last = state.messages.lastOrNull() ?: return state
        val opened = last.reasoning?.openedAt ?: return state
        return RenStore.turn(state) { m ->
            val r = m.reasoning ?: return@turn m
            m.copy(reasoning = r.copy(spentMs = r.spentMs + (now - opened).coerceAtLeast(0), openedAt = null))
        }
    }

    /** What the user said in a voice session. */
    private fun heard(state: RenState, text: String): RenState {
        if (text.isBlank()) return state
        val message = ChatMessage("agent:" + UUID.randomUUID().toString().take(12), true, text)
        return state.copy(messages = state.messages + message, activity = Activity.Thinking, lastError = null)
    }

    /** Oubli's whole spoken reply replaces what streamed. */
    private fun spoken(state: RenState, text: String): RenState = RenStore.turn(state.copy(activity = Activity.Done)) { m ->
        val last = m.parts.lastOrNull()
        when {
            last is Reply && last.streaming -> m.copy(parts = m.parts.dropLast(1) + ChatEvents.reply(last.id, text.ifBlank { last.raw }, streaming = false))
            text.isNotBlank() -> m.copy(parts = m.parts + ChatEvents.reply("reply:" + UUID.randomUUID().toString().take(12), text, streaming = false))
            else -> m
        }
    }

    /** Text adds to the reply that is streaming, or starts one. */
    private fun streamed(state: RenState, text: String): RenState = if (text.isEmpty()) state else RenStore.turn(state) { m ->
        val last = m.parts.lastOrNull()
        if (last is Reply && last.streaming) {
            m.copy(parts = m.parts.dropLast(1) + ChatEvents.reply(last.id, last.raw + text, streaming = true))
        } else {
            m.copy(parts = m.parts + ChatEvents.reply("reply:" + UUID.randomUUID().toString().take(12), text, streaming = true))
        }
    }

    /** The model's message closes the streamed reply and starts its tool calls; the tool results end them. */
    private fun message(state: RenState, message: JSONObject): RenState {
        val content = message.optJSONArray("content") ?: return state
        val blocks = (0 until content.length()).mapNotNull(content::optJSONObject)
        if (message.optString("role") == "user") return blocks.mapNotNull { it.optJSONObject("toolResult") }.fold(state, ::result)
        val text = blocks.filter { it.has("text") }.joinToString("") { it.optString("text") }
        val closed = RenStore.turn(state) { m ->
            val last = m.parts.lastOrNull()
            when {
                last is Reply && last.streaming -> m.copy(parts = m.parts.dropLast(1) + ChatEvents.reply(last.id, text.ifEmpty { last.raw }, streaming = false))
                text.isNotEmpty() -> m.copy(parts = m.parts + ChatEvents.reply("reply:" + UUID.randomUUID().toString().take(12), text, streaming = false))
                else -> m
            }
        }
        return blocks.mapNotNull { it.optJSONObject("toolUse") }.fold(closed, ::used)
    }

    private fun used(state: RenState, use: JSONObject): RenState {
        val id = use.optString("toolUseId").ifEmpty { return state }
        val name = use.optString("name").ifEmpty { return state }
        if (name == JOURNAL) return state
        val activity = if (name in SearchTools.NAMES) Activity.Searching else Activity.Working
        return RenStore.turn(state.copy(activity = activity)) { m ->
            if (m.parts.any { it is ToolStep && it.id == id }) m
            else m.copy(parts = m.parts + ToolStep(id, name, if (name in PHONE) "client" else "strands", ToolState.Running, input = use.opt("input")?.toString()))
        }
    }

    private fun result(state: RenState, result: JSONObject): RenState {
        val id = result.optString("toolUseId").ifEmpty { return state }
        val content = result.optJSONArray("content") ?: JSONArray()
        val output = (0 until content.length()).mapNotNull(content::optJSONObject).joinToString("\n") { block ->
            if (block.has("text")) block.optString("text") else block.opt("json")?.toString() ?: block.keys().asSequence().joinToString { "[$it]" }
        }
        return finished(state, id, result.optString("status") == "error", output)
    }

    /** A tool step's end. */
    private fun finished(state: RenState, id: String, failed: Boolean, output: String): RenState = RenStore.turn(state) { m ->
        val at = m.parts.indexOfFirst { it is ToolStep && it.id == id }
        if (at < 0) m else {
            val step = m.parts[at] as ToolStep
            m.copy(parts = m.parts.replaced(at, step.copy(state = if (failed) ToolState.Failed else ToolState.Done, output = output)))
        }
    }

    /** The turn is over; what `handoff_to_user` says to the user is Oubli's reply. */
    private fun ended(state: RenState, interrupts: JSONArray?): RenState {
        val asks = (0 until (interrupts?.length() ?: 0)).mapNotNull { interrupts?.optString(it)?.takeIf(String::isNotBlank) }
        val done = state.copy(activity = Activity.Done)
        if (asks.isEmpty()) return done
        return RenStore.turn(done) { m ->
            m.copy(parts = m.parts + asks.map { ChatEvents.reply("handoff:" + UUID.randomUUID().toString().take(12), it, streaming = false) })
        }
    }

    private fun List<ChatPart>.replaced(at: Int, part: ChatPart): List<ChatPart> = toMutableList().also { it[at] = part }
}
