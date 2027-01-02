package com.hiron.ren.voice

import android.os.Looper
import com.hiron.ren.core.Activity
import com.hiron.ren.core.ApprovalAnswer
import com.hiron.ren.core.ApprovalRequest
import com.hiron.ren.core.RenState
import com.hiron.ren.core.RenStore
import com.hiron.ren.core.PermAction
import com.hiron.ren.core.ren
import io.elevenlabs.ClientToolRegistry
import io.elevenlabs.ConversationClient
import io.ktor.server.application.install
import io.ktor.server.cio.CIO
import io.ktor.server.cio.CIOApplicationEngine
import io.ktor.server.engine.EmbeddedServer
import io.ktor.server.engine.embeddedServer
import io.ktor.server.routing.routing
import io.ktor.server.websocket.WebSockets
import io.ktor.server.websocket.webSocket
import io.ktor.websocket.Frame
import io.ktor.websocket.readText
import io.ktor.websocket.send
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.coroutines.yield
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.time.Duration
import java.util.concurrent.ConcurrentLinkedQueue

/**
 * `request_approval`: the agent waits on the approval sheet and gets `{"approved", "remember_decision"}` back. The
 * conversations run on ElevenLabs' own SDK, over a real WebSocket to a server that stands where ElevenLabs stands.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class AgentApprovalTest {
    private val runtime get() = RuntimeEnvironment.getApplication().ren
    private val tool get() = AgentTools.approval(runtime::approve)
    private val details = "Text Dana at +1 801-555-0100: “hi”"
    private val main = shadowOf(Looper.getMainLooper())

    private var elevenLabs: EmbeddedServer<CIOApplicationEngine, CIOApplicationEngine.Configuration>? = null

    /** What the phone sent in the conversation. */
    private val sent = ConcurrentLinkedQueue<JSONObject>()

    /** A conversation in which ElevenLabs' agent calls [tool] as soon as it is open; the SDK hands its session over after [delay]. */
    private fun conversation(
        tool: String, parameters: JSONObject = JSONObject(), delay: Duration = Duration.ZERO, approve: suspend (ApprovalRequest) -> ApprovalAnswer = runtime::approve,
    ): RenAgent {
        val call = JSONObject().put("tool_name", tool).put("tool_call_id", "call-1").put("parameters", parameters).put("expects_response", true)
        val server = embeddedServer(CIO, host = "127.0.0.1", port = 0) {
            install(WebSockets)
            routing {
                webSocket("/") {
                    send("""{"type":"conversation_initiation_metadata","conversation_initiation_metadata_event":{"conversation_id":"conv-1"}}""")
                    send(JSONObject().put("type", "client_tool_call").put("client_tool_call", call).toString())
                    for (frame in incoming) if (frame is Frame.Text) sent += JSONObject(frame.readText())
                }
            }
        }.start(wait = false)
        elevenLabs = server
        val port = runBlocking { server.engine.resolvedConnectors().first().port }
        val own = ElevenLabsSession(signedUrl = "ws://127.0.0.1:$port/")
        val state = MutableStateFlow(RenState())
        return RenAgent(
            RuntimeEnvironment.getApplication(), runtime.settings, { _, _ -> "{}" }, approve, state::update, CoroutineScope(SupervisorJob()), null, emptyMap(), { own },
            { config, context -> ConversationClient.startSession(config, context).also { delay(delay.toMillis()) } },
        ).apply { start(AgentMode.Text) }
    }

    private fun approvalIsAsked() = until { runtime.state.value.approvals.isNotEmpty() }

    private fun results(): List<JSONObject> = sent.filter { it.getString("type") == "client_tool_result" }

    private fun until(check: () -> Boolean) {
        val end = System.nanoTime() + Duration.ofSeconds(10).toNanos()
        while (true) {
            main.idle()
            if (check()) return
            check(System.nanoTime() < end) { "timed out" }
            Thread.sleep(10)
        }
    }

    @After
    fun hangUp() {
        elevenLabs?.stop(0, 1000)
    }

    private suspend fun answered(answer: ApprovalAnswer): JSONObject = coroutineScope {
        val waiting = async { tool.execute(mapOf("action_type" to "send_messages", "details" to details)) }
        withTimeout(5_000) { while (runtime.state.value.approvals.isEmpty()) yield() }
        val request = runtime.state.value.approvals.single()
        assertEquals(PermAction.SendMessages, request.action)
        assertEquals(details, request.details)
        runtime.answer(request.id, answer)
        val result = requireNotNull(waiting.await())
        assertTrue(result.success)
        JSONObject(result.result)
    }

    @Test
    fun approveDenyAndAlwaysAllowReachTheAgent() = runBlocking {
        val approved = answered(ApprovalAnswer(true))
        assertTrue(approved.getBoolean("approved"))
        assertFalse(approved.getBoolean("remember_decision"))
        assertEquals("Approved: $details", runtime.state.value.log.last().text)

        assertFalse(answered(ApprovalAnswer(false)).getBoolean("approved"))
        assertEquals("Declined: $details", runtime.state.value.log.last().text)
        assertFalse(runtime.settings.granted(PermAction.SendMessages))

        assertTrue(answered(ApprovalAnswer(true, remember = true)).getBoolean("remember_decision"))
        assertTrue(runtime.settings.granted(PermAction.SendMessages))
        assertEquals("granted", runtime.settings.permissionVariables()["perm_send_messages"])
        assertTrue(runtime.state.value.approvals.isEmpty())
    }

    /** An agent on another device asks too: the chat here says only what its own agent does. */
    @Test
    fun aRequestLeavesTheChatsStateAlone() = runBlocking {
        val _ = answered(ApprovalAnswer(true))
        assertEquals(Activity.Idle, runtime.state.value.activity)
    }

    @Test
    fun anUnknownActionTypeIsRefusedWithoutAsking() = runBlocking {
        val registry = ClientToolRegistry().apply { registerTool(AgentTools.REQUEST_APPROVAL, tool) }
        val result = requireNotNull(registry.executeTool(AgentTools.REQUEST_APPROVAL, mapOf("action_type" to "launch_rockets", "details" to "x")))
        assertFalse(result.success)
        assertTrue(result.error.orEmpty().startsWith("Tool execution failed: Unknown action_type \"launch_rockets\""))
        assertTrue(runtime.state.value.approvals.isEmpty())
    }

    @Test
    fun aRequestTheAgentStopsWaitingForLeavesTheSheet() = runBlocking {
        assertNull(withTimeoutOrNull(50) { tool.execute(mapOf("action_type" to "purchases", "details" to "Buy it")) })
        assertTrue(runtime.state.value.approvals.isEmpty())
        assertEquals(RenStore.EXPIRED, runtime.state.value.log.last().text)
    }

    @Test
    fun theAgentWaitsHoweverLongTheUserTakes() {
        val _ = conversation(AgentTools.REQUEST_APPROVAL, JSONObject().put("action_type", "send_messages").put("details", details))
        approvalIsAsked()
        main.idleFor(Duration.ofHours(1))
        assertTrue(results().isEmpty())
        runtime.answer(runtime.state.value.approvals.single().id, ApprovalAnswer(true))
        until { results().isNotEmpty() }
        val result = results().single()
        assertEquals("call-1", result.getString("tool_call_id"))
        assertFalse(result.getBoolean("is_error"))
        assertTrue(JSONObject(result.getString("result")).getBoolean("approved"))
    }

    @Test
    fun anAnswerGivenBeforeTheSessionIsThereReachesTheAgent() {
        var approved = false
        val _ = conversation(AgentTools.REQUEST_APPROVAL, JSONObject().put("action_type", "send_messages").put("details", details), Duration.ofSeconds(1)) {
            approved = true
            ApprovalAnswer(true, remember = true)
        }
        until { approved }
        assertTrue(results().isEmpty())
        main.idleFor(Duration.ofSeconds(1))
        until { results().isNotEmpty() }
        assertTrue(JSONObject(results().single().getString("result")).getBoolean("approved"))
    }

    @Test
    fun aRequestLeavesTheSheetWhenItsConversationEnds() {
        val agent = conversation(AgentTools.REQUEST_APPROVAL, JSONObject().put("action_type", "purchases").put("details", "Buy it"))
        approvalIsAsked()
        agent.stop()
        until { runtime.state.value.approvals.isEmpty() }
        assertEquals(RenStore.EXPIRED, runtime.state.value.log.last().text)
    }

    @Test
    fun aToolThePhoneDoesNotHaveIsRefusedAtOnce() {
        val _ = conversation("launch_rockets")
        until { results().isNotEmpty() }
        assertTrue(results().single().getBoolean("is_error"))
        assertEquals("Tool 'launch_rockets' not found", results().single().getString("result"))
    }
}
