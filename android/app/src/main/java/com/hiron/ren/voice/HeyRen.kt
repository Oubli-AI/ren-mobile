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
import okhttp3.OkHttpClient
import okhttp3.Request
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.apache.commons.compress.compressors.bzip2.BZip2CompressorInputStream
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.security.MessageDigest

/**
 * "Hey Oubli", all on the phone, with sherpa-onnx (k2-fsa, Apache-2.0). Android keeps its own low-power hotword to
 * preinstalled apps (`MANAGE_HOTWORD_DETECTION`), so Oubli listens with sherpa-onnx's keyword spotter, which takes any
 * phrase with no training (https://k2-fsa.github.io/sherpa/onnx/kws/index.html). The model downloads once, from
 * sherpa-onnx's own GitHub releases, into [dir]; nothing the microphone hears leaves the phone.
 */
internal class HeyRen(val dir: File) {
    private val kws = File(dir, "kws-zh-en")

    init {
        // What earlier versions kept here: the voice check's models and voice, and the English-only keyword model.
        listOf("silero_vad.onnx", "speaker.onnx", "voice.json").forEach { File(dir, it).delete() }
        File(dir, "kws").deleteRecursively()
    }

    /** The model is on the phone. */
    val ready: Boolean get() = ready(kws)

    /** Fetches the model unless it is on the phone, checking it against its published hash. */
    @Throws(IOException::class)
    fun download(http: OkHttpClient, progress: (Float) -> Unit) {
        dir.mkdirs()
        val missing = if (ready) emptyList() else listOf(KWS_DOWNLOAD)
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
            part.inputStream().use { unpackKws(it) }
            part.delete()
        }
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

    /** The spotter with the phrases it listens for, written beside the model each time so an update brings new ones. */
    fun ear(): Ear {
        File(kws, KEYWORDS).writeText(PHRASES)
        return Ear(kws)
    }

    /** The loaded keyword spotter, used as sherpa-onnx's Android keyword-spotting app (SherpaOnnxKws) uses it. */
    internal class Ear(kws: File) : AutoCloseable {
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

        /**
         * Listens until [active] turns false and calls [onHeard] on each "Hey Oubli": SherpaOnnxKws's MainActivity
         * (`initMicrophone`, `processSamples`), with its microphone settings and its 100 ms reads.
         */
        @RequiresPermission(Manifest.permission.RECORD_AUDIO)
        fun listen(active: () -> Boolean, onHeard: () -> Unit) {
            val numBytes = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
            val record = AudioRecord(MediaRecorder.AudioSource.MIC, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, numBytes * 2)
            val stream = spotter.createStream()
            val buffer = ShortArray((0.1 * RATE).toInt())
            try {
                record.startRecording()
                while (active()) {
                    val ret = record.read(buffer, 0, buffer.size)
                    if (ret > 0) {
                        val samples = FloatArray(ret) { buffer[it] / 32768.0f }
                        stream.acceptWaveform(samples, sampleRate = RATE)
                        while (spotter.isReady(stream)) {
                            spotter.decode(stream)
                            if (spotter.getResult(stream).keyword.isNotBlank()) {
                                // Remember to reset the stream right after detecting a keyword
                                spotter.reset(stream)
                                onHeard()
                            }
                        }
                    }
                }
            } finally {
                stream.release()
                record.stop()
                record.release()
            }
        }

        override fun close() {
            spotter.release()
        }
    }

    private class Download(val name: String, val url: String, val sha256: String, val bytes: Long)

    private companion object {
        const val RATE = 16000
        const val FEATURES = 80

        const val ENCODER = "encoder-epoch-13-avg-2-chunk-16-left-64.int8.onnx"
        // The model's page: "decoder does not benefit much from quantization, so we only provide fp32 versions, you can
        // use int8 encoder and joiner and fp32 decoder together".
        const val DECODER = "decoder-epoch-13-avg-2-chunk-16-left-64.onnx"
        const val JOINER = "joiner-epoch-13-avg-2-chunk-16-left-64.int8.onnx"
        const val TOKENS = "tokens.txt"
        const val KEYWORDS = "hey-oubli.txt"

        /**
         * sherpa-onnx's keyword file: each line a phrase as the model's tokens, then its name. This model's tokens are
         * English phones (CMUdict's, as in its `en.phone` lexicon), so "Oubli", which no English lexicon has, is written
         * as it is said: "oo-blee", with the y-glide English puts between "hey" and "oo", and the shorter vowels people
         * use in passing. "Hey Ren", the app's first phrase, is `en.phone`'s own HEY and REN.
         */
        const val PHRASES = "HH EY1 Y UW1 B L IY0 @HEY_OUBLI\n" +
            "HH EY1 UW1 B L IY0 @HEY_OUBLI\n" +
            "HH EY1 OW1 B L IY0 @HEY_OUBLI\n" +
            "HH EY1 AH0 B L IY1 @HEY_OUBLI\n" +
            "HH EY1 R EH1 N @HEY_REN\n"
        val KWS_FILES = setOf(ENCODER, DECODER, JOINER, TOKENS)

        const val RELEASES = "https://github.com/k2-fsa/sherpa-onnx/releases/download"
        val KWS_DOWNLOAD = Download(
            "kws.tar.bz2",
            "$RELEASES/kws-models/sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20.tar.bz2",
            "68447f4fbc67e70eee3a93961f36e81e98f47aef73ce7e7ca00885c6cd3616a6",
            32_885_699,
        )
    }
}
