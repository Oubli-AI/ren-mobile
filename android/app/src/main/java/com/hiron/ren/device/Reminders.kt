package com.hiron.ren.device

import android.content.Context
import android.util.AtomicFile
import androidx.core.util.readText
import androidx.core.util.writeText
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.hiron.ren.core.ren
import com.hiron.ren.service.Notifications
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileNotFoundException
import java.time.Instant
import java.time.temporal.ChronoUnit
import java.util.UUID
import java.util.concurrent.TimeUnit

/** Reminders the user (through Oubli) sets on the phone, delivered by WorkManager even after a reboot. */
public class Reminders(private val context: Context, private val store: ReminderStore) {

    public fun create(text: String, at: String): JSONObject {
        val due = Times.parse(at)
        val now = Instant.now()
        // A time given to the minute hasn't passed until that minute has.
        check(due >= now.truncatedTo(ChronoUnit.MINUTES).toEpochMilli()) { "That time (${Times.format(due)}) has already passed." }
        val id = UUID.randomUUID().toString().take(8)
        store.put(id, text, due)
        WorkManager.getInstance(context).enqueueUniqueWork(
            work(id),
            ExistingWorkPolicy.REPLACE,
            OneTimeWorkRequestBuilder<ReminderWorker>()
                .setInitialDelay((due - now.toEpochMilli()).coerceAtLeast(0), TimeUnit.MILLISECONDS)
                .setInputData(workDataOf(ReminderWorker.ID to id))
                .addTag(TAG)
                .build(),
        )
        return JSONObject().put("id", id).put("text", text).put("at", Times.format(due))
    }

    public fun list(): JSONObject = JSONObject().put("reminders", store.all())

    public fun cancel(id: String): JSONObject {
        check(remove(id)) { "No reminder with id $id." }
        return JSONObject().put("cancelled", id)
    }

    /** Takes the reminder [id] off the phone; false when there is none, such as one that has just been shown. */
    public fun remove(id: String): Boolean {
        WorkManager.getInstance(context).cancelUniqueWork(work(id))
        return store.remove(id)
    }

    /** Shows the reminder [id], whose time has come, unless it was cancelled. */
    internal fun show(id: String) {
        val reminder = store.get(id) ?: return
        Notifications.reminder(context, id, reminder.getString("text"))
        val _ = store.remove(id)
    }

    public companion object {
        public const val TAG: String = "ren-reminder"
        public fun work(id: String): String = "reminder-$id"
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

    private fun load(): JSONObject = try {
        JSONObject(file.readText())
    } catch (_: FileNotFoundException) {
        JSONObject()
    }

    private fun save(o: JSONObject): Unit = file.writeText(o.toString())
}

public class ReminderWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        applicationContext.ren.reminders.show(requireNotNull(inputData.getString(ID)))
        return Result.success()
    }

    public companion object {
        public const val ID: String = "id"
    }
}

public const val ReminderStoreFile: String = "reminders.json"
