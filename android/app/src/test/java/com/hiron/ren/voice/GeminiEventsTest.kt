package com.hiron.ren.voice

import com.hiron.ren.core.Activity
import com.hiron.ren.core.ChainOfThought
import com.hiron.ren.core.RenState
import com.hiron.ren.core.Reply
import com.hiron.ren.core.ToolState
import com.hiron.ren.core.ServerToolCall
import com.hiron.ren.core.ToolStep
import com.hiron.ren.core.WebCitation
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The chat built from the events `deploy/vm/gemini/app.py` sends, in the shapes Strands 1.64.0 gives them. */
class GeminiEventsTest {
    private fun replay(vararg events: String): RenState = events.map(::JSONObject).fold(RenState(), GeminiEvents::apply)

    @Test
    fun aTextTurnStreamsCallsAPhoneToolAndReplies() {
        val state = replay(
            """{"data": "Checking "}""",
            """{"data": "your battery."}""",
            """{"message": {"role": "assistant", "content": [{"text": "Checking your battery."}, {"toolUse": {"toolUseId": "t1", "name": "device_status", "input": {}}}]}}""",
            """{"message": {"role": "user", "content": [{"toolResult": {"toolUseId": "t1", "status": "success", "content": [{"text": "{}"}]}}]}}""",
            """{"data": "It's at 80%."}""",
            """{"message": {"role": "assistant", "content": [{"text": "It's at 80%."}]}}""",
            """{"stop_reason": "end_turn", "interrupts": []}""",
        )
        val turn = state.messages.single()
        val (first, step, last) = turn.parts
        assertEquals("Checking your battery.", (first as Reply).text)
        assertFalse(first.streaming)
        step as ToolStep
        assertEquals("device_status", step.name)
        assertEquals("client", step.type)
        assertEquals(ToolState.Done, step.state)
        assertEquals("{}", step.input)
        assertEquals("{}", step.output)
        assertEquals("It's at 80%.", (last as Reply).text)
        assertEquals("Checking your battery.\n\nIt's at 80%.", turn.text)
        assertEquals(Activity.Done, state.activity)
    }

    @Test
    fun theJournalNeverShowsInTheChat() {
        val state = replay(
            """{"message": {"role": "assistant", "content": [{"toolUse": {"toolUseId": "j1", "name": "journal", "input": {"entry": "Likes dolphins."}}}]}}""",
            """{"message": {"role": "user", "content": [{"toolResult": {"toolUseId": "j1", "status": "success", "content": [{"text": "Noted."}]}}]}}""",
            """{"data": "Got it."}""",
            """{"message": {"role": "assistant", "content": [{"text": "Got it."}]}}""",
            """{"type": "bidi_tool_use_blocks", "tool_uses": [{"toolUseId": "j2", "name": "journal", "input": {}}]}""",
            """{"stop_reason": "end_turn", "interrupts": []}""",
        )
        assertEquals("Got it.", (state.messages.single().parts.single() as Reply).text)
        assertEquals(Activity.Done, state.activity)
    }

    @Test
    fun reasoningStreamsIntoTheTurnsChainOfThoughtAndEndsWhenTheModelActs() {
        val events = listOf(
            """{"reasoning": "**Checking** the battery. "}""" to 1_000L,
            """{"reasoning": "I'll call device_status."}""" to 1_500L,
            """{"message": {"role": "assistant", "content": [{"reasoningContent": {"reasoningText": {"text": "**Checking** the battery. I'll call device_status."}}}, {"toolUse": {"toolUseId": "t1", "name": "device_status", "input": {}}}]}}""" to 3_000L,
            """{"message": {"role": "user", "content": [{"toolResult": {"toolUseId": "t1", "status": "success", "content": [{"text": "{}"}]}}]}}""" to 3_200L,
            """{"reasoning": "It says 80%."}""" to 3_400L,
            """{"data": "It's at 80%."}""" to 4_400L,
            """{"stop_reason": "end_turn", "interrupts": []}""" to 4_500L,
        )
        var state = RenState()
        val seen = mutableListOf<Boolean>()
        for ((event, at) in events) {
            state = GeminiEvents.apply(state, JSONObject(event), at)
            seen += state.messages.single().reasoning?.streaming == true
        }
        assertEquals(listOf(true, true, false, false, true, false, false), seen)
        val reasoning = state.messages.single().reasoning!!
        assertEquals("**Checking** the battery. I'll call device_status.\n\nIt says 80%.", reasoning.text)
        assertEquals(3, reasoning.seconds)
        assertEquals("It's at 80%.", state.messages.single().text)
    }

    @Test
    fun aTurnTheProviderFailsShowsItsReason() {
        val state = replay("""{"error": "ModelThrottledException: You exceeded your current quota"}""")
        assertEquals(Activity.Failed, state.activity)
        assertEquals(GeminiEvents.TURN_FAILED + "ModelThrottledException: You exceeded your current quota", state.lastError)
    }

    @Test
    fun aFailedToolAndAHandoffQuestion() {
        val state = replay(
            """{"message": {"role": "assistant", "content": [{"toolUse": {"toolUseId": "t1", "name": "shell", "input": {}}}]}}""",
            """{"message": {"role": "user", "content": [{"toolResult": {"toolUseId": "t1", "status": "error", "content": []}}]}}""",
            """{"stop_reason": "interrupt", "interrupts": ["Which repository?"]}""",
        )
        val (step, ask) = state.messages.single().parts
        step as ToolStep
        assertEquals("strands", step.type)
        assertEquals(ToolState.Failed, step.state)
        assertEquals("Which repository?", (ask as Reply).text)
    }

    @Test
    fun aVoiceTurnFromTheBidiTranscripts() {
        val state = replay(
            """{"type": "bidi_transcript_block", "transcript": "What's on today?", "role": "user", "content_id": "u1"}""",
            """{"type": "bidi_tool_use_blocks", "tool_uses": [{"toolUseId": "t1", "name": "calendar_list", "input": {}}]}""",
            """{"message": {"role": "user", "content": [{"toolResult": {"toolUseId": "t1", "status": "success", "content": []}}]}}""",
            """{"type": "bidi_transcript_delta", "delta": "Just ", "role": "assistant", "content_id": "a1"}""",
            """{"type": "bidi_transcript_delta", "delta": "lunch at noon.", "role": "assistant", "content_id": "a1"}""",
            """{"type": "bidi_transcript_block", "transcript": "Just lunch at noon.", "role": "assistant", "content_id": "a1"}""",
        )
        val (user, turn) = state.messages
        assertTrue(user.fromUser)
        assertEquals("What's on today?", user.text)
        val (step, reply) = turn.parts
        assertEquals(ToolState.Done, (step as ToolStep).state)
        assertEquals("Just lunch at noon.", (reply as Reply).text)
        assertFalse(reply.streaming)
    }

    @Test
    fun aCliAgentsOwnToolShowsWithItsWholeInputAndOutput() {
        val state = replay(
            """{"native_tool": {"id": "toolu_1", "name": "Bash", "input": "{\"command\": \"ls\"}", "status": "running"}}""",
            """{"native_tool": {"id": "toolu_1", "name": "Bash", "output": "a.txt\nb.txt", "status": "success"}}""",
            """{"native_tool": {"id": "toolu_2", "name": "Read", "input": "{\"file_path\": \"/x\"}", "status": "running"}}""",
            """{"native_tool": {"id": "toolu_2", "name": "Read", "output": "No such file", "status": "error"}}""",
            """{"data": "Two files."}""",
            """{"stop_reason": "end_turn", "interrupts": []}""",
        )
        val (bash, read, reply) = state.messages.single().parts
        bash as ToolStep
        assertEquals(ToolStep("toolu_1", "Bash", "native", ToolState.Done, input = "{\"command\": \"ls\"}", output = "a.txt\nb.txt"), bash)
        assertEquals(ToolState.Failed, (read as ToolStep).state)
        assertEquals("No such file", read.output)
        assertEquals("Two files.", (reply as Reply).text)
    }

    @Test
    fun aToolsInputThatComesAfterItStartsShowsWhenItEnds() {
        val state = replay(
            """{"native_tool": {"id": "t1", "name": "run_command", "input": "", "status": "running"}}""",
            """{"native_tool": {"id": "t1", "name": "run_command", "input": "{\"CommandLine\": \"echo hi\"}", "output": "hi", "status": "success"}}""",
            """{"stop_reason": "end_turn", "interrupts": []}""",
        )
        assertEquals(ToolStep("t1", "run_command", "native", ToolState.Done, input = "{\"CommandLine\": \"echo hi\"}", output = "hi"), state.messages.single().parts.single())
    }

    @Test
    fun panelRuntimeSseEventsStreamReasoningToolsRespawnAndInterrupts() {
        val state = replay(
            """{"version": 1, "sequence": 1, "type": "run_started", "node_path": []}""",
            """{"version": 1, "sequence": 2, "type": "reasoning_delta", "node_path": [], "data": "Checking battery."}""",
            """{"version": 1, "sequence": 3, "type": "text_delta", "node_path": [], "data": "Partial from failed attempt"}""",
            """{"version": 1, "sequence": 4, "type": "retry", "node_path": [], "silent": true}""",
            """{"version": 1, "sequence": 5, "type": "tool_input", "node_path": [], "id": "t1", "name": "device_status", "input": {}}""",
            """{"version": 1, "sequence": 6, "type": "tool_result", "node_path": [], "id": "t1", "name": "device_status", "status": "success", "content": [{"text": "80%"}]}""",
            """{"version": 1, "sequence": 7, "type": "text_delta", "node_path": [], "data": "Battery is 80%."}""",
            """{"version": 1, "sequence": 8, "type": "run_finished", "node_path": [], "status": "completed", "result": {"message": {"role": "assistant", "content": [{"text": "Battery is 80%."}]}}, "interrupts": []}""",
        )
        val turn = state.messages.single()
        assertEquals("Checking battery.", turn.reasoning?.text)
        val (step, reply) = turn.parts
        step as ToolStep
        assertEquals("device_status", step.name)
        assertEquals("client", step.type)
        assertEquals(ToolState.Done, step.state)
        assertEquals("80%", step.output)
        assertEquals("Battery is 80%.", (reply as Reply).text)
        assertFalse(reply.streaming)
        assertEquals(Activity.Done, state.activity)
    }

    @Test
    fun panelRuntimeSnapshotHydratesCompletedTurnAfterDisconnect() {
        val snapshot = JSONObject(
            """{
                "status": "completed",
                "active": false,
                "sequence": 12,
                "messages": [
                    {"role": "user", "content": [{"text": "Check battery"}]},
                    {"role": "assistant", "content": [{"reasoningContent": {"reasoningText": {"text": "Using device_status"}}}, {"toolUse": {"toolUseId": "t1", "name": "device_status", "input": {}}}]},
                    {"role": "user", "content": [{"toolResult": {"toolUseId": "t1", "status": "success", "content": [{"text": "92%"}]}}]},
                    {"role": "assistant", "content": [{"text": "Battery is at 92%."}]}
                ]
            }""",
        )
        val state = GeminiEvents.applySnapshot(RenState(), snapshot)
        val turn = state.messages.single()
        assertEquals("Using device_status", turn.reasoning?.text)
        val (step, reply) = turn.parts
        assertEquals(ToolState.Done, (step as ToolStep).state)
        assertEquals("92%", step.output)
        assertEquals("Battery is at 92%.", (reply as Reply).text)
        assertEquals(Activity.Done, state.activity)
    }
    @Test
    fun xaiCitationsAndServerToolCallsJoinOneChainOfThought() {
        val state = replay(
            """{"version": 1, "sequence": 1, "type": "run_started", "node_path": []}""",
            """{"version": 1, "sequence": 2, "type": "text_delta", "node_path": [], "data": "It rained.\n[xAI Tool: web_search({\"query\":\"rain\"})]\n"}""",
            """{"version": 1, "sequence": 3, "type": "citation", "node_path": [], "citation": {"title": "1", "location": {"web": {"url": "https://a.example/"}}}}""",
            """{"version": 1, "sequence": 4, "type": "citation", "node_path": [], "citation": {"title": "https://a.example/", "location": {"web": {"url": "https://a.example/"}}}}""",
            """{"version": 1, "sequence": 5, "type": "citation", "node_path": [], "citation": {"location": {"web": {"url": "https://b.example/"}}}}""",
            """{"version": 1, "sequence": 6, "type": "metadata", "node_path": [], "metadata": {"usage": {}, "serverToolCalls": [{"id": "s1", "name": "web_search", "arguments": "{\"query\":\"rain\"}"}]}}""",
            """{"version": 1, "sequence": 7, "type": "metadata", "node_path": [], "metadata": {"usage": {}}}""",
            """{"version": 1, "sequence": 8, "type": "run_finished", "node_path": [], "status": "completed", "interrupts": []}""",
        )
        val chain = state.messages.single().parts.filterIsInstance<ChainOfThought>().single()
        assertEquals(listOf(ServerToolCall("s1", "web_search", "{\"query\":\"rain\"}")), chain.serverToolCalls)
        assertEquals(listOf(WebCitation("1", "https://a.example/"), WebCitation(null, "https://b.example/")), chain.citations)
    }
}
