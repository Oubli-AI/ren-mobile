package com.hiron.ren.core

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
import android.os.Build
import com.hiron.ren.BuildConfig
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * Oubli's own crash log on the phone, served through the hub as `app_crashes`: the last uncaught crash, saved by
 * Android's crash hook before Android's own handler closes the app, and Android's record of why Oubli's process last
 * closed ([ApplicationExitInfo]), with the system's trace where it keeps one (a freeze).
 */
public object Crashes {
    private const val FILE = "last-crash.txt"

    /** Saves every uncaught crash to the phone, then hands it to Android's own handler as before. */
    public fun record(context: Context) {
        val file = File(context.filesDir, FILE)
        val android = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, error ->
            try {
                file.writeText("${System.currentTimeMillis()} Oubli ${BuildConfig.VERSION_NAME} on ${thread.name}\n${error.stackTraceToString()}")
            } finally {
                android?.uncaughtException(thread, error)
            }
        }
    }

    /** The last crash's full error and Android's records of how Oubli's process closed, newest first. */
    public fun report(context: Context): JSONObject {
        val last = File(context.filesDir, FILE).takeIf { it.exists() }?.readText()
        val exits = JSONArray()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            context.getSystemService(ActivityManager::class.java).getHistoricalProcessExitReasons(context.packageName, 0, 0).forEach { exit ->
                val trace = if (exit.reason == ApplicationExitInfo.REASON_ANR) exit.traceInputStream?.bufferedReader()?.use { it.readText() } else null
                exits.put(JSONObject().put("record", exit.toString()).put("trace", trace ?: JSONObject.NULL))
            }
        }
        return JSONObject().put("version", BuildConfig.VERSION_NAME).put("last_crash", last ?: JSONObject.NULL).put("exits", exits)
    }
}
