package com.hiron.ren.voice

import android.Manifest
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import androidx.annotation.RequiresPermission
import com.k2fsa.sherpa.onnx.FeatureConfig
import com.k2fsa.sherpa.onnx.KeywordSpotter
import com.k2fsa.sherpa.onnx.KeywordSpotterConfig
import com.k2fsa.sherpa.onnx.OnlineModelConfig
import com.k2fsa.sherpa.onnx.OnlineTransducerModelConfig
import com.k2fsa.sherpa.onnx.SileroVadModelConfig
import com.k2fsa.sherpa.onnx.SpeakerEmbeddingExtractor
import com.k2fsa.sherpa.onnx.SpeakerEmbeddingExtractorConfig
import com.k2fsa.sherpa.onnx.SpeakerEmbeddingManager
import com.k2fsa.sherpa.onnx.Vad
import com.k2fsa.sherpa.onnx.VadModelConfig
import okhttp3.OkHttpClient
import okhttp3.Request
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.apache.commons.compress.compressors.bzip2.BZip2CompressorInputStream
import org.json.JSONArray
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.security.MessageDigest

/**
 * "Hey Ren", all on the phone, with sherpa-onnx (k2-fsa, Apache-2.0). Android keeps its own low-power hotword to
 * preinstalled apps (`MANAGE_HOTWORD_DETECTION`), so Ren listens with sherpa-onnx's keyword spotter, which takes any
 * phrase with no training (https://k2-fsa.github.io/sherpa/onnx/kws/index.html). Silero VAD cuts out the stretch of
 * speech the phrase was said in, and a speaker-embedding model checks that voice against the one the user taught Ren.
 * The three models download once, from sherpa-onnx's own GitHub releases, into [dir]; nothing the microphone hears
 * leaves the phone.
 */
internal class HeyRen(val dir: File) {
    private val kws = File(dir, "kws")
    private val vad = File(dir, "silero_vad.onnx")
    private val speaker = File(dir, "speaker.onnx")
    private val print = File(dir, "voice.json")

    /** The models are on the phone. */
    val ready: Boolean get() = KWS_FILES.all { File(kws, it).exists() } && vad.exists() && speaker.exists()

    /** The user has taught Ren their voice. */
    val taught: Boolean get() = print.exists()

    /** Fetches the models that aren't on the phone yet, checking each against its published hash. */
    @Throws(IOException::class)
    fun download(http: OkHttpClient, progress: (Float) -> Unit) {
        dir.mkdirs()
        val missing = DOWNLOADS.filterNot { File(dir, it.name).exists() || (it == KWS_DOWNLOAD && ready(kws)) }
        val total = missing.sumOf { it.bytes }.toFloat()
        var done = 0L
        for (model in missing) {
            val part = File(dir, "${model.name}.part")
            http.newCall(Request.Builder().url(model.url).build()).execute().use { response ->
                if (!response.isSuccessful) throw IOException("${model.url} answered ${response.code}")
                val digest = MessageDigest.getInstance("SHA-256")
                val body = response.body ?: throw IOException("${model.url} sent nothing")
                body.byteStream().use { input ->
                    part.outputStream().use { output ->
                        val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
                        while (true) {
                            val read = input.read(buffer)
                            if (read < 0) break
                            digest.update(buffer, 0, read)
                            output.write(buffer, 0, read)
                            done += read
                            progress(done / total)
                        }
                    }
                }
                if (digest.digest().joinToString("") { "%02x".format(it) } != model.sha256) {
                    part.delete()
                    throw IOException("${model.name} didn't match its published hash")
                }
            }
            if (model == KWS_DOWNLOAD) {
                part.inputStream().use { unpackKws(it) }
                part.delete()
            } else if (!part.renameTo(File(dir, model.name))) {
                throw IOException("couldn't keep ${model.name}")
            }
        }
        // sherpa-onnx's keyword file: the phrase as the model's BPE tokens (`sherpa-onnx-cli text2token`), then its name.
        File(kws, KEYWORDS).writeText("▁HE Y ▁RE N @HEY_REN\n")
    }

    private fun ready(folder: File) = KWS_FILES.all { File(folder, it).exists() }

    /** Keeps only the files the keyword spotter loads from the model's release archive. */
    private fun unpackKws(archive: InputStream) {
        kws.mkdirs()
        TarArchiveInputStream(BZip2CompressorInputStream(archive.buffered())).use { tar ->
            while (true) {
                val entry = tar.nextEntry ?: break
                val name = entry.name.substringAfterLast('/')
                if (!entry.isDirectory && name in KWS_FILES) File(kws, name).outputStream().use { tar.copyTo(it) }
            }
        }
        if (!ready(kws)) throw IOException("the keyword model's archive is missing files")
    }

    /** The user's voice, as the speaker embeddings taught in "Teach Ren your voice". */
    fun voice(): List<FloatArray> {
        val list = JSONArray(print.readText())
        return List(list.length()) { i -> list.getJSONArray(i).let { e -> FloatArray(e.length()) { e.getDouble(it).toFloat() } } }
    }

    fun keep(voice: List<FloatArray>) {
        print.writeText(JSONArray(voice.map { e -> JSONArray(e.map(Float::toDouble)) }).toString())
    }

    fun forget() {
        print.delete()
    }

    /** Loads the models; [Ear.close] frees them. */
    fun ear(): Ear = Ear(kws, vad, speaker)

    /**
     * The loaded models. [listen] reads the microphone in the VAD's window (sherpa-onnx's default, 512 samples at
     * 16 kHz) and feeds both the keyword spotter and the VAD, as sherpa-onnx's Android keyword-spotting and
     * speaker-identification apps do.
     */
    internal class Ear(kws: File, vad: File, speaker: File) : AutoCloseable {
        private val spotter = KeywordSpotter(
            config = KeywordSpotterConfig(
                featConfig = FeatureConfig(sampleRate = RATE, featureDim = FEATURES),
                modelConfig = OnlineModelConfig(
                    transducer = OnlineTransducerModelConfig(
                        encoder = File(kws, ENCODER).path,
                        decoder = File(kws, DECODER).path,
                        joiner = File(kws, JOINER).path,
                    ),
                    tokens = File(kws, TOKENS).path,
                ),
                keywordsFile = File(kws, KEYWORDS).path,
            ),
        )
        private val detector = Vad(config = VadModelConfig(sileroVadModelConfig = SileroVadModelConfig(model = vad.path)))
        private val extractor = SpeakerEmbeddingExtractor(config = SpeakerEmbeddingExtractorConfig(model = speaker.path))

        /** The speaker embedding of [samples]. */
        fun embedding(samples: FloatArray): FloatArray {
            val stream = extractor.createStream()
            try {
                stream.acceptWaveform(samples, RATE)
                stream.inputFinished()
                return extractor.compute(stream)
            } finally {
                stream.release()
            }
        }

        /** Whether [embedding] is the voice in [voice], at sherpa-onnx's own speaker-identification app's threshold. */
        fun matches(voice: List<FloatArray>, embedding: FloatArray): Boolean {
            val manager = SpeakerEmbeddingManager(extractor.dim())
            try {
                return manager.add(YOU, voice.toTypedArray()) && manager.verify(YOU, embedding, THRESHOLD)
            } finally {
                manager.release()
            }
        }

        /**
         * Listens until [active] turns false. Each "Hey Ren" gives [onPhrase] the stretch of speech it was said in;
         * any other stretch of speech goes to [onSpeech].
         */
        @RequiresPermission(Manifest.permission.RECORD_AUDIO)
        fun listen(active: () -> Boolean, onSpeech: (FloatArray) -> Unit, onPhrase: (FloatArray) -> Unit) {
            val window = detector.config.sileroVadModelConfig.windowSize
            val min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
            val record = AudioRecord(MediaRecorder.AudioSource.MIC, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, maxOf(min, window * 2))
            val stream = spotter.createStream()
            val buffer = ShortArray(window)
            var heard = false
            var last: FloatArray? = null
            try {
                record.startRecording()
                while (active()) {
                    val read = record.read(buffer, 0, window)
                    if (read < 0) break
                    if (read == 0) continue
                    val samples = FloatArray(read) { buffer[it] / 32768f }
                    stream.acceptWaveform(samples, RATE)
                    detector.acceptWaveform(samples)
                    while (spotter.isReady(stream)) {
                        spotter.decode(stream)
                        if (spotter.getResult(stream).keyword.isNotEmpty()) {
                            // sherpa-onnx: "Remember to reset the stream right after detecting a keyword".
                            spotter.reset(stream)
                            heard = true
                        }
                    }
                    while (!detector.empty()) {
                        val segment = detector.front().samples
                        detector.pop()
                        last = segment
                        if (heard) {
                            heard = false
                            onPhrase(segment)
                        } else {
                            onSpeech(segment)
                        }
                    }
                    // The phrase's stretch of speech can end before the spotter is sure of it.
                    val ended = last
                    if (heard && ended != null && !detector.isSpeechDetected()) {
                        heard = false
                        onPhrase(ended)
                    }
                }
            } finally {
                record.stop()
                record.release()
                stream.release()
                detector.reset()
            }
        }

        override fun close() {
            spotter.release()
            detector.release()
            extractor.release()
        }
    }

    private class Download(val name: String, val url: String, val sha256: String, val bytes: Long)

    private companion object {
        const val RATE = 16000
        const val FEATURES = 80
        const val YOU = "you"

        /** The starting threshold of sherpa-onnx's Android speaker-identification app (SherpaOnnxSpeakerIdentification). */
        const val THRESHOLD = 0.5f

        const val ENCODER = "encoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx"
        const val DECODER = "decoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx"
        const val JOINER = "joiner-epoch-12-avg-2-chunk-16-left-64.int8.onnx"
        const val TOKENS = "tokens.txt"
        const val KEYWORDS = "hey-ren.txt"
        val KWS_FILES = setOf(ENCODER, DECODER, JOINER, TOKENS)

        const val RELEASES = "https://github.com/k2-fsa/sherpa-onnx/releases/download"
        val KWS_DOWNLOAD = Download(
            "kws.tar.bz2",
            "$RELEASES/kws-models/sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01.tar.bz2",
            "f170013b4716e41b62b9bfd809687c207cef798ef9bc6534d524e17af9b6561a",
            17_626_723,
        )
        val DOWNLOADS = listOf(
            KWS_DOWNLOAD,
            Download(
                "silero_vad.onnx",
                "$RELEASES/asr-models/silero_vad.onnx",
                "9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6",
                643_854,
            ),
            Download(
                "speaker.onnx",
                "$RELEASES/speaker-recongition-models/nemo_en_speakerverification_speakernet.onnx",
                "d204dc8aac0014b8543f05fc8e310510c7022bc65b6452c203ec205ef7a66b23",
                23_411_863,
            ),
        )
    }
}
