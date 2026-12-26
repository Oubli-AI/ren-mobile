package com.hiron.ren.device

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Process
import com.hiron.ren.browser.AppUse
import org.json.JSONObject

/**
 * Which apps the user had on screen and for how long, from Android's usage access (Settings › What Oubli can use › App
 * usage): the foreground spans in [UsageStatsManager]'s events, and what happened to the phone itself ([device]).
 */
public class AppUsage(private val context: Context) {
    /** Whether the user gave Oubli usage access. */
    public fun allowed(): Boolean {
        val ops = context.getSystemService(AppOpsManager::class.java) ?: return false
        return ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName) == AppOpsManager.MODE_ALLOWED
    }

    /** The apps used between [since] and [until], longest first, each for at least a minute, leaving out Oubli and the home screen; empty without access. */
    public fun between(since: Long, until: Long): List<AppUse> {
        if (!allowed()) return emptyList()
        val manager = context.getSystemService(UsageStatsManager::class.java) ?: return emptyList()
        val skip = setOfNotNull(context.packageName, home())
        val events = manager.queryEvents(since, until)
        val event = UsageEvents.Event()
        val opened = HashMap<String, Long>()
        val spent = HashMap<String, Long>()
        while (events.getNextEvent(event)) {
            val pkg = event.packageName ?: continue
            if (pkg in skip) continue
            when (event.eventType) {
                UsageEvents.Event.ACTIVITY_RESUMED -> opened.putIfAbsent(pkg, event.timeStamp)
                UsageEvents.Event.ACTIVITY_PAUSED, UsageEvents.Event.ACTIVITY_STOPPED ->
                    opened.remove(pkg)?.let { start -> spent[pkg] = (spent[pkg] ?: 0L) + (event.timeStamp - start) }
            }
        }
        // An app still on screen when the window ends counts up to its end.
        opened.forEach { (pkg, start) -> spent[pkg] = (spent[pkg] ?: 0L) + (until - start) }
        return spent.mapNotNull { (pkg, ms) -> (ms / 60_000L).toInt().takeIf { it >= 1 }?.let { AppUse(label(pkg), it) } }
            .sortedByDescending { it.minutes }
    }

    /**
     * Each time an app was on screen between [since] and [until], oldest first, however short, Oubli and the home screen
     * included: the app, its package,
     * and when it came up and went away (an app still on screen at [until] shows `until` as its end).
     */
    public fun spans(since: Long, until: Long): List<JSONObject> {
        if (!allowed()) return emptyList()
        val manager = context.getSystemService(UsageStatsManager::class.java) ?: return emptyList()
        val events = manager.queryEvents(since, until)
        val event = UsageEvents.Event()
        val opened = HashMap<String, Long>()
        val spans = mutableListOf<Triple<String, Long, Long>>()
        while (events.getNextEvent(event)) {
            val pkg = event.packageName ?: continue
            when (event.eventType) {
                UsageEvents.Event.ACTIVITY_RESUMED -> opened.putIfAbsent(pkg, event.timeStamp)
                UsageEvents.Event.ACTIVITY_PAUSED, UsageEvents.Event.ACTIVITY_STOPPED ->
                    opened.remove(pkg)?.let { start -> spans += Triple(pkg, start, event.timeStamp) }
            }
        }
        opened.forEach { (pkg, start) -> spans += Triple(pkg, start, until) }
        return spans.sortedBy { it.second }.map { (pkg, start, end) ->
            JSONObject().put("app", label(pkg)).put("package", pkg).put("from", Times.format(start)).put("to", Times.format(end))
                .put("seconds", (end - start) / 1000)
        }
    }

    /**
     * What happened to the phone itself between [since] and [until], oldest first: the screen turning on and off, the
     * phone locking and unlocking, and shutting down and starting up, as Android's usage events record them
     * (https://developer.android.com/reference/android/app/usage/UsageEvents.Event).
     */
    public fun device(since: Long, until: Long): List<JSONObject> {
        if (!allowed()) return emptyList()
        val manager = context.getSystemService(UsageStatsManager::class.java) ?: return emptyList()
        val events = manager.queryEvents(since, until)
        val event = UsageEvents.Event()
        val rows = mutableListOf<JSONObject>()
        while (events.getNextEvent(event)) {
            val what = DEVICE[event.eventType] ?: continue
            rows += JSONObject().put("event", what).put("at", Times.format(event.timeStamp))
        }
        return rows
    }

    private fun label(pkg: String): String = runCatching {
        val pm = context.packageManager
        pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
    }.getOrDefault(pkg)

    private fun home(): String? = context.packageManager
        .resolveActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY)
        ?.activityInfo?.packageName

    private companion object {
        val DEVICE = mapOf(
            UsageEvents.Event.SCREEN_INTERACTIVE to "screen on", UsageEvents.Event.SCREEN_NON_INTERACTIVE to "screen off",
            UsageEvents.Event.KEYGUARD_SHOWN to "locked", UsageEvents.Event.KEYGUARD_HIDDEN to "unlocked",
            UsageEvents.Event.DEVICE_SHUTDOWN to "shut down", UsageEvents.Event.DEVICE_STARTUP to "started up",
        )
    }
}
