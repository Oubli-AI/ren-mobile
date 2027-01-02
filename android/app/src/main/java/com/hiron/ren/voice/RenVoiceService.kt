package com.hiron.ren.voice

import android.app.PendingIntent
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
import com.hiron.ren.core.ren
import com.hiron.ren.service.Notifications

/**
 * Oubli as the phone's digital assistant. Android binds it while Oubli holds the assistant role, and long-press
 * Home, the power button or the assist gesture then opens a [RenSession] over whatever app is showing.
 */
public class RenVoiceService : VoiceInteractionService() {
    override fun onReady() {
        super.onReady()
        // The overlay never reads the screen, so Android need not capture its text or a screenshot for Oubli.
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
 * Holds the microphone for as long as a voice conversation is on (`RenRuntime` starts and stops it), so the
 * conversation carries on with the screen off, the overlay closed or another app in front. Android lets an app capture
 * audio in the background only from a foreground service of type microphone, created while the app is visible or by
 * the app that provides the `VoiceInteractionService`. Its notification's End ends the conversation.
 */
public class TalkService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        running = true
    }

    override fun onDestroy() {
        running = false
        super.onDestroy()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_END) ren.agent.stop()
        if (intent?.action != null) {
            // After End, a conversation in one of Oubli's pages can still be on.
            if (!ren.talking.value) stopSelf(startId)
            return START_NOT_STICKY
        }
        val end = PendingIntent.getService(this, 0, Intent(this, TalkService::class.java).setAction(ACTION_END), PendingIntent.FLAG_IMMUTABLE)
        val notification = NotificationCompat.Builder(this, Notifications.SERVER)
            .setSmallIcon(R.drawable.ic_oubli)
            .setColor(getColor(R.color.ren_mark))
            .setContentTitle("Talking with Oubli")
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .addAction(0, "End", end)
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
        private const val ACTION_END = "com.hiron.ren.action.END_TALK"
        private const val ACTION_DONE = "com.hiron.ren.action.TALK_DONE"

        @Volatile
        internal var running: Boolean = false
            private set

        /** Starts holding the microphone, unless Android refuses Oubli a foreground service right now. */
        public fun start(context: Context) {
            try {
                ContextCompat.startForegroundService(context, Intent(context, TalkService::class.java))
            } catch (e: IllegalStateException) {
                return
            }
        }

        /** Ends it once the conversation is over, as [ChatService.stop] does. */
        public fun stop(context: Context) {
            try {
                val _ = context.startService(Intent(context, TalkService::class.java).setAction(ACTION_DONE))
            } catch (_: IllegalStateException) {
                return
            }
        }
    }
}
