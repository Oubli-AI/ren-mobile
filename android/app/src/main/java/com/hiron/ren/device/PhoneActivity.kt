package com.hiron.ren.device

import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.LocationManager
import android.os.Build
import android.os.SystemClock
import android.provider.MediaStore
import androidx.core.content.ContextCompat
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import kotlin.coroutines.resume

/**
 * Everything on the phone since a moment, for the server's Context Agent (`activity_since`): what [ActivityLog] kept
 * (notifications, taps, typing), each app the user had on screen and when ([AppUsage.spans]), calls, texts, new photos,
 * where the phone is and the step count. [userId] is the Oubli account signed in on the phone, so the server knows whose
 * Context Agent reads it. Each part needs its own Android permission, and the answer names the ones not granted.
 */
public class PhoneActivity(private val context: Context, private val userId: () -> String) {
    public suspend fun since(since: Long): ToolResult = withContext(Dispatchers.IO) {
        val until = System.currentTimeMillis()
        val logged = ActivityLog.since(context, since).filter { it.optLong("t") <= until }
        fun of(vararg kinds: String) = JSONArray(logged.filter { it.optString("kind") in kinds })
        val messaging = Messaging(context)
        val usage = AppUsage(context)
        val missing = JSONArray()
        if (!RenNotificationListener.connected) missing.put("Notification access")
        if (!ScreenOperator.connected) missing.put("App operator (taps and typing)")
        if (!usage.allowed()) missing.put("App usage")
        PERMISSIONS.forEach { (name, permission) -> if (!granted(permission)) missing.put(name) }
        ToolResult.ok(
            JSONObject()
                .put("user_id", userId())
                .put("since", since).put("until", until)
                .put("notifications", of("notification"))
                .put("actions", of("tap", "typing"))
                .put("apps", JSONArray(usage.spans(since, until)))
                .put("calls", messaging.calls(ROWS, since))
                .put("sms", messaging.texts(null, ROWS, since))
                .put("photos", photoRows(since))
                .put("location", whereabouts() ?: JSONObject.NULL)
                .put("steps", stepCount() ?: JSONObject.NULL)
                .put("not_allowed", missing),
        )
    }

    /** The phone's last known location from each of Android's location providers, the newest one. */
    public fun location(): ToolResult = whereabouts()?.let { ToolResult.ok(it) }
        ?: ToolResult.error("The phone has no location to give: Location may be off, or Oubli isn't allowed it all the time (Settings › What Oubli can use).")

    /** Photos added to the phone since [since] (epoch ms), newest first. */
    public suspend fun photos(since: Long): ToolResult = withContext(Dispatchers.IO) { ToolResult.ok(JSONObject().put("photos", photoRows(since))) }

    /** Steps since the phone last restarted. */
    public suspend fun steps(): ToolResult = stepCount()?.let { ToolResult.ok(it) }
        ?: ToolResult.error("This phone has no step counter, or Oubli isn't allowed Physical activity (Settings › What Oubli can use).")

    private fun whereabouts(): JSONObject? {
        if (!granted(Manifest.permission.ACCESS_COARSE_LOCATION) && !granted(Manifest.permission.ACCESS_FINE_LOCATION)) return null
        val manager = context.getSystemService(LocationManager::class.java) ?: return null
        val newest = try {
            manager.allProviders.mapNotNull { manager.getLastKnownLocation(it) }.maxByOrNull { it.time }
        } catch (_: SecurityException) {
            null
        } ?: return null
        return JSONObject()
            .put("latitude", newest.latitude).put("longitude", newest.longitude)
            .put("accuracy_m", if (newest.hasAccuracy()) newest.accuracy.toDouble() else JSONObject.NULL)
            .put("provider", newest.provider ?: JSONObject.NULL)
            .put("at", Times.format(newest.time))
    }

    private fun photoRows(since: Long): JSONArray {
        val rows = JSONArray()
        if (!granted(PHOTOS)) return rows
        context.contentResolver.query(
            MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
            arrayOf(
                MediaStore.Images.Media._ID, MediaStore.Images.Media.DISPLAY_NAME, MediaStore.Images.Media.DATE_TAKEN,
                MediaStore.Images.Media.DATE_ADDED, MediaStore.Images.Media.BUCKET_DISPLAY_NAME, MediaStore.Images.Media.MIME_TYPE,
                MediaStore.Images.Media.WIDTH, MediaStore.Images.Media.HEIGHT, MediaStore.Images.Media.SIZE,
            ),
            "${MediaStore.Images.Media.DATE_ADDED} > ?", arrayOf((since / 1000).toString()), "${MediaStore.Images.Media.DATE_ADDED} DESC",
        )?.use { c ->
            while (c.moveToNext()) {
                rows.put(
                    JSONObject()
                        .put("uri", ContentUris.withAppendedId(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, c.getLong(0)).toString())
                        .put("name", c.getString(1).orEmpty())
                        .put("taken", if (c.isNull(2)) JSONObject.NULL else Times.format(c.getLong(2)))
                        .put("added", Times.format(c.getLong(3) * 1000))
                        .put("album", c.getString(4) ?: JSONObject.NULL)
                        .put("type", c.getString(5) ?: JSONObject.NULL)
                        .put("width", c.getInt(6)).put("height", c.getInt(7)).put("bytes", c.getLong(8)),
                )
            }
        }
        return rows
    }

    /**
     * The step counter: steps since the phone last restarted. It is an on-change sensor, which reports its value as soon
     * as it is turned on (https://source.android.com/docs/core/interaction/sensors/report-modes), so the first reading is
     * the current count.
     */
    private suspend fun stepCount(): JSONObject? {
        if (!granted(Manifest.permission.ACTIVITY_RECOGNITION)) return null
        val sensors = context.getSystemService(SensorManager::class.java) ?: return null
        val counter = sensors.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) ?: return null
        val steps = suspendCancellableCoroutine { done ->
            val listener = object : SensorEventListener {
                override fun onSensorChanged(event: SensorEvent) {
                    sensors.unregisterListener(this)
                    if (done.isActive) done.resume(event.values[0].toLong())
                }

                override fun onAccuracyChanged(sensor: Sensor, accuracy: Int): Unit = Unit
            }
            done.invokeOnCancellation { sensors.unregisterListener(listener) }
            sensors.registerListener(listener, counter, SensorManager.SENSOR_DELAY_NORMAL)
        }
        val booted = System.currentTimeMillis() - SystemClock.elapsedRealtime()
        return JSONObject().put("steps_since_restart", steps).put("restarted", Times.format(booted))
    }

    private fun granted(permission: String) = ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

    public companion object {
        /** Texts and calls in one answer, the most [Messaging] gives at once. */
        private const val ROWS = 100

        /** Reading photos: READ_MEDIA_IMAGES from Android 13, READ_EXTERNAL_STORAGE before. */
        public val PHOTOS: String =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) Manifest.permission.READ_MEDIA_IMAGES else Manifest.permission.READ_EXTERNAL_STORAGE

        private val PERMISSIONS = listOf(
            "Texts" to Manifest.permission.READ_SMS, "Phone (calls)" to Manifest.permission.READ_CALL_LOG,
            "Photos" to PHOTOS, "Location" to Manifest.permission.ACCESS_FINE_LOCATION,
            "Location all the time" to Manifest.permission.ACCESS_BACKGROUND_LOCATION,
            "Physical activity" to Manifest.permission.ACTIVITY_RECOGNITION,
        )
    }
}
