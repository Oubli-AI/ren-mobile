package com.hiron.ren.voice

import com.hiron.ren.core.Activity
import com.hiron.ren.core.ChainOfThought
import com.hiron.ren.core.ChatMessage
import com.hiron.ren.core.RenState
import com.hiron.ren.core.Reply
import com.hiron.ren.core.ToolState
import com.hiron.ren.core.ServerToolCall
import com.hiron.ren.core.ToolStep
import com.hiron.ren.core.WebCitation
import com.hiron.ren.ui.ChatPage
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The chat built from the events Oubli on the server sends, in the shapes Strands 1.64.0 gives them. */
class GeminiEventsTest {
    private fun replay(vararg events: String): RenState = events.map(::JSONObject).fold(RenState(), GeminiEvents::apply)

    @Test
    fun aTextTurnStreamsCallsAPhoneToolAndReplies() {
        val state = replay(
            """{"version": 1, "sequence": 1, "type": "run_started", "node_path": []}""",
            """{"version": 1, "sequence": 2, "type": "text_delta", "node_path": [], "data": "Checking "}""",
            """{"version": 1, "sequence": 3, "type": "text_delta", "node_path": [], "data": "your battery."}""",
            """{"version": 1, "sequence": 4, "type": "tool_input", "node_path": [], "id": "t1", "name": "device_status", "input": {}}""",
            """{"version": 1, "sequence": 5, "type": "tool_result", "node_path": [], "id": "t1", "name": "device_status", "status": "success", "content": [{"text": "{}"}]}""",
            """{"version": 1, "sequence": 6, "type": "text_delta", "node_path": [], "data": "It's at 80%."}""",
            """{"version": 1, "sequence": 7, "type": "run_finished", "node_path": [], "status": "completed", "interrupts": []}""",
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
            """{"version": 1, "sequence": 1, "type": "tool_input", "node_path": [], "id": "j1", "name": "journal", "input": {"entry": "Likes dolphins."}}""",
            """{"version": 1, "sequence": 2, "type": "tool_result", "node_path": [], "id": "j1", "name": "journal", "status": "success", "content": [{"text": "Noted."}]}""",
            """{"version": 1, "sequence": 3, "type": "text_delta", "node_path": [], "data": "Got it."}""",
            """{"type": "bidi_tool_use_blocks", "tool_uses": [{"toolUseId": "j2", "name": "journal", "input": {}}]}""",
            """{"version": 1, "sequence": 4, "type": "run_finished", "node_path": [], "status": "completed", "interrupts": []}""",
        )
        assertEquals("Got it.", (state.messages.single().parts.single() as Reply).text)
        assertEquals(Activity.Done, state.activity)
    }

    @Test
    fun reasoningStreamsIntoTheTurnsChainOfThoughtAndEndsWhenTheModelActs() {
        val events = listOf(
            """{"version": 1, "sequence": 1, "type": "reasoning_delta", "node_path": [], "data": "**Checking** the battery. "}""" to 1_000L,
            """{"version": 1, "sequence": 2, "type": "reasoning_delta", "node_path": [], "data": "I'll call device_status."}""" to 1_500L,
            """{"version": 1, "sequence": 3, "type": "tool_input", "node_path": [], "id": "t1", "name": "device_status", "input": {}}""" to 3_000L,
            """{"version": 1, "sequence": 4, "type": "tool_result", "node_path": [], "id": "t1", "name": "device_status", "status": "success", "content": [{"text": "{}"}]}""" to 3_200L,
            """{"version": 1, "sequence": 5, "type": "reasoning_delta", "node_path": [], "data": "It says 80%."}""" to 3_400L,
            """{"version": 1, "sequence": 6, "type": "text_delta", "node_path": [], "data": "It's at 80%."}""" to 4_400L,
            """{"version": 1, "sequence": 7, "type": "run_finished", "node_path": [], "status": "completed", "interrupts": []}""" to 4_500L,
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
    fun anAnswerThatFailsSaysWhy() {
        // As the server sends them: the exception in the `error` event, then the run's end without it.
        val error = """{"version": 1, "sequence": 1, "type": "error", "node_path": [], "error": {"type": "ValueError", "message": "TELNYX_API_KEY is not set"}, "recovery_required": false}"""
        val finished = """{"version": 1, "sequence": 2, "type": "run_finished", "node_path": [], "stop_reason": "error", "status": "error"}"""
        val state = replay(error, finished)
        assertEquals(Activity.Failed, state.activity)
        assertEquals(GeminiEvents.TURN_FAILED + "TELNYX_API_KEY is not set", state.lastError)

        val snapshot = JSONObject("""{"status": "error", "error": {"type": "ValueError", "message": "TELNYX_API_KEY is not set"}, "result": null}""")
        assertEquals(state.lastError, GeminiEvents.applySnapshot(RenState(), snapshot).lastError)
    }

    @Test
    fun aModelThatStopsShortSaysWhatStoppedIt() {
        val result = """{"message": {"role": "assistant", "content": []}, "stop_reason": "content_filtered"}"""
        val state = replay(
            """{"version": 1, "sequence": 1, "type": "run_started", "node_path": []}""",
            """{"version": 1, "sequence": 2, "type": "run_finished", "node_path": [], "stop_reason": "content_filtered", "status": "error", "result": $result}""",
        )
        assertEquals(Activity.Failed, state.activity)
        assertEquals(GeminiEvents.TURN_FAILED + "content_filtered", state.lastError)

        val snapshot = JSONObject("""{"status": "error", "error": null, "result": $result}""")
        assertEquals(state.lastError, GeminiEvents.applySnapshot(RenState(), snapshot).lastError)
    }

    @Test
    fun aFailedToolAndAHandoffQuestion() {
        val state = replay(
            """{"version": 1, "sequence": 1, "type": "tool_input", "node_path": [], "id": "t1", "name": "shell", "input": {}}""",
            """{"version": 1, "sequence": 2, "type": "tool_result", "node_path": [], "id": "t1", "name": "shell", "status": "error", "content": []}""",
            """{"version": 1, "sequence": 3, "type": "run_finished", "node_path": [], "status": "interrupted", "interrupts": [{"id": "i1", "reason": "Which repository?"}]}""",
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

    private val bill = """API error occurred: Status 402. Body: {"detail":"Payment required: your last payment failed."}"""
    private val started = """{"version": 1, "sequence": 1, "type": "run_started", "node_path": []}"""
    private val startsOver = """{"version": 1, "sequence": 4, "type": "retry", "node_path": [], "attempt": 2, "reason": "error", "cycle": "c1", "model_attempt": 1, "silent": true}"""
    private val asked = RenState(messages = listOf(ChatMessage("m1", true, "Are you there?")), activity = Activity.Thinking)

    private fun RenState.then(vararg events: String): RenState = events.map(::JSONObject).fold(this, GeminiEvents::apply)

    /** What the chat says went wrong; null when it says nothing. */
    private fun RenState.said(): String? = JSONObject(ChatPage.payload(this)).let { if (it.isNull("error")) null else it.getString("error") }

    /** What the server sends when a provider refuses, recorded from its chat code with Mistral's own exception: Strands' event, then the restart. */
    private fun RenState.refused(why: String): RenState = then(
        JSONObject().put("version", 1).put("sequence", 3).put("type", "force_stop").put("node_path", JSONArray()).put("force_stop_reason", why).toString(),
        startsOver,
    )

    @Test
    fun aProviderThatRefusesIsSeenToRefuseWhileOubliStartsOver() {
        val refusing = asked.then(started).refused(bill).refused(bill)
        assertEquals("The agent couldn't answer: $bill", refusing.said())
        assertEquals(asked.messages, refusing.messages)
        assertTrue(ChatPage.working(refusing))

        val answered = refusing.then("""{"version": 1, "sequence": 5, "type": "text_delta", "node_path": [], "data": "Here I am."}""")
        assertNull(answered.said())
        assertEquals("Here I am.", answered.messages.last().text)
    }

    @Test
    fun aMessageThatDidntGoOutIsStillSaidWhileTheAnswerBeforeItGoesOn() {
        val told = asked.then(started).copy(lastError = StrandsAgent.COULD_NOT_REACH)
        assertEquals(StrandsAgent.COULD_NOT_REACH, told.refused(bill).said())
        val goingOn = told.refused(bill).then("""{"version": 1, "sequence": 5, "type": "text_delta", "node_path": [], "data": "Here I am."}""")
        assertEquals(StrandsAgent.COULD_NOT_REACH, goingOn.said())
    }

    @Test
    fun aReplyCutShortByAFailureGoesAndTheChatSaysOubliIsWorking() {
        val answering = asked.then(started, """{"version": 1, "sequence": 2, "type": "text_delta", "node_path": [], "data": "Here I"}""")
        // xAI's errors are gRPC's, with the provider's own sentence inside.
        val credits = answering.refused("<AioRpcError of RPC that terminated with:\n\tstatus = StatusCode.PERMISSION_DENIED\n\tdetails = \"Your team has used all available credits.\"\n>")
        assertEquals("The agent couldn't answer: Your team has used all available credits.", credits.said())
        assertEquals("", credits.messages.last().text)
        assertTrue(ChatPage.working(credits))

        // Strands' own retry, after a rate limit.
        val limited = answering.then(
            """{"version": 1, "sequence": 3, "type": "retry", "node_path": [], "attempt": 2, "reason": {"type": "ModelThrottledException", "message": "Rate limit exceeded: 60 requests per minute."}, "cycle": "c1", "model_attempt": 1, "silent": false}""",
        )
        assertEquals("The agent couldn't answer: Rate limit exceeded: 60 requests per minute.", limited.said())
        assertEquals("", limited.messages.last().text)

        // A restart of the server is no failure of the model, and a hook that recovered a full context is as silent.
        val recovered = """{"version": 1, "sequence": 3, "type": "retry", "node_path": [], "attempt": 2, "reason": {"type": "ContextWindowOverflowException", "message": "prompt is too long"}, "cycle": "c1", "model_attempt": 1, "silent": true}"""
        for (silent in listOf(startsOver, recovered)) {
            val again = answering.then(silent)
            assertNull(again.said())
            assertEquals("", again.messages.last().text)
            assertTrue(ChatPage.working(again))
        }

        // A tool's retry leaves the answer alone.
        val tool = """{"version": 1, "sequence": 3, "type": "retry", "node_path": [], "attempt": 1, "reason": "tool hook retry", "id": "t1"}"""
        assertEquals(answering, answering.then(tool))
    }

    @Test
    fun aRefusalIsOverOnceTheRunIsOver() {
        val refusing = asked.then(started).refused(bill)
        // The answer was saved before the failure, so the fresh agent writes nothing more.
        val done = refusing.then(
            """{"version": 1, "sequence": 5, "type": "run_finished", "node_path": [], "stop_reason": "end_turn", "status": "completed", "result": {"message": {"role": "assistant", "content": [{"text": "Here I am."}]}}}""",
        )
        assertNull(done.said())
        assertEquals("Here I am.", done.messages.last().text)
        // Stopped on the computer.
        assertNull(refusing.then("""{"version": 1, "sequence": 5, "type": "run_finished", "node_path": [], "stop_reason": "cancelled", "status": "cancelled", "result": null}""").said())
        // The phone was away when the answer came.
        val back = GeminiEvents.applySnapshot(refusing, JSONObject("""{"status": "completed", "active": false, "messages": [{"role": "user", "content": [{"text": "Are you there?"}]}, {"role": "assistant", "content": [{"text": "Here I am."}]}]}"""))
        assertNull(back.said())
        assertEquals("Here I am.", back.messages.last().text)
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
