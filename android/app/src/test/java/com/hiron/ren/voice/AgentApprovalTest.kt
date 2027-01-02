package com.hiron.ren.voice

import com.hiron.ren.core.Activity
import com.hiron.ren.core.ApprovalAnswer
import com.hiron.ren.core.RenStore
import com.hiron.ren.core.PermAction
import com.hiron.ren.core.ren
import io.elevenlabs.ClientToolRegistry
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.coroutines.yield
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** `request_approval`: the agent waits on the approval sheet and gets `{"approved", "remember_decision"}` back. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class AgentApprovalTest {
    private val runtime get() = RuntimeEnvironment.getApplication().ren
    private val tool get() = AgentTools.approval(runtime::approve)
    private val details = "Text Dana at +1 801-555-0100: “hi”"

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
}
