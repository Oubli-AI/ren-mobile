package com.hiron.ren.voice

import com.hiron.ren.core.Activity
import com.hiron.ren.core.RenState
import com.hiron.ren.core.Reply
import com.hiron.ren.ui.AssistPhase
import com.hiron.ren.ui.AssistUi

/**
 * What the assistant overlay knows that [RenState] does not: the microphone, the phone's lock, and which part of
 * the conversation is this overlay's own.
 */
public data class AssistLocal(
    /** How many messages the chat held when this overlay started talking with Oubli's voice agent; null before it has. */
    val since: Int? = null,
    /** The id of the message this overlay sent, once it has sent one. */
    val messageId: String? = null,
    val asked: String = "",
    val needsMic: Boolean = false,
    val locked: Boolean = false,
    val typing: Boolean = false,
)

/** The overlay's pure logic: what the panel shows for the voice conversation, a typed request and Oubli's state. */
public object AssistModel {
    public const val MIC_NOTE: String = "Oubli needs the microphone to hear you here. Allow it once in the app, or type instead."
    public const val LOCKED_NOTE: String = "Unlock your phone to talk to Oubli. It can read and send your messages, so it waits until the phone is yours."

    public fun ui(local: AssistLocal, state: RenState): AssistUi {
        val base = AssistUi(AssistPhase.Ready, typing = local.typing, status = "Ready")
        return when {
            local.locked -> AssistUi(AssistPhase.Locked, status = "Locked", note = LOCKED_NOTE)
            local.needsMic -> base.copy(phase = AssistPhase.NeedsMic, status = "Mic off", note = MIC_NOTE)
            local.messageId != null -> turn(local.messageId, local.asked, state, base)
            local.since != null -> live(local.since, state, base)
            else -> base
        }
    }

    /** The voice conversation since the overlay started it: the user's last words and Oubli's answer to them. */
    private fun live(since: Int, state: RenState, base: AssistUi): AssistUi {
        val said = state.messages.drop(since)
        val at = said.indexOfLast { it.fromUser }
        val heard = if (at < 0) "" else said[at].text
        val reply = said.drop(at + 1).filter { !it.fromUser && !it.system && it.text.isNotBlank() }.joinToString("\n\n") { it.text }
        val waiting = state.approvals.size
        val shown = base.copy(heard = heard, reply = reply, waiting = waiting, live = state.voice)
        val listening = state.activity == Activity.Listening
        return when {
            !state.voice && state.activity == Activity.Failed ->
                shown.copy(phase = AssistPhase.Failed, status = "Didn't finish", note = state.lastError ?: "I couldn't finish that.")
            waiting > 0 -> shown.copy(phase = AssistPhase.Waiting, status = "Needs you")
            !state.voice -> if (reply.isBlank()) shown else shown.copy(phase = AssistPhase.Done, status = "Done")
            reply.isBlank() && (listening || heard.isBlank()) -> shown.copy(phase = AssistPhase.Listening, status = if (listening) "Listening" else "Connecting")
            reply.isBlank() -> shown.copy(phase = AssistPhase.Working, status = working(state))
            listening -> shown.copy(phase = AssistPhase.Done, status = "Listening")
            else -> shown.copy(phase = AssistPhase.Replying, status = "Speaking")
        }
    }

    private fun turn(messageId: String, asked: String, state: RenState, base: AssistUi): AssistUi {
        val at = state.messages.indexOfFirst { it.id == messageId }
        // Oubli's turn once it has said something; it may have thought or used tools first.
        val reply = if (at < 0) null else state.messages.drop(at + 1).firstOrNull { !it.fromUser && !it.system && it.text.isNotBlank() }
        val streaming = reply?.parts?.any { it is Reply && it.streaming } == true
        val waiting = state.approvals.size
        val shown = base.copy(heard = asked, reply = reply?.text.orEmpty(), waiting = waiting)
        return when {
            reply == null && state.activity == Activity.Failed ->
                shown.copy(phase = AssistPhase.Failed, status = "Didn't finish", note = state.lastError ?: "I couldn't finish that.")
            waiting > 0 -> shown.copy(phase = AssistPhase.Waiting, status = "Needs you")
            reply != null && !streaming -> shown.copy(phase = AssistPhase.Done, status = "Done")
            else -> shown.copy(phase = AssistPhase.Working, status = working(state), note = state.forceStopReason)
        }
    }

    private fun working(state: RenState): String = when (state.activity) {
        Activity.Searching -> "Searching"
        Activity.Working -> "Working"
        Activity.Texting -> "Texting"
        Activity.Emailing -> "Emailing"
        else -> "Thinking"
    }
}
