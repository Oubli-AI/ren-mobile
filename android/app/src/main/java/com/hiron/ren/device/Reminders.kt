package com.hiron.ren.device

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.AtomicFile
import androidx.core.app.AlarmManagerCompat
import androidx.core.util.readText
import androidx.core.util.writeText
import com.hiron.ren.core.ren
import com.hiron.ren.service.Notifications
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileNotFoundException
import java.time.Instant
import java.time.temporal.ChronoUnit
import java.util.UUID

/**
 * Reminders the user (through Oubli) sets on the phone, rung by Android's alarms
 * (https://developer.android.com/develop/background-work/services/alarms): on time, also while the phone sleeps, once the
 * user allows Oubli "Alarms & reminders"; up to an hour late without it.
 */
public class Reminders(private val context: Context, private val store: ReminderStore) {
    private val alarms = context.getSystemService(AlarmManager::class.java)

    public fun create(text: String, at: String): JSONObject {
        val due = Times.parse(at)
        val now = Instant.now()
        // A time given to the minute hasn't passed until that minute has.
        check(due >= now.truncatedTo(ChronoUnit.MINUTES).toEpochMilli()) { "That time (${Times.format(due)}) has already passed." }
        val id = UUID.randomUUID().toString().take(8)
        store.put(id, text, due)
        setAlarm(id, due)
        return JSONObject().put("id", id).put("text", text).put("at", Times.format(due)).apply {
            if (!AlarmManagerCompat.canScheduleExactAlarms(alarms)) put("note", LATE)
        }
    }

    /** Sets every pending reminder's alarm, where Android has dropped it or may now ring it on time. */
    public fun schedule(): Unit = store.times().forEach(::setAlarm)

    public fun list(): JSONObject = JSONObject().put("reminders", store.all())

    public fun cancel(id: String): JSONObject {
        check(remove(id)) { "No reminder with id $id." }
        return JSONObject().put("cancelled", id)
    }

    /** Takes the reminder [id] off the phone; false when there is none, such as one that has just been shown. */
    public fun remove(id: String): Boolean {
        alarms.cancel(alarm(id))
        return store.remove(id)
    }

    /** Shows the reminder [id], whose time has come, unless it was cancelled. */
    internal fun show(id: String) {
        val reminder = store.get(id) ?: return
        Notifications.reminder(context, id, reminder.getString("text"))
        val _ = store.remove(id)
    }

    private fun setAlarm(id: String, at: Long) {
        if (AlarmManagerCompat.canScheduleExactAlarms(alarms)) {
            alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm(id))
        } else {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm(id))
        }
    }

    /** The reminder [id]'s alarm; Android tells it from the others by the intent's identifier. */
    private fun alarm(id: String): PendingIntent =
        PendingIntent.getBroadcast(context, 0, Intent(context, ReminderReceiver::class.java).setIdentifier(id), PendingIntent.FLAG_IMMUTABLE)

    private companion object {
        const val LATE = "Android may show it up to an hour late. To have reminders on time, ask the user to open " +
            "Oubli › Settings › What Oubli can use › Alarms & reminders and allow it."
    }
}

/** Pending reminders, persisted as one JSON file, which only one store may have open ([AtomicFile] holds no lock). */
public class ReminderStore(file: File) {
    private val file = AtomicFile(file)

    @Synchronized
    public fun put(id: String, text: String, at: Long): Unit = save(load().put(id, JSONObject().put("text", text).put("at", at)))

    @Synchronized
    public fun get(id: String): JSONObject? = load().optJSONObject(id)

    @Synchronized
    public fun remove(id: String): Boolean {
        val all = load()
        if (!all.has(id)) return false
        all.remove(id)
        save(all)
        return true
    }

    @Synchronized
    public fun all(): JSONArray {
        val all = load()
        val soonest = all.keys().asSequence().sortedBy { all.getJSONObject(it).getLong("at") }.map { id ->
            val reminder = all.getJSONObject(id)
            JSONObject().put("id", id).put("text", reminder.getString("text")).put("at", Times.format(reminder.getLong("at")))
        }
        return JSONArray(soonest.toList())
    }

    /** When each pending reminder is due, by its id. */
    @Synchronized
    public fun times(): Map<String, Long> {
        val all = load()
        return all.keys().asSequence().associateWith { all.getJSONObject(it).getLong("at") }
    }

    private fun load(): JSONObject = try {
        JSONObject(file.readText())
    } catch (_: FileNotFoundException) {
        JSONObject()
    }

    private fun save(o: JSONObject): Unit = file.writeText(o.toString())
}

/** Shows the reminder whose alarm rings; sets them all again after a restart, or once the user allows alarms on time. */
public class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val reminders = context.ren.reminders
        val id = intent.identifier
        if (id == null) reminders.schedule() else reminders.show(id)
    }
}

public const val ReminderStoreFile: String = "reminders.json"
