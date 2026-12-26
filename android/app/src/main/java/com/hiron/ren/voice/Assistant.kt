package com.hiron.ren.voice

import kotlinx.coroutines.flow.StateFlow

public enum class AgentMode { Voice, Text }

/**
 * The conversation the app holds with Oubli's agents, whichever provider runs them: [start] a voice or text
 * session, [sendText], [switchMode], [stop]. The screens use only these members.
 */
public interface Assistant {
    /** The mode of the session that is starting or running; null when there is none. */
    public val mode: AgentMode?

    public fun start(mode: AgentMode, firstMessage: String? = null)

    /** Sends [text] to the text agent, starting a text session when none is running; returns the message's id. */
    public fun sendText(text: String): String

    public fun switchMode(mode: AgentMode)

    public fun stop()

    public fun hasMicrophone(): Boolean

    /** The voice session as the voice screen follows it. */
    public val presence: VoicePresence

    /** Whether the user muted the microphone in this voice session. */
    public val muted: StateFlow<Boolean>

    /** Mutes or unmutes the microphone for the rest of this voice session. */
    public fun mute(on: Boolean)

    /** Cuts the agent off while it speaks, where the provider allows it. */
    public fun cutIn()
}

/**
 * Who runs Oubli's agents; the screens, tools and approvals are the same either way. Every provider but ElevenLabs is a
 * text model under the Strands agents on the workspace VM ([StrandsAgent]), named there by [strands].
 */
public enum class Provider(public val label: String, public val strands: String?) {
    ElevenLabs("ElevenLabs", null),
    Gemini("Gemini", "gemini"),
    Nim("NVIDIA NIM", "nim"),
    Mistral("Mistral", "mistral"),
    DeepSeek("DeepSeek", "deepseek"),
    Telnyx("Telnyx", "telnyx"),
    Xai("xAI", "xai"),
}
