package com.hiron.ren.service

import com.hiron.ren.mcp.HubState
import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person
import androidx.core.content.ContextCompat
import com.hiron.ren.MainActivity
import com.hiron.ren.R
import com.hiron.ren.core.ApprovalRequest

/**
 * Oubli's notification channels and the notifications it posts. Each kind is one group whose summary exists only
 * while the group has two or more notifications.
 */
public object Notifications {
    public const val APPROVALS: String = "ren.approvals"
    public const val REMINDERS: String = "ren.reminders"
    public const val ACTIONS: String = "ren.actions"
    public const val SERVER: String = "ren.server"
    public const val ALERTS: String = "ren.alerts"
    public const val APPROVAL_SUMMARY_ID: Int = 999
    public const val ACTION_SUMMARY_ID: Int = 998
    public const val REMINDER_SUMMARY_ID: Int = 997
    public const val ALERT_SUMMARY_ID: Int = 993

    /** The id of the call alert that Answer or Decline clears. */
    public const val ALERT_ID: String = "com.hiron.ren.ALERT_ID"
    private val APPROVAL_IDS = 1000..4999
    private val ACTION_IDS = 5000..8999
    private val REMINDER_IDS = 9000..9999
    private val ALERT_IDS = 10000..10999

    /** The id ranges single notifications hash into; the group summary ids sit outside all of them. */
    internal val CHILD_ID_RANGES: List<IntRange> = listOf(APPROVAL_IDS, ACTION_IDS, REMINDER_IDS, ALERT_IDS)

    /** A group of notifications and its summary. */
    public enum class Group(public val key: String, public val summaryId: Int, public val channel: String) {
        Approvals("ren.group.approvals", APPROVAL_SUMMARY_ID, APPROVALS),
        Reminders("ren.group.reminders", REMINDER_SUMMARY_ID, REMINDERS),
        Actions("ren.group.actions", ACTION_SUMMARY_ID, ACTIONS),
        Alerts("ren.group.alerts", ALERT_SUMMARY_ID, ALERTS);

        public fun title(count: Int): String = when (this) {
            Approvals -> "$count things need your OK"
            Reminders -> "$count reminders"
            Actions -> "$count things ready to open"
            Alerts -> "$count things from Oubli"
        }
    }

    public fun createChannels(context: Context) {
        val manager = context.getSystemService(NotificationManager::class.java) ?: return
        manager.createNotificationChannels(
            listOf(
                NotificationChannel(APPROVALS, "Approvals", NotificationManager.IMPORTANCE_HIGH).apply {
                    description = "Oubli asks before it sends, buys, deletes or changes anything"
                },
                NotificationChannel(REMINDERS, "Reminders", NotificationManager.IMPORTANCE_HIGH),
                NotificationChannel(ACTIONS, "Ready to open", NotificationManager.IMPORTANCE_DEFAULT).apply {
                    description = "Drafts and apps Oubli has ready for you"
                },
                NotificationChannel(SERVER, "Remote tools", NotificationManager.IMPORTANCE_LOW).apply {
                    description = "Shows while the agents can reach this phone over Tailscale"
                },
                NotificationChannel(ALERTS, "From Oubli", NotificationManager.IMPORTANCE_HIGH).apply {
                    description = "What Oubli noticed that needs you, and what you asked Oubli to watch for"
                },
            ),
        )
    }

    /** An approval waiting while Oubli is in the background: tapping it opens the app, where the sheet asks. */
    public fun approval(context: Context, request: ApprovalRequest): Unit = post(
        context, approvalId(request.id),
        NotificationCompat.Builder(context, APPROVALS)
            .setSmallIcon(R.drawable.ic_oubli)
            .setColor(context.getColor(R.color.ren_mark))
            .setContentTitle("Oubli needs your OK: ${request.label}")
            .setContentText(request.details)
            .setStyle(NotificationCompat.BigTextStyle().bigText(request.details))
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setOnlyAlertOnce(true)
            .setContentIntent(openApp(context))
            .setAutoCancel(true),
        Group.Approvals,
    )

    public fun clearApproval(context: Context, id: String): Unit = clearApprovals(context, listOf(id))

    public fun clearApprovals(context: Context, ids: Collection<String>) {
        if (ids.isEmpty()) return
        val manager = NotificationManagerCompat.from(context)
        ids.forEach { manager.cancel(approvalId(it)) }
        refresh(context, Group.Approvals)
    }

    public fun approvalId(id: String): Int = slot(APPROVAL_IDS, id)

    public fun reminder(context: Context, id: String, text: String): Unit = post(
        context, slot(REMINDER_IDS, id),
        NotificationCompat.Builder(context, REMINDERS)
            .setSmallIcon(R.drawable.ic_oubli)
            .setColor(context.getColor(R.color.ren_mark))
            .setContentTitle("Reminder")
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(openApp(context))
            .setAutoCancel(true),
        Group.Reminders,
    )

    public fun action(context: Context, title: String, text: String, intent: Intent) {
        val id = slot(ACTION_IDS, title + text)
        post(
            context, id,
            NotificationCompat.Builder(context, ACTIONS)
                .setSmallIcon(R.drawable.ic_oubli)
                .setColor(context.getColor(R.color.ren_mark))
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(PendingIntent.getActivity(context, id, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
                .setAutoCancel(true),
            Group.Actions,
        )
    }

    /**
     * Something Oubli noticed for the user (`notify_user`). A [crisis] alert carries one-tap Call 988, Text 988 and Chat
     * buttons for the 988 Suicide and Crisis Lifeline (https://988lifeline.org). A [call] rings as an incoming call
     * (https://developer.android.com/develop/ui/views/notifications/call-style): Answer opens Oubli and starts a voice
     * conversation about it with the selected provider; Decline dismisses it.
     */
    public fun alert(context: Context, title: String, text: String, crisis: Boolean, call: Boolean = false) {
        val id = slot(ALERT_IDS, title + text)
        if (call) {
            val ren = Person.Builder().setName("Oubli").setImportant(true).build()
            val answer = Intent(context, MainActivity::class.java).setAction(MainActivity.ANSWER)
                .putExtra(MainActivity.ANSWER, "You called me about this, so tell me now: $title. $text")
                .putExtra(Notifications.ALERT_ID, id)
                .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            val decline = Intent(context, Dismiss::class.java).putExtra(Notifications.ALERT_ID, id)
            val _ = notify(
                context, id,
                NotificationCompat.Builder(context, ALERTS)
                    .setSmallIcon(R.drawable.ic_oubli)
                    .setContentTitle(title)
                    .setContentText(text)
                    .setCategory(NotificationCompat.CATEGORY_CALL)
                    .setPriority(NotificationCompat.PRIORITY_HIGH)
                    .setContentIntent(openApp(context))
                    .setFullScreenIntent(openApp(context), true)
                    .setStyle(
                        NotificationCompat.CallStyle.forIncomingCall(
                            ren,
                            PendingIntent.getBroadcast(context, id, decline, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT),
                            PendingIntent.getActivity(context, id, answer, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT),
                        ),
                    )
                    .addPerson(ren),
            )
            return
        }
        val builder = NotificationCompat.Builder(context, ALERTS)
            .setSmallIcon(R.drawable.ic_oubli)
            .setColor(context.getColor(R.color.ren_mark))
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setContentIntent(openApp(context))
            .setAutoCancel(true)
        if (crisis) {
            builder.setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .addAction(0, "Call 988", link(context, id * 3, Intent(Intent.ACTION_DIAL, Uri.parse("tel:988"))))
                .addAction(0, "Text 988", link(context, id * 3 + 1, Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:988"))))
                .addAction(0, "Chat", link(context, id * 3 + 2, Intent(Intent.ACTION_VIEW, Uri.parse("https://chat.988lifeline.org/"))))
        }
        post(context, id, builder, Group.Alerts)
    }

    /** Decline on a [call] alert: clears it. */
    public class Dismiss : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            NotificationManagerCompat.from(context).cancel(intent.getIntExtra(Notifications.ALERT_ID, 0))
        }
    }

    private fun link(context: Context, code: Int, intent: Intent): PendingIntent = PendingIntent.getActivity(
        context, code, intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    /** The link to Oubli's hub, while Remote tools is on: attached, or what it is waiting for. */
    public fun hub(context: Context, state: HubState): Notification = NotificationCompat.Builder(context, SERVER)
        .setSmallIcon(R.drawable.ic_oubli)
        .setColor(context.getColor(R.color.ren_mark))
        .setContentTitle("Oubli remote tools")
        .setContentText(hubStatus(state))
        .setOngoing(true)
        .setContentIntent(openApp(context))
        .setCategory(NotificationCompat.CATEGORY_SERVICE)
        .build()

    /** Replaces notification [id] with [notification]. */
    public fun update(context: Context, id: Int, notification: Notification) {
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED &&
            android.os.Build.VERSION.SDK_INT >= 33
        ) {
            return
        }
        NotificationManagerCompat.from(context).notify(id, notification)
    }

    /** Posts, updates or cancels [group]'s summary: it exists only while the group has two or more notifications. */
    public fun refresh(context: Context, group: Group) {
        val manager = NotificationManagerCompat.from(context)
        val children = runCatching { manager.activeNotifications }.getOrDefault(emptyList())
            .filter { it.notification.group == group.key && it.id != group.summaryId }
        if (children.size < 2) {
            manager.cancel(group.summaryId)
            return
        }
        val inbox = NotificationCompat.InboxStyle().setBigContentTitle(group.title(children.size))
        children.mapNotNull { it.notification.extras.getCharSequence(Notification.EXTRA_TITLE) }.forEach { inbox.addLine(it) }
        val builder = NotificationCompat.Builder(context, group.channel)
            .setSmallIcon(R.drawable.ic_oubli)
            .setColor(context.getColor(R.color.ren_mark))
            .setContentTitle(group.title(children.size))
            .setStyle(inbox)
            .setGroup(group.key)
            .setGroupSummary(true)
            .setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_CHILDREN)
            .setOnlyAlertOnce(true)
            .setContentIntent(openApp(context))
            .setAutoCancel(true)
        val _ = notify(context, group.summaryId, builder)
    }

    private fun slot(ids: IntRange, key: String): Int = ids.first + key.hashCode().mod(ids.last - ids.first + 1)

    private fun openApp(context: Context): PendingIntent = PendingIntent.getActivity(
        context, 0,
        Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    private fun post(context: Context, id: Int, builder: NotificationCompat.Builder, group: Group) {
        if (!notify(context, id, builder.setGroup(group.key))) return
        refresh(context, group)
    }

    private fun notify(context: Context, id: Int, builder: NotificationCompat.Builder): Boolean {
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED &&
            android.os.Build.VERSION.SDK_INT >= 33
        ) {
            return false
        }
        NotificationManagerCompat.from(context).notify(id, builder.build())
        return true
    }

    /** Where the hub link stands, in plain words. */
    public fun hubStatus(state: HubState): String = when (state) {
        HubState.Off -> "Off"
        HubState.Connecting -> "Connecting to Oubli's hub"
        HubState.Attached -> "Connected: Oubli's agents and Oubli desktop can use this phone"
        is HubState.Retrying -> "Not connected, trying again: ${state.reason}"
    }
}
