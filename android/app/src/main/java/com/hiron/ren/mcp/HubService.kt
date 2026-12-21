package com.hiron.ren.mcp

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleService
import androidx.lifecycle.lifecycleScope
import com.hiron.ren.core.ren
import com.hiron.ren.service.Notifications
import kotlinx.coroutines.launch

/**
 * Keeps the phone attached to Oubli's hub, so the agents and Oubli desktop can use the phone's tools with the app in the
 * background. Its notification says where the link stands.
 *
 * Android 12 and later refuse a foreground service started from the background, so it is started only where Android
 * allows it: from Oubli on screen ([start] in MainActivity), and after a reboot or an update of Oubli ([Starter]). Oubli's
 * process also starts in the background for its accessibility service and notification listener, and starting this
 * there would crash it before either connects.
 */
public class HubService : LifecycleService() {
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        super.onStartCommand(intent, flags, startId)
        try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, Notifications.hub(this, ren.hub.state.value), ServiceInfo.FOREGROUND_SERVICE_TYPE_MANIFEST)
        } catch (_: IllegalStateException) {
            stopSelf()
            return START_NOT_STICKY
        } catch (_: SecurityException) {
            stopSelf()
            return START_NOT_STICKY
        }
        ren.hub.start()
        return START_STICKY
    }

    override fun onCreate() {
        super.onCreate()
        running = true
        lifecycleScope.launch {
            ren.hub.state.collect { Notifications.update(this@HubService, NOTIFICATION_ID, Notifications.hub(this@HubService, it)) }
        }
    }

    override fun onDestroy() {
        running = false
        ren.hub.stop()
        super.onDestroy()
    }

    /** Brings the link back after a reboot (BOOT_COMPLETED) or an update of Oubli (MY_PACKAGE_REPLACED). */
    public class Starter : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            start(context)
        }
    }

    public companion object {
        public const val NOTIFICATION_ID: Int = 996

        @Volatile
        public var running: Boolean = false
            private set

        /** Starts the link. */
        public fun start(context: Context) {
            if (running) {
                context.ren.hub.start()
                return
            }
            try {
                ContextCompat.startForegroundService(context, Intent(context, HubService::class.java))
            } catch (_: IllegalStateException) {
                context.ren.hub.start()
            } catch (_: SecurityException) {
                context.ren.hub.start()
            }
        }
    }
}
