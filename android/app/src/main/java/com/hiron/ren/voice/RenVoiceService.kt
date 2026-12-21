package com.hiron.ren.voice

import android.Manifest
import android.app.Notification
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Bundle
import android.service.voice.VoiceInteractionService
import android.service.voice.VoiceInteractionSession
import android.service.voice.VoiceInteractionSessionService
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleService
import androidx.lifecycle.lifecycleScope
import com.hiron.ren.R
import com.hiron.ren.core.RenRuntime
import com.hiron.ren.core.ren
import com.hiron.ren.service.Notifications
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Oubli as the phone's digital assistant. Android binds it while Oubli holds the assistant role, and long-press
 * Home, the power button or the assist gesture then opens a [RenSession] over whatever app is showing.
 */
public class RenVoiceService : VoiceInteractionService() {
    override fun onReady() {
        super.onReady()
        // The overlay never reads the screen, so Android need not capture its text or a screenshot for Oubli.
        setDisabledShowContext(VoiceInteractionSession.SHOW_WITH_ASSIST or VoiceInteractionSession.SHOW_WITH_SCREENSHOT)
        active = this
    }

    override fun onShutdown() {
        if (active === this) active = null
        super.onShutdown()
    }

    public companion object {
        /** Opens the app to ask for the microphone the overlay listens with. */
        public const val ACTION_ALLOW_MIC: String = "com.hiron.ren.action.ALLOW_MIC"

        /** The service Android has bound while Oubli is the phone's assistant. */
        @Volatile
        private var active: RenVoiceService? = null

        /** Asks for the phone to be unlocked (with the fingerprint or whatever unlocks it) before Oubli talks. */
        public const val ACTION_UNLOCK: String = "com.hiron.ren.action.UNLOCK"

        /** Says the overlay was opened by "Hey Oubli", which on a locked phone asks for unlocking first. */
        internal const val HEY_REN: String = "hey_ren"

        /** Opens the overlay as long-press Home does (`VoiceInteractionService.showSession`), while Oubli is the assistant. */
        internal fun show(heyRen: Boolean) {
            active?.showSession(Bundle().apply { putBoolean(HEY_REN, heyRen) }, 0)
        }
    }
}

/** Hosts the overlay sessions Android starts for [RenVoiceService]. */
public class RenSessionService : VoiceInteractionSessionService() {
    override fun onNewSession(args: Bundle?): VoiceInteractionSession = RenSession(this)
}

/**
 * Holds the microphone for as long as a voice conversation is on, or while Oubli listens for "Hey Oubli" ([RenRuntime.mic]
 * starts and stops it), so the conversation carries on with the screen off, the overlay closed or another app in front.
 * Android lets an app capture audio in the background only from a foreground service of type microphone, created while
 * the app is visible or by the app that provides the `VoiceInteractionService`. Listening pauses for a conversation,
 * which uses the microphone itself, and comes back after; "Hey Oubli" opens the overlay as long-press Home does. Its
 * notification's End ends the conversation, and Turn off stops "Hey Oubli".
 */
public class TalkService : LifecycleService() {
    private var following = false

    override fun onCreate() {
        super.onCreate()
        running = true
    }

    override fun onDestroy() {
        running = false
        super.onDestroy()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        super.onStartCommand(intent, flags, startId)
        when (intent?.action) {
            ACTION_END -> {
                ren.agent.stop()
                return START_NOT_STICKY
            }
            ACTION_HEY_REN_OFF -> {
                ren.heyRen(false)
                return START_NOT_STICKY
            }
        }
        try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification(ren.mic.value), ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
        } catch (e: SecurityException) {
            stopSelf()
            return START_NOT_STICKY
        }
        if (!following) {
            following = true
            lifecycleScope.launch {
                ren.mic.collectLatest { mic ->
                    if (mic == RenRuntime.Mic.Off) return@collectLatest
                    NotificationManagerCompat.from(this@TalkService).let { manager ->
                        if (manager.areNotificationsEnabled()) manager.notify(NOTIFICATION_ID, notification(mic))
                    }
                    if (mic == RenRuntime.Mic.Listen) listen()
                }
            }
        }
        return START_NOT_STICKY
    }

    /** Listens for "Hey Oubli" until the microphone is wanted for something else. */
    private suspend fun listen() {
        val heyRen = ren.heyRen
        if (!heyRen.ready) return
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return
        withContext(Dispatchers.IO) {
            heyRen.ear().use { ear -> ear.listen(active = { isActive }) { RenVoiceService.show(heyRen = true) } }
        }
    }

    private fun notification(mic: RenRuntime.Mic): Notification {
        val builder = NotificationCompat.Builder(this, Notifications.SERVER)
            .setSmallIcon(R.drawable.ic_oubli)
            .setColor(getColor(R.color.ren_mark))
            .setOngoing(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
        return if (mic == RenRuntime.Mic.Listen) {
            val off = PendingIntent.getService(this, 1, Intent(this, TalkService::class.java).setAction(ACTION_HEY_REN_OFF), PendingIntent.FLAG_IMMUTABLE)
            builder.setContentTitle("Listening for “Hey Oubli”").addAction(0, "Turn off", off).build()
        } else {
            val end = PendingIntent.getService(this, 0, Intent(this, TalkService::class.java).setAction(ACTION_END), PendingIntent.FLAG_IMMUTABLE)
            builder.setContentTitle("Talking with Oubli").addAction(0, "End", end).build()
        }
    }

    public companion object {
        private const val NOTIFICATION_ID = 994
        private const val ACTION_END = "com.hiron.ren.action.END_TALK"
        private const val ACTION_HEY_REN_OFF = "com.hiron.ren.action.HEY_REN_OFF"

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

        public fun stop(context: Context) {
            context.stopService(Intent(context, TalkService::class.java))
        }
    }
}
