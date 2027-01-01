package com.hiron.ren.voice

import android.Manifest
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import androidx.annotation.RequiresPermission
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.util.concurrent.atomic.AtomicInteger

/**
 * The phone's side of a Gemini Live conversation: the microphone as 16-bit PCM at 16 kHz, mono, and Oubli's 16-bit
 * PCM at 24 kHz played as it arrives, the formats the Live API takes and sends. The voice-communication source and
 * usage turn on the phone's echo cancellation, so Oubli doesn't hear itself.
 */
public class GeminiAudio(private val scope: CoroutineScope) {
    private var record: AudioRecord? = null
    private var track: AudioTrack? = null
    private var reading: Job? = null
    private var writing: Job? = null
    private var queued = Channel<ByteArray>(Channel.UNLIMITED)
    private val unplayed = AtomicInteger()

    /**
     * Starts the microphone, each [send] 40 ms of audio, and the speaker; [played] gets each piece of Oubli's
     * audio as the speaker takes it, and whether more is waiting to play.
     */
    @RequiresPermission(Manifest.permission.RECORD_AUDIO)
    public fun start(send: (ByteArray) -> Unit, played: (pcm: ByteArray, more: Boolean) -> Unit) {
        val size = maxOf(AudioRecord.getMinBufferSize(IN_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT), CHUNK)
        val mic = AudioRecord(MediaRecorder.AudioSource.VOICE_COMMUNICATION, IN_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, size * 2)
        val speaker = AudioTrack.Builder()
            .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
            .setAudioFormat(AudioFormat.Builder().setSampleRate(OUT_RATE).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
            .setBufferSizeInBytes(AudioTrack.getMinBufferSize(OUT_RATE, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT))
            .setTransferMode(AudioTrack.MODE_STREAM)
            .build()
        record = mic
        track = speaker
        speaker.play()
        mic.startRecording()
        val chunks = Channel<ByteArray>(Channel.UNLIMITED).also { queued = it }
        reading = scope.launch(Dispatchers.IO) {
            val buffer = ByteArray(CHUNK)
            while (isActive) {
                val read = mic.read(buffer, 0, buffer.size)
                if (read > 0) send(buffer.copyOf(read))
            }
        }
        writing = scope.launch(Dispatchers.IO) {
            for (pcm in chunks) {
                speaker.write(pcm, 0, pcm.size)
                played(pcm, unplayed.decrementAndGet() > 0)
            }
        }
    }

    /** Plays [pcm] after what is already queued. */
    public fun play(pcm: ByteArray) {
        if (queued.trySend(pcm).isSuccess) unplayed.incrementAndGet()
    }

    /** Drops what hasn't played yet, for a barge-in. */
    public fun clear() {
        while (queued.tryReceive().isSuccess) unplayed.decrementAndGet()
        val speaker = track ?: return
        speaker.pause()
        speaker.flush()
        speaker.play()
    }

    public fun stop() {
        queued.close()
        unplayed.set(0)
        reading?.cancel()
        reading = null
        writing?.cancel()
        writing = null
        record?.run { val _ = runCatching { stop() }; release() }
        record = null
        track?.run { val _ = runCatching { stop() }; release() }
        track = null
    }

    public companion object {
        public const val IN_RATE: Int = 16_000
        public const val OUT_RATE: Int = 24_000

        /** 40 ms: Google asks for pieces of 20 to 40 ms (ai.google.dev/gemini-api/docs/live-api/best-practices). */
        private const val CHUNK = IN_RATE / 25 * 2
    }
}
