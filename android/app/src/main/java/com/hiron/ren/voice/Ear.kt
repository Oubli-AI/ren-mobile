package com.hiron.ren.voice

import android.Manifest
import android.content.res.AssetManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import androidx.annotation.RequiresPermission
import com.k2fsa.sherpa.onnx.FeatureConfig
import com.k2fsa.sherpa.onnx.KeywordSpotter
import com.k2fsa.sherpa.onnx.KeywordSpotterConfig
import com.k2fsa.sherpa.onnx.OnlineModelConfig
import com.k2fsa.sherpa.onnx.OnlineTransducerModelConfig

/**
 * "Hey Oubli", all on the phone, with sherpa-onnx (k2-fsa, Apache-2.0). Android keeps its own low-power hotword to
 * preinstalled apps (`MANAGE_HOTWORD_DETECTION`), so Oubli listens with sherpa-onnx's keyword spotter, which takes any
 * phrase with no training (https://k2-fsa.github.io/sherpa/onnx/kws/index.html). The model ships in the app's assets
 * (`assets/kws-zh-en`, from sherpa-onnx's release `sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20`) and loads from there,
 * as sherpa-onnx's Android keyword-spotting app (SherpaOnnxKws) loads its own; nothing the microphone hears leaves the phone.
 *
 * `keywords.txt` is sherpa-onnx's keyword file: each line a phrase as the model's tokens, then its name. This model's
 * tokens are English phones (CMUdict's, as in its `en.phone` lexicon), so "Oubli", which no English lexicon has, is
 * written as it is said: "oo-blee", with the y-glide English puts between "hey" and "oo", and the shorter vowels people
 * use in passing.
 */
internal class Ear(assets: AssetManager) : AutoCloseable {
    private val spotter = KeywordSpotter(
        assetManager = assets,
        config = KeywordSpotterConfig(
            featConfig = FeatureConfig(sampleRate = RATE, featureDim = FEATURES),
            modelConfig = OnlineModelConfig(
                transducer = OnlineTransducerModelConfig(
                    encoder = "$MODEL/encoder-epoch-13-avg-2-chunk-16-left-64.int8.onnx",
                    // The model's page: "decoder does not benefit much from quantization, so we only provide fp32
                    // versions, you can use int8 encoder and joiner and fp32 decoder together".
                    decoder = "$MODEL/decoder-epoch-13-avg-2-chunk-16-left-64.onnx",
                    joiner = "$MODEL/joiner-epoch-13-avg-2-chunk-16-left-64.int8.onnx",
                ),
                tokens = "$MODEL/tokens.txt",
            ),
            keywordsFile = "$MODEL/keywords.txt",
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

    private companion object {
        const val RATE = 16000
        const val FEATURES = 80
        const val MODEL = "kws-zh-en"
    }
}
