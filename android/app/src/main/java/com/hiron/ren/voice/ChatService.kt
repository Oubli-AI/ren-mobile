package com.hiron.ren.voice

import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.hiron.ren.MainActivity
import com.hiron.ren.R
import com.hiron.ren.core.ren
import com.hiron.ren.service.Notifications

/**
 * Keeps an active text conversation connected while another app is in front or the screen is off (`RenRuntime` starts
 * and stops it as turns run), using Android's `remoteMessaging` foreground service type so the OS does not freeze the
 * SSE stream mid-reply. Its notification's Stop cancels the turn.
 */
public class ChatService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) ren.agent.stop()
        if (intent?.action != null) {
            stopSelf(startId)
            return START_NOT_STICKY
        }
        val open = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE,
        )
        val stop = PendingIntent.getService(
            this,
            1,
            Intent(this, ChatService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_IMMUTABLE,
        )
        val notification = NotificationCompat.Builder(this, Notifications.SERVER)
            .setSmallIcon(R.drawable.ic_oubli)
            .setColor(getColor(R.color.ren_mark))
            .setContentTitle("Oubli is working")
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setContentIntent(open)
            .addAction(0, "Stop", stop)
            .build()
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_REMOTE_MESSAGING
        } else {
            0
        }
        try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, type)
        } catch (_: SecurityException) {
            stopSelf()
        }
        return START_NOT_STICKY
    }

    public companion object {
        private const val NOTIFICATION_ID = 993
        private const val ACTION_STOP = "com.hiron.ren.action.STOP_CHAT"
        private const val ACTION_DONE = "com.hiron.ren.action.CHAT_DONE"

        /** Starts holding the active text stream, unless Android refuses a foreground service right now. */
        public fun start(context: Context) {
            try {
                ContextCompat.startForegroundService(context, Intent(context, ChatService::class.java))
            } catch (_: IllegalStateException) {
                return
            }
        }

        /**
         * Ends it the way WorkManager ends its own foreground service: with a request it gets after the one that started it, since
         * Android closes an app that takes a service down before it came to the foreground. It stops by that request's number, so
         * one for a newer turn keeps it (https://developer.android.com/develop/background-work/services#Stopping).
         */
        public fun stop(context: Context) {
            try {
                val _ = context.startService(Intent(context, ChatService::class.java).setAction(ACTION_DONE))
            } catch (_: IllegalStateException) {
                // Android refused to start it in the first place.
                return
            }
        }
    }
}
