package com.hiron.ren.device

import android.content.Context
import org.json.JSONObject
import java.io.File

/**
 * Oubli's own record of what happened on the phone as it happened, kept on disk so it outlives the app's process: every
 * notification another app posts and takes away, every tap, bit of typing and screen in any app (never in a password
 * field) and every location fix. Android keeps no history of these (the NotificationListenerService,
 * AccessibilityService and LocationManager references only hand them over as they happen), so this is the one place the
 * server's Context Agent can read them back ([since], the `activity_since` tool).
 *
 * One JSON object a line, each with `t`, when it happened in epoch ms, and `kind`.
 */
public object ActivityLog {
    private const val FILE = "activity-log.jsonl"

    /** Adds one entry of [kind] at [at]. */
    public fun add(context: Context, kind: String, at: Long, entry: JSONObject) {
        synchronized(this) {
            file(context).appendText(JSONObject(entry.toString()).put("kind", kind).put("t", at).toString() + "\n")
        }
    }

    /**
     * Every entry after [since] (epoch ms), oldest first. Whoever asks for what came after [since] has everything up to
     * it, so the entries up to [since] are taken off the disk. Typing comes as Android reports it, the whole field after
     * each change, so a run of typing in one app keeps only its last text.
     */
    public fun since(context: Context, since: Long): List<JSONObject> = synchronized(this) {
        val file = file(context)
        if (!file.exists()) return emptyList()
        val kept = file.readLines().filter { it.isNotBlank() }.mapNotNull { runCatching { JSONObject(it) }.getOrNull() }
            .filter { it.optLong("t") > since }
        file.writeText(kept.joinToString("") { "$it\n" })
        kept.filterIndexed { i, entry ->
            val next = kept.getOrNull(i + 1)
            !(entry.optString("kind") == "typing" && next != null && next.optString("kind") == "typing" &&
                next.optString("package") == entry.optString("package"))
        }
    }

    private fun file(context: Context) = File(context.filesDir, FILE)
}
