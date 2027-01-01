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
        val skip = setOf(context.packageName, home())
        return onScreen(since, until).filter { it.pkg !in skip }.groupBy { it.pkg }
            .map { (pkg, spans) -> AppUse(context.appLabel(pkg), (spans.sumOf { it.end - it.start } / 60_000L).toInt()) }
            .filter { it.minutes >= 1 }
            .sortedByDescending { it.minutes }
    }

    /**
     * Each time an app was on screen between [since] and [until], oldest first, however short, Oubli and the home screen
     * included: the app, its package, and when it came up and went away.
     */
    public fun spans(since: Long, until: Long): List<JSONObject> = onScreen(since, until).sortedBy { it.start }.map {
        JSONObject().put("app", context.appLabel(it.pkg)).put("package", it.pkg)
            .put("from", Times.format(it.start)).put("to", Times.format(it.end)).put("seconds", (it.end - it.start) / 1000)
    }

    /**
     * What happened to the phone itself between [since] and [until], oldest first: the screen turning on and off, the
     * phone locking and unlocking, and shutting down and starting up, as Android's usage events record them
     * (https://developer.android.com/reference/android/app/usage/UsageEvents.Event).
     */
    public fun device(since: Long, until: Long): List<JSONObject> = events(since, until).mapNotNull { event ->
        DEVICE[event.eventType]?.let { JSONObject().put("event", it).put("at", Times.format(event.timeStamp)) }
    }.toList()

    /** One stay of [pkg] on screen, in epoch ms. */
    private class Span(val pkg: String, val start: Long, val end: Long)

    /**
     * The stays on screen, each from an app's first activity moving to the foreground (ACTIVITY_RESUMED) until none of its
     * activities is there, as Android counts them (UsageStats.updateActivity); one still there ends at [until]. An
     * activity stops after it was paused, and one whose app crashed in the foreground stops without
     * (ActivityRecord.setState). What a shutdown cut short is left out: when it closed is unknown
     * (https://developer.android.com/reference/android/app/usage/UsageEvents.Event#DEVICE_SHUTDOWN).
     */
    private fun onScreen(since: Long, until: Long): List<Span> {
        val opened = HashMap<String, Long>()
        val resumed = mutableListOf<Pair<String, String?>>()
        val paused = mutableListOf<Pair<String, String?>>()
        val spans = mutableListOf<Span>()
        for (event in events(since, until)) {
            val pkg = event.packageName
            val activity = pkg to event.className
            when (event.eventType) {
                UsageEvents.Event.ACTIVITY_RESUMED -> { val _ = opened.putIfAbsent(pkg, event.timeStamp); resumed += activity }
                UsageEvents.Event.ACTIVITY_PAUSED -> { resumed -= activity; paused += activity }
                UsageEvents.Event.ACTIVITY_STOPPED -> if (!paused.remove(activity)) resumed -= activity
                UsageEvents.Event.DEVICE_SHUTDOWN -> { opened.clear(); resumed.clear(); paused.clear() }
            }
            if (resumed.none { it.first == pkg }) opened.remove(pkg)?.let { spans += Span(pkg, it, event.timeStamp) }
        }
        return spans + opened.map { (pkg, start) -> Span(pkg, start, until) }
    }

    /** Android's usage events between [since] and [until], oldest first; none without access. */
    private fun events(since: Long, until: Long): Sequence<UsageEvents.Event> {
        if (!allowed()) return emptySequence()
        val events = context.getSystemService(UsageStatsManager::class.java)?.queryEvents(since, until) ?: return emptySequence()
        return generateSequence { UsageEvents.Event().takeIf(events::getNextEvent) }
    }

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
