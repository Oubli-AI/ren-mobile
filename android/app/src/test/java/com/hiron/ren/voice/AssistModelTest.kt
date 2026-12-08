package com.hiron.ren.voice

import com.hiron.ren.core.Activity
import com.hiron.ren.core.ChatMessage
import com.hiron.ren.core.RenState
import com.hiron.ren.testing.textApproval
import com.hiron.ren.ui.AssistPhase
import com.hiron.ren.ui.tail
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AssistModelTest {
    private val asked = "What's on my calendar tomorrow?"
    private val mine = AssistLocal(messageId = "m3", asked = asked)

    /** An earlier exchange in the chat, and this overlay's request just sent to the text agent as message m3. */
    private fun sent(): RenState = RenState(
        activity = Activity.Thinking,
        messages = listOf(ChatMessage("m1", true, "Hi"), ChatMessage("m2", false, "Hello! What can I do?"), ChatMessage("m3", true, asked)),
    )

    private fun RenState.replied(text: String) = copy(messages = messages + ChatMessage("m4", false, text), activity = Activity.Done)

    /** The overlay started the voice agent when the chat held [sent]'s three messages. */
    private val talking = AssistLocal(since = 3)

    @Test
    fun theVoiceConversationListensThenShowsWhatWasSaidAndRensAnswer() {
        val connecting = AssistModel.ui(talking, sent().copy(voice = true, activity = Activity.Idle))
        assertEquals(AssistPhase.Listening, connecting.phase)
        assertEquals("CONNECTING", connecting.status)
        assertEquals("", connecting.heard)
        assertTrue(connecting.live)

        val listening = sent().copy(voice = true, activity = Activity.Listening)
        assertEquals("LISTENING", AssistModel.ui(talking, listening).status)

        val heard = listening.copy(messages = listening.messages + ChatMessage("v1", true, "Call mom"), activity = Activity.Thinking)
        val thinking = AssistModel.ui(talking, heard)
        assertEquals(AssistPhase.Working, thinking.phase)
        assertEquals("Call mom", thinking.heard)
        // The earlier exchange is not this conversation's.
        assertEquals("", thinking.reply)

        val speaking = heard.copy(messages = heard.messages + ChatMessage("v2", false, "Calling her now."), activity = Activity.Idle)
        val replying = AssistModel.ui(talking, speaking)
        assertEquals(AssistPhase.Replying, replying.phase)
        assertEquals("SPEAKING", replying.status)
        assertEquals("Calling her now.", replying.reply)

        val after = AssistModel.ui(talking, speaking.copy(activity = Activity.Listening))
        assertEquals(AssistPhase.Done, after.phase)
        assertEquals("LISTENING", after.status)

        val ended = AssistModel.ui(talking, speaking.copy(voice = false, activity = Activity.Idle))
        assertEquals(AssistPhase.Done, ended.phase)
        assertEquals("Calling her now.", ended.reply)
        assertTrue(!ended.live)
    }

    @Test
    fun aVoiceAgentThatCouldNotStartSaysWhy() {
        val failed = AssistModel.ui(talking, sent().copy(voice = false, activity = Activity.Failed, lastError = RenAgent.COULD_NOT_START))
        assertEquals(AssistPhase.Failed, failed.phase)
        assertEquals(RenAgent.COULD_NOT_START, failed.note)
    }

    @Test
    fun workingUntilTheFirstWordsOfTheReplyAndSaysWhatRenIsDoing() {
        val thinking = AssistModel.ui(mine, sent())
        assertEquals(AssistPhase.Working, thinking.phase)
        assertEquals(asked, thinking.heard)
        assertEquals("THINKING", thinking.status)
        // The reply to the earlier turn is not this overlay's.
        assertEquals("", thinking.reply)

        assertEquals("WORKING", AssistModel.ui(mine, sent().copy(activity = Activity.Working)).status)
    }

    @Test
    fun theAgentsReplyFinishesIt() {
        val done = AssistModel.ui(mine, sent().replied("Tomorrow you have a dentist cleaning at 9 AM."))
        assertEquals(AssistPhase.Done, done.phase)
        assertEquals("Tomorrow you have a dentist cleaning at 9 AM.", done.reply)
        assertEquals("DONE", done.status)
    }

    @Test
    fun anApprovalWaitsOnTheUser() {
        val ui = AssistModel.ui(mine, sent().copy(activity = Activity.Waiting, approvals = listOf(textApproval())))
        assertEquals(AssistPhase.Waiting, ui.phase)
        assertEquals(1, ui.waiting)
        assertEquals("NEEDS YOU", ui.status)
    }

    @Test
    fun anAgentThatCouldNotStartSaysWhy() {
        val failed = AssistModel.ui(mine, sent().copy(activity = Activity.Failed, lastError = RenAgent.COULD_NOT_START))
        assertEquals(AssistPhase.Failed, failed.phase)
        assertEquals(RenAgent.COULD_NOT_START, failed.note)
        assertEquals("", failed.reply)
        assertEquals("DIDN'T FINISH", failed.status)
    }

    @Test
    fun aLockedPhoneOnlyOffersToUnlock() {
        val ui = AssistModel.ui(AssistLocal(since = 3, locked = true), sent())
        assertEquals(AssistPhase.Locked, ui.phase)
        assertEquals("", ui.heard)
        assertEquals(AssistModel.LOCKED_NOTE, ui.note)
    }

    @Test
    fun aRequestWithNoMessageYetIsStillWorking() {
        val ui = AssistModel.ui(AssistLocal(messageId = "m5", asked = "hi"), RenState(activity = Activity.Thinking, messages = listOf(ChatMessage("x", false, "old"))))
        assertEquals(AssistPhase.Working, ui.phase)
        assertNull(ui.note)
    }

    @Test
    fun tailStaysInBounds() {
        assertEquals("short", tail("short"))
        val long = (1..60).joinToString(" ") { "word$it" }
        val shown = tail(long)
        assertTrue(shown.startsWith("…"))
        assertTrue(shown.endsWith("word60"))
        assertTrue(shown.length <= 141)
        assertTrue(shown.drop(1).startsWith("word"))
    }
}
