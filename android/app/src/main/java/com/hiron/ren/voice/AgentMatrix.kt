package com.hiron.ren.voice

import io.elevenlabs.ClientTool
import io.elevenlabs.ClientToolResult
import io.elevenlabs.models.AudioFrame
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONArray
import org.json.JSONObject
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.log10
import kotlin.math.sin
import kotlin.math.sqrt

/** The Matrix's presets (ElevenLabs UI's `matrix.tsx`) by the names the page and `matrix_show` use. */
public enum class MatrixPreset(public val wire: String) {
    Vu("vu"), Loader("loader"), Pulse("pulse"), Wave("wave"), Snake("snake"),
    ChevronLeft("chevron_left"), ChevronRight("chevron_right"), Digit("digit"), Pattern("pattern"),
    ;

    public companion object {
        public fun of(wire: String): MatrixPreset? = entries.firstOrNull { it.wire == wire }
    }
}

/**
 * What ElevenLabs UI's Matrix shows for the ElevenLabs voice agent, in its own props: a [preset] (an animation, a
 * chevron, `digits[digit]`, a still [pattern], or `vu`, its meter, with [levels]), and the [brightness], [fps] and
 * [loop] the agent asked for, if it did.
 */
public data class MatrixShow(
    val preset: MatrixPreset,
    val digit: Int? = null,
    val pattern: List<List<Double>>? = null,
    val levels: List<Double> = emptyList(),
    val brightness: Double? = null,
    val fps: Double? = null,
    val loop: Boolean? = null,
) {
    /** `window.renMatrix.show`'s argument (android/web/src/matrix). */
    public fun payload(): String = JSONObject()
        .put("preset", preset.wire)
        .put("digit", digit ?: JSONObject.NULL)
        .put("pattern", pattern?.let { rows -> JSONArray(rows.map { JSONArray(it) }) } ?: JSONObject.NULL)
        .put("levels", JSONArray(levels))
        .put("brightness", brightness ?: JSONObject.NULL)
        .put("fps", fps ?: JSONObject.NULL)
        .put("loop", loop ?: JSONObject.NULL)
        .toString()
}

/**
 * The voice agent's Matrix through one voice session, from what the SDK reports and what the agent asks for with
 * `matrix_show` ([tool]). While the agent has chosen nothing it follows the agent: `loader` while the session
 * connects, `snake` while one of its tools runs (the SDK's `onAgentToolRequest`, documented for "a thinking indicator
 * while a tool runs"), `vu` with the bands of its own audio while it speaks, and `pulse` while it listens. Thread-safe:
 * the SDK calls in from its own threads.
 */
public class AgentMatrix {
    private data class Voice(
        val connecting: Boolean = true,
        val speaking: Boolean = false,
        val tools: Set<String> = emptySet(),
        val levels: List<Double> = emptyList(),
        val chosen: MatrixShow? = null,
    )

    private val lock = Any()
    private var voice: Voice? = null
    private var bands = MultibandVolume(BANDS)
    private val _shown = MutableStateFlow<MatrixShow?>(null)

    /** What the Matrix shows, or null with no voice session. */
    public val shown: StateFlow<MatrixShow?> = _shown.asStateFlow()

    public fun start(): Unit = synchronized(lock) {
        bands = MultibandVolume(BANDS)
        set(Voice())
    }

    public fun stop(): Unit = synchronized(lock) { set(null) }

    public fun connected(): Unit = change { it.copy(connecting = false) }

    public fun speaking(speaking: Boolean): Unit = change { it.copy(connecting = false, speaking = speaking) }

    public fun toolStarted(id: String): Unit = change { it.copy(tools = it.tools + id) }

    public fun toolEnded(id: String): Unit = change { it.copy(tools = it.tools - id) }

    /** One frame of the agent's audio (the SDK's `onAudioFrame`, on LiveKit's audio thread). */
    public fun audio(frame: AudioFrame) {
        if (frame.bitsPerSample != 16) return
        levels(frame.audioData, frame.channelCount, frame.numberOfFrames)
    }

    /** Gemini Live's audio as it plays: 16-bit mono PCM ([GeminiAudio]). */
    public fun audio(pcm: ByteArray): Unit = levels(ByteBuffer.wrap(pcm), 1, pcm.size / 2)

    private fun levels(pcm: ByteBuffer, channels: Int, frames: Int) {
        val levels = synchronized(lock) { bands.add(pcm, channels, frames, System.nanoTime() / 1_000_000) } ?: return
        change { it.copy(levels = levels) }
    }

    /** The agent's own choice; null gives the Matrix back to its voice. */
    public fun choose(show: MatrixShow?): Unit = change { it.copy(chosen = show) }

    /** `matrix_show`, the voice agent's client tool. */
    public val tool: ClientTool = object : ClientTool {
        override suspend fun execute(parameters: Map<String, Any>): ClientToolResult = chosen(AgentTools.json(parameters)).fold(
            onSuccess = { show ->
                choose(show)
                ClientToolResult.success(if (show == null) "The Matrix follows your voice again." else "The Matrix shows ${show.preset.wire}.")
            },
            onFailure = { ClientToolResult.failure(it.message.orEmpty()) },
        )
    }

    private fun change(f: (Voice) -> Voice) {
        synchronized(lock) { voice?.let { set(f(it)) } }
    }

    private fun set(next: Voice?) {
        voice = next
        _shown.value = next?.let(::show)
    }

    private fun show(v: Voice): MatrixShow = v.chosen ?: when {
        v.connecting -> MatrixShow(MatrixPreset.Loader)
        v.tools.isNotEmpty() -> MatrixShow(MatrixPreset.Snake)
        v.speaking -> MatrixShow(MatrixPreset.Vu, levels = v.levels)
        else -> MatrixShow(MatrixPreset.Pulse)
    }

    public companion object {
        public const val TOOL: String = "matrix_show"

        /** One band a column: the presets and `vu` are 7 wide. */
        private const val BANDS = 7

        /** `matrix_show`'s input as what the Matrix shows; `preset: "voice"` is null, the Matrix following the voice again. */
        public fun chosen(input: JSONObject): Result<MatrixShow?> {
            val name = input.optString("preset")
            if (name == "voice") return Result.success(null)
            val preset = MatrixPreset.of(name)?.takeIf { it != MatrixPreset.Vu }
                ?: return Result.failure(IllegalArgumentException("Unknown preset \"$name\". Use one of: voice, ${MatrixPreset.entries.filter { it != MatrixPreset.Vu }.joinToString { it.wire }}."))
            val digit = if (input.has("digit")) input.optInt("digit", -1) else null
            if (preset == MatrixPreset.Digit && (digit == null || digit !in 0..9)) return Result.failure(IllegalArgumentException("A digit preset needs digit, 0 to 9."))
            val pattern = input.optJSONArray("pattern")?.let { rows ->
                (0 until rows.length()).map { r -> rows.optJSONArray(r)?.let { row -> (0 until row.length()).map { row.optDouble(it, 0.0).coerceIn(0.0, 1.0) } }.orEmpty() }
            }
            if (preset == MatrixPreset.Pattern && pattern.isNullOrEmpty()) return Result.failure(IllegalArgumentException("A pattern preset needs pattern: rows of 0 to 1, at most 7 by 7."))
            return Result.success(
                MatrixShow(
                    preset = preset,
                    digit = digit.takeIf { preset == MatrixPreset.Digit },
                    pattern = pattern.takeIf { preset == MatrixPreset.Pattern },
                    brightness = input.optDouble("brightness").takeIf { !it.isNaN() },
                    fps = input.optDouble("fps").takeIf { !it.isNaN() && it > 0 },
                    loop = if (input.has("loop")) input.optBoolean("loop") else null,
                ),
            )
        }
    }
}

/**
 * ElevenLabs UI's `useMultibandVolume` (bar-visualizer.tsx), the levels its docs feed the Matrix's `vu`, on the
 * agent's own audio. Its analyser is Web Audio's AnalyserNode as the hook makes it, done as the Web Audio spec
 * defines it: the last 2048 samples under a Blackman window, their FFT over N, smoothed over time by the default 0.8,
 * in decibels. Then the hook's own bands: frequency bins 100 to 600 in [bands] even chunks, each the mean of its bins'
 * `normalizeDb`, at most every 32 ms (its `updateInterval`).
 */
internal class MultibandVolume(private val bands: Int) {
    private val samples = FloatArray(FFT)
    private var written = 0
    private val smoothed = DoubleArray(FFT / 2)
    private var last = Long.MIN_VALUE

    /** Takes a frame of the ElevenLabs SDK's audio. */
    fun add(frame: AudioFrame, now: Long): List<Double>? = add(frame.audioData, frame.channelCount, frame.numberOfFrames, now)

    /** Takes [frames] of 16-bit PCM, its channels averaged; returns the bands when they are due, else null. */
    fun add(audio: ByteBuffer, channelCount: Int, frames: Int, now: Long): List<Double>? {
        val pcm = audio.duplicate().order(ByteOrder.LITTLE_ENDIAN).asShortBuffer()
        val channels = channelCount.coerceAtLeast(1)
        for (i in 0 until minOf(frames, pcm.remaining() / channels)) {
            var sum = 0f
            for (c in 0 until channels) sum += pcm.get(i * channels + c)
            samples[written] = sum / channels / 32768f
            written = (written + 1) % FFT
        }
        return if (last == Long.MIN_VALUE || now - last >= UPDATE_MS) {
            last = now
            bands()
        } else {
            null
        }
    }

    /** `analyser.getFloatFrequencyData`, then the hook's chunks. */
    fun bands(): List<Double> {
        val re = DoubleArray(FFT)
        val im = DoubleArray(FFT)
        for (n in 0 until FFT) {
            val window = 0.42 - 0.5 * cos(2 * PI * n / FFT) + 0.08 * cos(4 * PI * n / FFT)
            re[n] = samples[(written + n) % FFT] * window
        }
        fft(re, im)
        val db = DoubleArray(FFT / 2) { k ->
            smoothed[k] = SMOOTHING * smoothed[k] + (1 - SMOOTHING) * hypot(re[k], im[k]) / FFT
            if (smoothed[k] == 0.0) Double.NEGATIVE_INFINITY else 20 * log10(smoothed[k])
        }
        val chunk = ceil((HI_PASS - LO_PASS).toDouble() / bands).toInt()
        return List(bands) { i ->
            val start = LO_PASS + i * chunk
            val end = minOf(LO_PASS + (i + 1) * chunk, HI_PASS)
            if (end > start) (start until end).sumOf { normalizeDb(db[it]) } / (end - start) else 0.0
        }
    }

    private companion object {
        const val FFT = 2048
        const val SMOOTHING = 0.8
        const val LO_PASS = 100
        const val HI_PASS = 600
        const val UPDATE_MS = 32L

        /** The hook's `normalizeDb`. */
        fun normalizeDb(value: Double): Double {
            if (value == Double.NEGATIVE_INFINITY) return 0.0
            val db = 1 - (value.coerceIn(-100.0, -10.0) * -1) / 100
            return sqrt(db)
        }

        /** In-place radix-2 FFT. */
        fun fft(re: DoubleArray, im: DoubleArray) {
            val n = re.size
            var j = 0
            for (i in 1 until n) {
                var bit = n shr 1
                while (j and bit != 0) {
                    j = j xor bit
                    bit = bit shr 1
                }
                j = j xor bit
                if (i < j) {
                    re[i] = re[j].also { re[j] = re[i] }
                    im[i] = im[j].also { im[j] = im[i] }
                }
            }
            var len = 2
            while (len <= n) {
                val angle = -2 * PI / len
                for (start in 0 until n step len) {
                    for (k in 0 until len / 2) {
                        val wr = cos(angle * k)
                        val wi = sin(angle * k)
                        val a = start + k
                        val b = a + len / 2
                        val xr = re[b] * wr - im[b] * wi
                        val xi = re[b] * wi + im[b] * wr
                        re[b] = re[a] - xr
                        im[b] = im[a] - xi
                        re[a] += xr
                        im[a] += xi
                    }
                }
                len = len shl 1
            }
        }
    }
}
