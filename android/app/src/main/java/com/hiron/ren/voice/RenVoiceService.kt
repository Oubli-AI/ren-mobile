package com.hiron.ren.voice

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Bundle
import android.os.IBinder
import android.service.voice.VoiceInteractionService
import android.service.voice.VoiceInteractionSession
import android.service.voice.VoiceInteractionSessionService
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.hiron.ren.R
import com.hiron.ren.service.Notifications

/**
 * Ren as the phone's digital assistant. Android binds it while Ren holds the assistant role, and long-press
 * Home, the power button or the assist gesture then opens a [RenSession] over whatever app is showing.
 */
public class RenVoiceService : VoiceInteractionService() {
    override fun onReady() {
        super.onReady()
        // The overlay never reads the screen, so Android need not capture its text or a screenshot for Ren.
        setDisabledShowContext(VoiceInteractionSession.SHOW_WITH_ASSIST or VoiceInteractionSession.SHOW_WITH_SCREENSHOT)
    }

    public companion object {
        /** Opens the app to ask for the microphone the overlay listens with. */
        public const val ACTION_ALLOW_MIC: String = "com.hiron.ren.action.ALLOW_MIC"
    }
}

/** Hosts the overlay sessions Android starts for [RenVoiceService]. */
public class RenSessionService : VoiceInteractionSessionService() {
    override fun onNewSession(args: Bundle?): VoiceInteractionSession = RenSession(this)
}

/**
 * Holds the microphone for the voice agent while the overlay is up. The overlay's window is not an activity, so
 * Android gives Ren's process no microphone of its own there; a foreground service of type microphone, started while
 * the overlay is showing, has it while in use, as Android's foreground service docs require for audio capture.
 */
public class TalkService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val notification = NotificationCompat.Builder(this, Notifications.SERVER)
            .setSmallIcon(R.drawable.ic_ren)
            .setColor(getColor(R.color.ren_accent))
            .setContentTitle("Talking with Ren")
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .build()
        try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
        } catch (e: SecurityException) {
            stopSelf()
        }
        return START_NOT_STICKY
    }

    public companion object {
        private const val NOTIFICATION_ID = 994

        /** Starts holding the microphone, unless Android refuses Ren a foreground service right now. */
        public fun start(context: Context) {
            try {
                ContextCompat.startForegroundService(context, Intent(context, TalkService::class.java))
            } catch (e: IllegalStateException) {
                return
            }
        }

        public fun stop(context: Context) {
            context.stopService(Intent(context, TalkService::class.java))
        }
    }
}
