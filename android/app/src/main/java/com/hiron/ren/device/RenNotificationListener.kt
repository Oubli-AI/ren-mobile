package com.hiron.ren.device

import android.Manifest
import android.app.Notification
import android.app.RemoteInput
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import androidx.core.app.NotificationCompat
import com.hiron.ren.mcp.HubService
import org.json.JSONArray
import org.json.JSONObject

/**
 * Reads the phone's notifications and replies to them through their own reply actions, which is how Oubli
 * answers texts in any messaging app (SMS, WhatsApp, Signal, ...) without holding that app's account. Each notification
 * goes into [ActivityLog] as it arrives and again when it goes away, and Android connecting the listener starts Oubli's hub
 * link. While it is connected, every location fix the phone gets for any app goes into the log too, from Android's passive
 * provider, which hands over the fixes other apps ask for without asking for any of its own
 * (https://developer.android.com/reference/android/location/LocationManager#PASSIVE_PROVIDER).
 */
public class RenNotificationListener : NotificationListenerService() {
    private val fixes = LocationListener { fix: Location ->
        ActivityLog.add(
            this, "location", fix.time,
            JSONObject().put("latitude", fix.latitude).put("longitude", fix.longitude)
                .put("accuracy_m", if (fix.hasAccuracy()) fix.accuracy.toDouble() else JSONObject.NULL)
                .put("provider", fix.provider ?: JSONObject.NULL).put("at", Times.format(fix.time)),
        )
    }

    override fun onListenerConnected() {
        instance = this
        HubService.startInBackground(this)
        locate()
    }

    /** Starts the passive location log once Location is allowed; asking again changes nothing. */
    private fun locate() {
        val located = listOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
            .any { checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }
        if (located) {
            try {
                getSystemService(LocationManager::class.java)?.requestLocationUpdates(LocationManager.PASSIVE_PROVIDER, 0L, 0f, fixes, mainLooper)
            } catch (_: SecurityException) {
            }
        }
    }

    /** What each notification last said, so an ongoing one (a call, music, navigation) is logged only when it changes. */
    private val said = HashMap<String, String>()

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        if (sbn.packageName == packageName) return
        val whole = record(this, sbn, whole = true) ?: return
        val text = whole.optString("title") + "\n" + whole.optString("text") + "\n" + whole.optJSONArray("messages")
        if (said.put(sbn.key, text) != text) ActivityLog.add(this, "notification", sbn.postTime, whole)
        record(this, sbn)?.let(posted)
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification, rankingMap: RankingMap, reason: Int) {
        if (sbn.packageName == packageName) return
        said.remove(sbn.key)
        val r = record(this, sbn, whole = true) ?: return
        ActivityLog.add(this, "notification_removed", System.currentTimeMillis(), r.put("reason", REMOVED[reason] ?: reason.toString()))
    }

    override fun onListenerDisconnected() {
        if (instance === this) instance = null
        getSystemService(LocationManager::class.java)?.removeUpdates(fixes)
    }

    override fun onDestroy() {
        if (instance === this) instance = null
        super.onDestroy()
    }

    public companion object {
        @Volatile
        private var instance: RenNotificationListener? = null

        /** Why a notification went away (NotificationListenerService.REASON_*); any other reason is given as its number. */
        private val REMOVED = mapOf(
            REASON_CLICK to "opened", REASON_CANCEL to "dismissed", REASON_CANCEL_ALL to "cleared all",
            REASON_APP_CANCEL to "withdrawn by the app", REASON_APP_CANCEL_ALL to "withdrawn by the app",
            REASON_GROUP_SUMMARY_CANCELED to "group cleared", REASON_SNOOZED to "snoozed", REASON_TIMEOUT to "timed out",
            REASON_LISTENER_CANCEL to "dismissed by an app", REASON_PACKAGE_BANNED to "app's notifications turned off",
        )

        public val connected: Boolean get() = instance != null

        /** Starts the location log if Location was allowed after the listener connected. */
        public fun locate() {
            instance?.locate()
        }

        /** Every notification another app posts, as [list] lists it (`PhoneNotification` in Oubli's context-api). */
        @Volatile
        public var posted: (JSONObject) -> Unit = {}

        public fun list(context: Context, app: String?): ToolResult {
            val listener = instance ?: return notConnected()
            val needle = app?.lowercase()
            val rows = JSONArray()
            listener.activeNotifications.orEmpty()
                .filter { it.packageName != context.packageName }
                .sortedByDescending { it.postTime }
                .forEach { sbn ->
                    val r = record(listener, sbn) ?: return@forEach
                    if (needle != null && !r.optString("app").lowercase().contains(needle) && !sbn.packageName.contains(needle)) {
                        return@forEach
                    }
                    if (rows.length() < 40) rows.put(r)
                }
            return ToolResult.ok(JSONObject().put("notifications", rows))
        }

        public fun reply(context: Context, key: String, text: String): ToolResult {
            val listener = instance ?: return notConnected()
            val sbn = listener.activeNotifications.orEmpty().firstOrNull { it.key == key }
                ?: return ToolResult.error("That notification is gone (read or dismissed). List notifications again.")
            val action = replyAction(sbn.notification)
                ?: return ToolResult.error("${appLabel(context, sbn.packageName)} doesn't offer a reply on this notification.")
            val inputs = action.remoteInputs
            val results = Bundle().apply { inputs.filter { it.allowFreeFormInput }.forEach { putCharSequence(it.resultKey, text) } }
            val fill = Intent().addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
            RemoteInput.addResultsToIntent(inputs, fill, results)
            action.actionIntent.send(context, 0, fill)
            return ToolResult.ok(
                JSONObject().put("replied", true).put("app", appLabel(context, sbn.packageName))
                    .put("to", sbn.notification.extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()),
            )
        }

        /**
         * One notification as the tools show it: ongoing ones left out, the text cut at 1,000 characters and the last 6
         * messages. [whole] is how [ActivityLog] keeps it: ongoing ones too (`ongoing`), all the text and every message.
         */
        private fun record(context: Context, sbn: StatusBarNotification, whole: Boolean = false): JSONObject? {
            val n = sbn.notification
            val ongoing = n.flags and Notification.FLAG_ONGOING_EVENT != 0
            if (ongoing && !whole) return null
            if (n.flags and Notification.FLAG_GROUP_SUMMARY != 0) return null
            val extras = n.extras
            val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
            val text = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT))
                ?.toString().orEmpty()
            if (title.isBlank() && text.isBlank()) return null
            val messages = JSONArray()
            NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(n)?.messages?.let { if (whole) it else it.takeLast(6) }?.forEach { m ->
                messages.put(
                    JSONObject().put("from", m.person?.name?.toString() ?: "me").put("text", m.text?.toString().orEmpty())
                        .put("at", Times.format(m.timestamp)),
                )
            }
            return JSONObject()
                .put("key", sbn.key)
                .put("app", appLabel(context, sbn.packageName))
                .put("package", sbn.packageName)
                .put("title", title)
                .put("text", if (whole) text else text.take(1000))
                .put("messages", messages)
                .put("category", n.category ?: JSONObject.NULL)
                .put("at", Times.format(sbn.postTime))
                .put("can_reply", replyAction(n) != null)
                .apply { if (ongoing) put("ongoing", true) }
        }

        private fun replyAction(n: Notification): Notification.Action? =
            n.actions?.firstOrNull { a -> a.remoteInputs?.any { it.allowFreeFormInput } == true }

        private fun appLabel(context: Context, pkg: String): String = try {
            val pm = context.packageManager
            pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
        } catch (e: Exception) {
            pkg
        }

        private fun notConnected() = ToolResult.error(
            "Oubli can't see notifications yet. Ask the user to open Oubli › Settings › What Oubli can use › Notification access " +
                "and turn Oubli on.",
        )
    }
}
