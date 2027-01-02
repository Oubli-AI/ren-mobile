package com.hiron.ren.ui

import com.hiron.ren.core.Activity
import com.hiron.ren.core.ApprovalRequest
import com.hiron.ren.core.ChatMessage
import com.hiron.ren.core.PermAction
import com.hiron.ren.core.RenState
import com.hiron.ren.voice.Presence
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** The voice screen's states, as the design's table names them, from the app's own state. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class VoiceShownTest {
    private val talk = listOf(ChatMessage("u1", true, "Text Sam I'm on my way"), ChatMessage("s1", false, "note", system = true), ChatMessage("a1", false, "Sending it now."))
    private val live = Presence(connecting = false)

    private fun shown(state: RenState, presence: Presence? = null, muted: Boolean = false, mic: Boolean = true) =
        VoiceShown.of(state, presence, muted, mic).let { Triple(it.look, it.word, it.mic) }

    @Test
    fun idleSaysOnlyWhatIsTrue() {
        assertEquals(Triple("idle", "Tap to talk", "ready"), shown(RenState()))
        assertEquals(Triple("idle", "Microphone off", "off"), shown(RenState(), mic = false))
        val failed = VoiceShown.of(RenState(activity = Activity.Failed, lastError = "ElevenLabs ended the session"), null, false, true)
        assertEquals(listOf("No connection", "ElevenLabs ended the session", VoiceShown.TRY_AGAIN), listOf(failed.word, failed.aside, failed.offer))
    }

    @Test
    fun aTypedMessagesProviderThatRefusesIsSeenToRefuseWhileOubliStartsOver() {
        val why = "The agent couldn't answer: Payment required"
        val refused = VoiceShown.of(RenState(talk.take(1), Activity.Thinking, forceStopReason = why), null, false, true)
        assertEquals(listOf("thinking", "Thinking", why, null), listOf(refused.look, refused.word, refused.aside, refused.offer))
        val typedOnly = VoiceShown.of(RenState(talk.take(1), Activity.Thinking, forceStopReason = why), null, false, false)
        assertEquals(listOf("Microphone off", why, VoiceShown.TURN_ON_MIC), listOf(typedOnly.word, typedOnly.aside, typedOnly.offer))
        assertNull(VoiceShown.of(RenState(talk.take(1), Activity.Thinking), null, false, true).aside)
    }

    @Test
    fun followsTheConversation() {
        val on = RenState(voice = true, activity = Activity.Listening)
        assertEquals(Triple("thinking", "Connecting", "ready"), shown(on, Presence()))
        assertEquals(Triple("listening", "Listening", "on"), shown(on, live))
        assertEquals(Triple("speaking", "Speaking", "stop"), shown(on, live.copy(speaking = true)))
        assertEquals(Triple("thinking", "Thinking", "stop"), shown(on.copy(activity = Activity.Searching), live))
        assertEquals(Triple("thinking", "Thinking", "stop"), shown(on, live.copy(tools = setOf("call_1"))))
        assertEquals(Triple("asleep", "Muted", "off"), shown(on, live, muted = true))
    }

    @Test
    fun anApprovalIsTheCard() {
        val asking = RenState(voice = true, approvals = listOf(ApprovalRequest("r1", PermAction.SendMessages, "Text Sam: I'm on my way")))
        val screen = VoiceShown.of(asking, live, false, true)
        assertEquals(Triple("listening", "Tap to approve", "quiet"), Triple(screen.look, screen.word, screen.mic))
        val card = JSONObject(screen.payload()).getJSONObject("card")
        assertEquals(listOf("r1", "Send messages", "Text Sam: I'm on my way", true), listOf(card.getString("id"), card.getString("action"), card.getString("details"), card.getBoolean("always")))
    }

    @Test
    fun theTranscriptLeavesOutTheAppsOwnLines() {
        val page = JSONObject(VoiceShown.of(RenState(messages = talk), null, false, true, more = listOf("screen" to "Set up")).payload())
        assertEquals(2, page.getJSONArray("lines").length())
        assertEquals("oubli", page.getJSONObject("said").getString("who"))
        assertEquals("Sending it now.", page.getJSONObject("said").getString("text"))
        assertEquals(true, page.getJSONObject("end").getBoolean("disabled"))
        assertEquals("screen", page.getJSONArray("more").getJSONObject(0).getString("id"))
    }
}
