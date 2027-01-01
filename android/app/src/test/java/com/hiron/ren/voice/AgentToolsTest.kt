package com.hiron.ren.voice

import android.app.ApplicationExitInfo
import com.hiron.ren.core.ren
import com.hiron.ren.device.ScreenOperator
import io.elevenlabs.ClientToolRegistry
import io.elevenlabs.ClientToolResult
import io.elevenlabs.models.ConversationEvent
import io.elevenlabs.network.ConversationEventParser
import kotlinx.coroutines.runBlocking
import org.json.JSONArray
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

/** The phone tools as ElevenLabs client tools: they run straight away and hand their results to the agent. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class AgentToolsTest {
    @Test
    fun registersEveryPhoneTool() {
        assertEquals(RuntimeEnvironment.getApplication().ren.tools.names, AgentTools.NAMES.toSet())
        assertEquals(AgentTools.NAMES.toSet(), AgentTools.build { _, _ -> "{}" }.keys)
    }

    @Test
    fun everyToolRunsWithoutAGateAndMapsResultsAndParameters() = runBlocking {
        val ran = mutableListOf<Pair<String, JSONObject>>()
        val built = AgentTools.build { name, input -> ran += name to input; """{"count":2}""" }
        val ok = built.getValue("sms_list").execute(parameters("""{"contact":"Ada","limit":5}"""))
        assertEquals(ClientToolResult.success("""{"count":2}"""), ok)
        assertEquals("Ada", ran.single().second.getString("contact"))
        assertEquals(5, ran.single().second.getInt("limit"))

        built.getValue("sms_send").execute(mapOf("to" to "+18015550100", "body" to "On my way"))
        built.getValue("screen_act").execute(mapOf("action" to "tap", "node" to 1, "label" to "Place order"))
        assertEquals(listOf("sms_list", "sms_send", "screen_act"), ran.map { it.first })

        // A tool that fails throws, and the SDK answers the agent.
        val broken = AgentTools.build { _, _ -> throw IllegalStateException("no SIM") }
        val registry = ClientToolRegistry().apply { registerTool("phone_call", broken.getValue("phone_call")) }
        assertEquals(ClientToolResult.failure("Tool execution failed: no SIM"), registry.executeTool("phone_call", emptyMap()))

        val nested = AgentTools.json(parameters("""{"a":[1.5,"x"],"b":{"c":true}}"""))
        assertEquals(JSONArray().put(1.5).put("x").toString(), nested.getJSONArray("a").toString())
        assertTrue(nested.getJSONObject("b").getBoolean("c"))
    }

    /** What the SDK hands a client tool when the agent calls it with [json]. */
    private fun parameters(json: String): Map<String, Any> {
        val event = ConversationEventParser.parseIncomingEvent("""{"type":"client_tool_call","client_tool_call":{"parameters":$json}}""")
        return (event as ConversationEvent.ClientToolCall).parameters
    }

    @Test
    fun theTappedLabelMustBeTheWholeLabelThatWasRead() {
        assertTrue(ScreenOperator.sameLabel("Place order · $23.10", " place order · $23.10 "))
        assertFalse(ScreenOperator.sameLabel("Place order · $23.10", "Place"))
        assertFalse(ScreenOperator.sameLabel("Send", "S"))
        assertFalse(ScreenOperator.sameLabel("Pay $23.10", "$23.10"))
        assertFalse(ScreenOperator.sameLabel("Send", null))
    }

    @Test
    fun theOperatorSaysWhyItWentOffOnlyWhenAndroidsExitRecordSays() {
        assertTrue(ScreenOperator.offCause(ApplicationExitInfo.REASON_USER_REQUESTED).orEmpty().contains("Oubli was stopped"))
        assertTrue(ScreenOperator.offCause(ApplicationExitInfo.REASON_CRASH).orEmpty().contains("Oubli crashed"))
        assertTrue(ScreenOperator.offCause(ApplicationExitInfo.REASON_ANR).orEmpty().contains("Oubli crashed"))
        assertNull(ScreenOperator.offCause(ApplicationExitInfo.REASON_LOW_MEMORY))
        assertNull(ScreenOperator.offCause(ApplicationExitInfo.REASON_OTHER))
    }

    @Test
    fun anUnlabeledElementIsNamedByItsNumberAlone() {
        assertTrue(ScreenOperator.sameLabel("", null))
        assertTrue(ScreenOperator.sameLabel("", ""))
        assertFalse(ScreenOperator.sameLabel("", "Send"))
    }

    @Test
    fun audioTagsAreSpokenButNotShown() {
        assertEquals("What's up,", AgentTools.withoutAudioTags("[warmly] [surprised]What's up,"))
        assertEquals("Hey, you there?", AgentTools.withoutAudioTags("[surprised]Hey, you there?"))
        assertEquals("Hello world", AgentTools.withoutAudioTags("Hello [clears throat] world"))
        assertEquals("Hello [docs](https://example.com)", AgentTools.withoutAudioTags("[happy] Hello [docs](https://example.com)"))
        assertEquals("", AgentTools.withoutAudioTags("[laughs]"))
    }
}
