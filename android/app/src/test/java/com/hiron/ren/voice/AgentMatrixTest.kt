package com.hiron.ren.voice

import io.elevenlabs.ClientToolResult
import io.elevenlabs.models.AudioFrame
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.sin

/** The voice agent's Matrix: what it follows, what the agent chooses with `matrix_show`, and its audio's bands. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class AgentMatrixTest {
    @Test
    fun followsTheVoiceSession() {
        val matrix = AgentMatrix()
        assertNull(matrix.shown.value)
        matrix.start()
        assertEquals(MatrixPreset.Loader, matrix.shown.value?.preset)
        matrix.connected()
        assertEquals(MatrixPreset.Pulse, matrix.shown.value?.preset)
        matrix.speaking(true)
        assertEquals(MatrixPreset.Vu, matrix.shown.value?.preset)
        matrix.toolStarted("call_1")
        assertEquals(MatrixPreset.Snake, matrix.shown.value?.preset)
        matrix.toolEnded("call_1")
        matrix.speaking(false)
        assertEquals(MatrixPreset.Pulse, matrix.shown.value?.preset)
        matrix.stop()
        assertNull(matrix.shown.value)
        // Nothing reported after the session ends brings it back.
        matrix.speaking(true)
        assertNull(matrix.shown.value)
    }

    @Test
    fun theAgentsChoiceHoldsUntilItGivesTheMatrixBack() = runBlocking {
        val matrix = AgentMatrix()
        matrix.start()
        matrix.connected()
        val answer = matrix.tool.execute(mapOf("preset" to "digit", "digit" to 7.0, "fps" to 6.0))
        assertEquals(ClientToolResult.success("The Matrix shows digit."), answer)
        matrix.speaking(true)
        assertEquals(MatrixShow(MatrixPreset.Digit, digit = 7, fps = 6.0), matrix.shown.value)
        matrix.tool.execute(mapOf("preset" to "voice"))
        assertEquals(MatrixPreset.Vu, matrix.shown.value?.preset)
    }

    @Test
    fun readsMatrixShowsInput() {
        val pattern = AgentMatrix.chosen(JSONObject("""{"preset":"pattern","pattern":[[0,1,0],[1,2,1]],"brightness":0.5,"loop":false}""")).getOrThrow()
        assertEquals(MatrixShow(MatrixPreset.Pattern, pattern = listOf(listOf(0.0, 1.0, 0.0), listOf(1.0, 1.0, 1.0)), brightness = 0.5, loop = false), pattern)
        assertEquals(MatrixShow(MatrixPreset.Wave), AgentMatrix.chosen(JSONObject("""{"preset":"wave"}""")).getOrThrow())
        assertTrue(AgentMatrix.chosen(JSONObject("""{"preset":"digit","digit":12}""")).isFailure)
        assertTrue(AgentMatrix.chosen(JSONObject("""{"preset":"pattern"}""")).isFailure)
        assertTrue(AgentMatrix.chosen(JSONObject("""{"preset":"vu"}""")).isFailure)
        assertTrue(AgentMatrix.chosen(JSONObject("""{"preset":"sparkles"}""")).isFailure)
    }

    @Test
    fun payloadIsWhatThePageReads() {
        val payload = JSONObject(MatrixShow(MatrixPreset.Vu, levels = listOf(0.5, 1.0)).payload())
        assertEquals("vu", payload.getString("preset"))
        assertEquals(2, payload.getJSONArray("levels").length())
        assertTrue(payload.isNull("digit") && payload.isNull("pattern") && payload.isNull("fps"))
    }

    @Test
    fun silenceLightsNoBand() {
        val bands = MultibandVolume(7).add(frame(DoubleArray(2048)), now = 0)
        assertEquals(List(7) { 0.0 }, bands)
    }

    @Test
    fun aToneLightsItsOwnBand() {
        // Bins are 48000 / 2048 Hz wide; band 3 holds bins 316 to 387, so bin 350 is in its middle.
        val hz = 350 * 48000.0 / 2048
        val tone = DoubleArray(2048) { 0.5 * sin(2 * PI * hz * it / 48000) }
        val bands = MultibandVolume(7).add(frame(tone), now = 0)!!
        assertEquals(3, bands.indices.maxBy { bands[it] })
        // The next frame within 32 ms gives no new bands.
        val volume = MultibandVolume(7)
        val _ = volume.add(frame(tone), now = 0)
        assertNull(volume.add(frame(tone), now = 10))
    }

    private fun frame(samples: DoubleArray): AudioFrame {
        val bytes = ByteBuffer.allocate(samples.size * 2).order(ByteOrder.LITTLE_ENDIAN)
        samples.forEach { bytes.putShort((it * 32767).toInt().toShort()) }
        bytes.flip()
        return AudioFrame(bytes, 16, 48000, 1, samples.size, 0)
    }
}
