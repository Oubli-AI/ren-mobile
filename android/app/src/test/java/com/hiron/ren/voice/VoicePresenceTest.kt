package com.hiron.ren.voice

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** The voice session as the voice screen follows it, and how loud its voice is. */
class VoicePresenceTest {
    private fun pcm(vararg samples: Short): ByteArray =
        ByteBuffer.allocate(samples.size * 2).order(ByteOrder.LITTLE_ENDIAN).apply { samples.forEach(::putShort) }.array()

    @Test
    fun followsTheVoiceSession() {
        val presence = VoicePresence()
        assertNull(presence.shown.value)
        presence.start()
        assertEquals(Presence(), presence.shown.value)
        presence.connected()
        presence.speaking(true)
        presence.toolStarted("call_1")
        assertEquals(Presence(connecting = false, speaking = true, tools = setOf("call_1")), presence.shown.value)
        presence.toolEnded("call_1")
        presence.stop()
        assertNull(presence.shown.value)
        // Nothing reported after the session ends brings it back.
        presence.speaking(true)
        assertNull(presence.shown.value)
    }

    @Test
    fun theLevelIsTheLatestPeakOfWhoeverTalks() {
        val presence = VoicePresence()
        presence.start()
        presence.connected()
        presence.heard(pcm(100, -16384, 200))
        assertEquals(0.5f, presence.level.value)
        presence.speaking(true)
        presence.audio(pcm(8192))
        assertEquals(0.25f, presence.level.value)
        // The microphone doesn't count while the agent speaks, and the level falls when it stops.
        presence.heard(pcm(32000))
        assertEquals(0.25f, presence.level.value)
        presence.speaking(false)
        assertEquals(0f, presence.level.value)
    }
}
