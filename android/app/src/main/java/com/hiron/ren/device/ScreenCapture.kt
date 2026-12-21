package com.hiron.ren.device

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.Looper
import android.os.SystemClock
import android.util.Base64
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.core.content.IntentCompat
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewFeature
import com.hiron.ren.R
import com.hiron.ren.core.ren
import com.hiron.ren.service.Notifications
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * The phone's screen as a page's `getDisplayMedia` stream. Android's WebView has no `getDisplayMedia`, so Oubli's screen
 * recording (the Context widget), Teach Oubli and the voice agent's screen share get the screen from here: Android's
 * screen-capture consent ([ScreenCaptureActivity]), a [MediaProjection] held while [ScreenCaptureService] runs (Android
 * 14 and later capture only from a foreground service of type mediaProjection), and a virtual display whose frames go
 * to the page as JPEG, which `src/host.ts` draws on a canvas whose stream it gives Oubli's code.
 *
 * One page shares the screen at a time: a second [start] ends the first. Android asks for consent on every start.
 */
public class ScreenCapture(private val app: Context) {
    /** The page that asked, over its `RenHost` reply proxy, which takes messages on the main thread only. */
    private class Page(val reply: JavaScriptReplyProxy) {
        private val main = Handler(Looper.getMainLooper())
        private val binary = WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER)

        fun started(width: Int, height: Int) = post(JSONObject().put("type", "screen-started").put("width", width).put("height", height).toString())

        fun ended(reason: String) = post(JSONObject().put("type", "screen-ended").put("reason", reason).toString())

        fun frame(jpeg: ByteArray) {
            if (binary) {
                main.post { val _ = runCatching { reply.postMessage(jpeg) } }
            } else {
                post(JSONObject().put("type", "screen-frame").put("jpeg", Base64.encodeToString(jpeg, Base64.NO_WRAP)).toString())
            }
        }

        private fun post(message: String) {
            main.post { val _ = runCatching { reply.postMessage(message) } }
        }
    }

    private val lock = Any()
    private var sink: Page? = null
    private var frameMs: Long = 1000L / DEFAULT_FPS
    private var projection: MediaProjection? = null
    private var display: VirtualDisplay? = null
    private var reader: ImageReader? = null
    private var thread: HandlerThread? = null

    /** A page's `screen-start` (with its `fps`) or `screen-stop` over `RenHost`. */
    public fun asked(message: JSONObject, reply: JavaScriptReplyProxy) {
        when (message.optString("type")) {
            "screen-start" -> start(Page(reply), message.optInt("fps", DEFAULT_FPS))
            "screen-stop" -> stop(reply)
        }
    }

    /** Asks Android for the screen for [to], at [fps] frames a second at most. */
    private fun start(to: Page, fps: Int) {
        val previous = synchronized(lock) {
            val old = sink
            sink = to
            frameMs = 1000L / fps.coerceIn(1, MAX_FPS)
            old
        }
        if (previous != null) {
            release()
            previous.ended("Another page started sharing the screen.")
        }
        app.startActivity(Intent(app, ScreenCaptureActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    /** Ends the capture going to the page behind [reply], if it still goes there. */
    private fun stop(reply: JavaScriptReplyProxy) {
        val ending = synchronized(lock) { if (sink?.reply === reply) sink.also { sink = null } else null } ?: return
        release()
        ending.ended("stopped")
    }

    internal fun answered(resultCode: Int, data: Intent?) {
        if (resultCode != Activity.RESULT_OK || data == null) {
            val asked = synchronized(lock) { sink.also { sink = null } } ?: return
            asked.ended(DENIED)
            return
        }
        ContextCompat.startForegroundService(
            app,
            Intent(app, ScreenCaptureService::class.java).putExtra(EXTRA_CODE, resultCode).putExtra(EXTRA_DATA, data),
        )
    }

    /** Called by [ScreenCaptureService] once it is in the foreground, where Android lets it take the projection. */
    internal fun project(resultCode: Int, data: Intent) {
        val manager = app.getSystemService(MediaProjectionManager::class.java)
        val granted = manager?.getMediaProjection(resultCode, data)
        val to = synchronized(lock) { sink }
        if (granted == null || to == null) {
            granted?.stop()
            synchronized(lock) { sink = null }
            to?.ended(DENIED)
            app.stopService(Intent(app, ScreenCaptureService::class.java))
            return
        }
        val metrics = app.resources.displayMetrics
        val scale = minOf(1f, MAX_SIDE.toFloat() / max(metrics.widthPixels, metrics.heightPixels))
        val width = even(metrics.widthPixels * scale)
        val height = even(metrics.heightPixels * scale)
        val worker = HandlerThread("ren-screen").also { it.start() }
        val handler = Handler(worker.looper)
        val images = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)
        var last = 0L
        images.setOnImageAvailableListener({ source ->
            val image = source.acquireLatestImage() ?: return@setOnImageAvailableListener
            image.use {
                val now = SystemClock.elapsedRealtime()
                val target = synchronized(lock) { if (now - last >= frameMs) sink else null } ?: return@use
                last = now
                val plane = it.planes[0]
                val rowPixels = plane.rowStride / plane.pixelStride
                val padded = Bitmap.createBitmap(rowPixels, height, Bitmap.Config.ARGB_8888)
                padded.copyPixelsFromBuffer(plane.buffer)
                val frame = if (rowPixels == width) padded else Bitmap.createBitmap(padded, 0, 0, width, height)
                val jpeg = ByteArrayOutputStream().also { out -> frame.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, out) }.toByteArray()
                if (frame !== padded) frame.recycle()
                padded.recycle()
                target.frame(jpeg)
            }
        }, handler)
        granted.registerCallback(
            object : MediaProjection.Callback() {
                override fun onStop() {
                    // The user stopped sharing from Android (the status bar, the lock screen) or another app took it.
                    val ending = synchronized(lock) { if (projection === granted) sink.also { sink = null } else null }
                    if (ending != null) {
                        release()
                        ending.ended("Screen sharing ended.")
                    }
                }
            },
            handler,
        )
        val shown = granted.createVirtualDisplay(
            "ren-screen", width, height, metrics.densityDpi, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            images.surface, null, handler,
        )
        synchronized(lock) {
            projection = granted
            reader = images
            thread = worker
            display = shown
        }
        to.started(width, height)
    }

    private fun release() {
        val (shown, images, granted, worker) = synchronized(lock) {
            val held = Held(display, reader, projection, thread)
            display = null
            reader = null
            projection = null
            thread = null
            held
        }
        shown?.release()
        granted?.stop()
        images?.close()
        worker?.quitSafely()
        app.stopService(Intent(app, ScreenCaptureService::class.java))
    }

    private data class Held(
        val display: VirtualDisplay?,
        val reader: ImageReader?,
        val projection: MediaProjection?,
        val thread: HandlerThread?,
    )

    internal companion object {
        /** What a page hears when the user says no, or Android gives no projection. */
        const val DENIED: String = "denied"
        const val EXTRA_CODE: String = "code"
        const val EXTRA_DATA: String = "data"
        private const val DEFAULT_FPS = 15
        private const val MAX_FPS = 30
        private const val MAX_SIDE = 1280
        private const val JPEG_QUALITY = 75

        private fun even(size: Float): Int = (size.roundToInt() / 2 * 2).coerceAtLeast(2)
    }
}

/** Android's screen-capture consent, asked on top of whatever is on screen; it closes as soon as the user answers. */
public class ScreenCaptureActivity : ComponentActivity() {
    private val consent = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        ren.screen.answered(result.resultCode, result.data)
        finish()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (savedInstanceState != null) return
        val manager = getSystemService(MediaProjectionManager::class.java)
        if (manager == null) {
            ren.screen.answered(RESULT_CANCELED, null)
            finish()
            return
        }
        consent.launch(manager.createScreenCaptureIntent())
    }
}

/** Holds the screen capture in the foreground, as Android requires, while a page shares the screen. */
public class ScreenCaptureService : android.app.Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val notification = NotificationCompat.Builder(this, Notifications.SERVER)
            .setSmallIcon(R.drawable.ic_oubli)
            .setColor(getColor(R.color.ren_mark))
            .setContentTitle("Oubli is sharing your screen")
            .setContentText("Stop it from the page that asked, or from Android's status bar.")
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .build()
        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
        val code = intent?.getIntExtra(ScreenCapture.EXTRA_CODE, Activity.RESULT_CANCELED) ?: Activity.RESULT_CANCELED
        val data = intent?.let { IntentCompat.getParcelableExtra(it, ScreenCapture.EXTRA_DATA, Intent::class.java) }
        if (data == null) {
            ren.screen.answered(Activity.RESULT_CANCELED, null)
            stopSelf()
        } else {
            ren.screen.project(code, data)
        }
        return START_NOT_STICKY
    }

    private companion object {
        const val NOTIFICATION_ID = 995
    }
}
