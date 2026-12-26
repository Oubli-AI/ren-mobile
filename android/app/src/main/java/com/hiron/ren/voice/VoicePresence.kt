package com.hiron.ren.voice

import io.elevenlabs.models.AudioFrame
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.abs

/** Where a voice session is, for the voice screen: still connecting, the agent speaking, its tools running. */
/** [globe]: the last view the agent showed on God's Eye View, as its tool call and result (JSON), for the screen's globe drawer. */
public data class Presence(val connecting: Boolean = true, val speaking: Boolean = false, val tools: Set<String> = emptySet(), val globe: String? = null)

/**
 * One voice session as the voice screen follows it, from what the SDK reports: connecting until it is open, the
 * agent speaking, its tools running (the ElevenLabs SDK's `onAgentToolRequest`, documented for "a thinking indicator
 * while a tool runs"), and [level], how loud whoever is talking is. Thread-safe: the SDKs call in from their own threads.
 */
public class VoicePresence {
    private val lock = Any()
    private val _shown = MutableStateFlow<Presence?>(null)
    private val _level = MutableStateFlow(0f)

    /** Where the session is, or null with no voice session. */
    public val shown: StateFlow<Presence?> = _shown.asStateFlow()

    /** How loud the voice that is talking is, 0 to 1: the peak of its latest audio, the agent's while it speaks, else the user's. */
    public val level: StateFlow<Float> = _level.asStateFlow()

    public fun start(): Unit = synchronized(lock) {
        _level.value = 0f
        _shown.value = Presence()
    }

    public fun stop(): Unit = synchronized(lock) {
        _level.value = 0f
        _shown.value = null
    }

    public fun connected(): Unit = change { it.copy(connecting = false) }

    public fun speaking(speaking: Boolean): Unit = change { it.copy(connecting = false, speaking = speaking) }

    public fun toolStarted(id: String): Unit = change { it.copy(tools = it.tools + id) }

    public fun toolEnded(id: String): Unit = change { it.copy(tools = it.tools - id) }

    public fun globe(call: String): Unit = change { it.copy(globe = call) }

    /** One frame of the ElevenLabs agent's audio (the SDK's `onAudioFrame`, on LiveKit's audio thread). */
    public fun audio(frame: AudioFrame) {
        if (frame.bitsPerSample == 16) _level.value = peak(frame.audioData, frame.numberOfFrames * frame.channelCount)
    }

    /** Gemini Live's audio as it plays: 16-bit mono PCM ([GeminiAudio]). */
    public fun audio(pcm: ByteArray) {
        _level.value = peak(ByteBuffer.wrap(pcm), pcm.size / 2)
    }

    /** The microphone's audio as it goes to Gemini Live: 16-bit mono PCM; it counts while the agent is quiet. */
    public fun heard(pcm: ByteArray) {
        if (_shown.value?.speaking == false) _level.value = peak(ByteBuffer.wrap(pcm), pcm.size / 2)
    }

    private fun change(f: (Presence) -> Presence) {
        synchronized(lock) {
            val now = _shown.value ?: return
            val next = f(now)
            if (!next.speaking && now.speaking) _level.value = 0f
            _shown.value = next
        }
    }

    private companion object {
        /** The loudest of [samples] 16-bit samples, 0 to 1. */
        fun peak(pcm: ByteBuffer, samples: Int): Float {
            val shorts = pcm.duplicate().order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
            var loudest = 0
            for (i in 0 until minOf(samples, shorts.remaining())) loudest = maxOf(loudest, abs(shorts.get(i).toInt()))
            return loudest / 32768f
        }
    }
}
