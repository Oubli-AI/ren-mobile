package com.hiron.ren.device

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.graphics.Rect
import android.hardware.HardwareBuffer
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.Image
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Bundle
import android.os.Handler
import android.os.HandlerThread
import android.os.IBinder
import android.os.SystemClock
import android.view.Surface
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.IntentCompat
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebMessagePortCompat
import androidx.webkit.WebViewFeature
import androidx.window.layout.WindowMetricsCalculator
import com.hiron.ren.R
import com.hiron.ren.core.ren
import com.hiron.ren.service.Notifications
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.util.UUID

/**
 * The phone's screen as a page's `getDisplayMedia` stream, which Android's WebView doesn't have
 * (https://crbug.com/40418135): Oubli's screen recording (the Context widget), Teach Oubli and the voice agent's screen
 * share get the screen from here, captured as Android's guide
 * (https://developer.android.com/media/grow/media-projection) and Chrome's own `getDisplayMedia` on Android
 * (`ScreenCapture.java` in Chromium's content/public/android) do it: Android's consent on every start
 * ([ScreenCaptureActivity]), a foreground service of type mediaProjection ([ScreenCaptureService]) and a virtual display
 * ([ScreenFrames]), whose pictures `src/host.ts` draws on a canvas whose stream it gives Oubli's code. Android ends a
 * share itself when the user stops it, the screen locks or another one starts. Each share talks over a message port of
 * its own (https://developer.android.com/reference/androidx/webkit/WebMessagePortCompat).
 */
public class ScreenCapture(private val app: Context) {
    /** A page's share: the page's port, the least time between two pictures, and how to stop it once the user said yes. */
    private class Share(val page: WebMessagePortCompat, val frameMs: Long) {
        var stop: (() -> Unit)? = null
    }

    /** The shares, each under the id its consent and service carry; the main thread's. */
    private val shares = HashMap<String, Share>()

    /**
     * A page's `screen-start` (`fps`: the pictures a second it asked for; without it, every one): [page] gets each picture
     * as a JPEG and `ended` once the share is over, and a message from it stops the share.
     */
    public fun start(asked: JSONObject, page: WebMessagePortCompat) {
        val id = UUID.randomUUID().toString()
        shares[id] = Share(page, if (asked.has("fps")) (1000 / asked.getDouble("fps")).toLong() else 0)
        page.setWebMessageCallback(object : WebMessagePortCompat.WebMessageCallbackCompat() {
            // Before the user has answered there is nothing to stop yet: an answer then finds no share.
            override fun onMessage(port: WebMessagePortCompat, message: WebMessageCompat?) = shares[id]?.stop?.invoke() ?: ended(id)
        })
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_ARRAY_BUFFER)) {
            app.startActivity(Intent(app, ScreenCaptureActivity::class.java).putExtra(ID, id).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } else {
            ended(id)
        }
    }

    /** The user said yes: [ScreenCaptureService] is in the foreground, where Android lets the app take the projection. */
    internal fun granted(id: String, consent: Intent, screen: Rect) {
        val share = shares[id] ?: return release(id)
        val projection = app.getSystemService(MediaProjectionManager::class.java).getMediaProjection(Activity.RESULT_OK, consent) ?: return release(id)
        val worker = Handler(HandlerThread("ren-screen").apply { start() }.looper)
        share.stop = { val _ = worker.post(projection::stop) }
        val frames = ScreenFrames(
            worker, share.frameMs,
            send = { image ->
                val jpeg = ByteArrayOutputStream()
                val made = image.hardwareBuffer?.use { Bitmap.wrapHardwareBuffer(it, null)?.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, jpeg) }
                if (made == true) share.page.postMessage(WebMessageCompat(jpeg.toByteArray()))
            },
            ended = { app.mainExecutor.execute { release(id) } },
        )
        val _ = worker.post { frames.start(projection, screen.width(), screen.height(), app.resources.configuration.densityDpi) }
    }

    /** A share is over: the user said no, or the page no longer wants it. */
    internal fun ended(id: String) {
        shares.remove(id)?.page?.run {
            postMessage(WebMessageCompat("ended"))
            close()
        }
    }

    /** A share that had come to [ScreenCaptureService] is over, and the last one takes the service with it, in the foreground by then. */
    private fun release(id: String) {
        ended(id)
        if (shares.isEmpty()) app.stopService(Intent(app, ScreenCaptureService::class.java))
    }

    internal companion object {
        const val ID: String = "id"
        const val CONSENT: String = "consent"
        const val SCREEN: String = "screen"

        /** Android asks for a number; this is the default of libjpeg-turbo, whose encoder it runs (`jpeg_set_defaults` in its jcparam.c). */
        private const val JPEG_QUALITY = 75
    }
}

/**
 * A projection's pictures, each the newest of the screen and at least [frameMs] after the one before. Everything
 * here runs on [worker], which ends with the projection.
 */
internal class ScreenFrames(
    private val worker: Handler,
    private val frameMs: Long,
    private val send: (Image) -> Unit,
    private val ended: () -> Unit,
) : MediaProjection.Callback() {
    private var display: VirtualDisplay? = null
    private var dpi = 0
    private lateinit var reader: ImageReader

    /** The reader of the size before, which Android may still be drawing on until the new one has a picture. */
    private var before: ImageReader? = null
    private var newest: Image? = null
    private var sent = 0L

    fun start(projection: MediaProjection, width: Int, height: Int, dpi: Int) {
        this.dpi = dpi
        projection.registerCallback(this, worker)
        display = projection.createVirtualDisplay("ren-screen", width, height, dpi, DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR, read(width, height), null, null)
        if (display == null) projection.stop()
    }

    /** What is shared has this size: the phone turned, or it is one app's window. */
    override fun onCapturedContentResize(width: Int, height: Int) {
        if (width == reader.width && height == reader.height) return
        before?.close()
        before = reader
        display?.resize(width, height, dpi)
        display?.surface = read(width, height)
    }

    override fun onStop() {
        display?.release()
        before?.close()
        reader.close()
        worker.looper.quit()
        ended()
    }

    /** A surface of this size, whose every picture replaces the one still waiting for its turn. */
    fun read(width: Int, height: Int): Surface {
        // One picture waits while acquireLatestImage looks through two; a Bitmap wraps only buffers the GPU can sample.
        reader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 3, HardwareBuffer.USAGE_GPU_SAMPLED_IMAGE)
        reader.setOnImageAvailableListener({
            val image = it.acquireLatestImage() ?: return@setOnImageAvailableListener
            newest?.close()
            newest = image
            if (it === reader) {
                before?.close()
                before = null
            }
            worker.removeCallbacks(next)
            val _ = worker.postAtTime(next, sent + frameMs)
        }, worker)
        return reader.surface
    }

    private val next = Runnable {
        sent = SystemClock.uptimeMillis()
        newest?.use(send)
        newest = null
    }
}

/** Android's screen-capture consent, asked on top of whatever is on screen; it closes as soon as the user answers. */
public class ScreenCaptureActivity : ComponentActivity() {
    private val consent = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        val id = intent.getStringExtra(ScreenCapture.ID).orEmpty()
        val data = result.data
        if (result.resultCode == RESULT_OK && data != null) {
            startForegroundService(
                Intent(this, ScreenCaptureService::class.java).putExtra(ScreenCapture.ID, id).putExtra(ScreenCapture.CONSENT, data)
                    .putExtra(ScreenCapture.SCREEN, WindowMetricsCalculator.getOrCreate().computeMaximumWindowMetrics(this).bounds),
            )
        } else {
            ren.screen.ended(id)
        }
        finish()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) consent.launch(getSystemService(MediaProjectionManager::class.java).createScreenCaptureIntent())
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
        val id = intent?.getStringExtra(ScreenCapture.ID)
        val consent = intent?.let { IntentCompat.getParcelableExtra(it, ScreenCapture.CONSENT, Intent::class.java) }
        val screen = intent?.let { IntentCompat.getParcelableExtra(it, ScreenCapture.SCREEN, Rect::class.java) }
        if (id != null && consent != null && screen != null) ren.screen.granted(id, consent, screen)
        return START_NOT_STICKY
    }

    private companion object {
        const val NOTIFICATION_ID = 995
    }
}
