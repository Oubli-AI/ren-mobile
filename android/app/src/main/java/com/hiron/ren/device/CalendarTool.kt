package com.hiron.ren.device

import android.content.ContentUris
import android.content.Context
import android.provider.CalendarContract
import androidx.core.content.contentValuesOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.ZoneOffset
import java.util.TimeZone

/** The phone's calendars through [CalendarContract]. */
public class CalendarTool(private val context: Context) {

    /** Events from now on, one under way included, for [days] days; with a [query], those Android's calendar search finds. */
    public suspend fun list(days: Int, query: String?): JSONObject = withContext(Dispatchers.IO) {
        val now = System.currentTimeMillis()
        val uri = (if (query == null) CalendarContract.Instances.CONTENT_URI else CalendarContract.Instances.CONTENT_SEARCH_URI).buildUpon()
        ContentUris.appendId(uri, now)
        ContentUris.appendId(uri, now + days * DAY)
        if (query != null) uri.appendPath(query)
        val rows = JSONArray()
        context.contentResolver.query(
            uri.build(),
            arrayOf(
                CalendarContract.Instances.EVENT_ID,
                CalendarContract.Instances.TITLE,
                CalendarContract.Instances.BEGIN,
                CalendarContract.Instances.END,
                CalendarContract.Instances.EVENT_LOCATION,
                CalendarContract.Instances.ALL_DAY,
                CalendarContract.Instances.CALENDAR_DISPLAY_NAME,
            ),
            null, null, "${CalendarContract.Instances.BEGIN} ASC",
        )?.use { c ->
            while (c.moveToNext()) {
                val allDay = c.getInt(5) == 1
                // An all-day event is kept in UTC whatever the phone's zone, so its times are dates.
                fun time(millis: Long) =
                    if (allDay) Instant.ofEpochMilli(millis).atOffset(ZoneOffset.UTC).toLocalDate().toString() else Times.format(millis)
                rows.put(
                    JSONObject()
                        .put("event_id", c.getLong(0))
                        .put("title", c.getString(1).orEmpty())
                        .put("start", time(c.getLong(2)))
                        .put("end", time(c.getLong(3)))
                        .put("location", c.getString(4).orEmpty())
                        .put("all_day", allDay)
                        .put("calendar", c.getString(6).orEmpty()),
                )
            }
        }
        JSONObject().put("events", rows)
    }

    public suspend fun create(title: String, start: String, end: String?, location: String?, description: String?): JSONObject =
        withContext(Dispatchers.IO) {
            val begin = Times.parse(start)
            val finish = end?.let { Times.parse(it) } ?: (begin + HOUR)
            require(finish > begin) { "The event ends before it starts." }
            val calendarId = checkNotNull(writableCalendar()) { "No writable calendar on this phone. Add a Google account calendar first." }
            val event = contentValuesOf(
                CalendarContract.Events.CALENDAR_ID to calendarId,
                CalendarContract.Events.TITLE to title,
                CalendarContract.Events.DTSTART to begin,
                CalendarContract.Events.DTEND to finish,
                CalendarContract.Events.EVENT_TIMEZONE to TimeZone.getDefault().id,
                CalendarContract.Events.EVENT_LOCATION to location,
                CalendarContract.Events.DESCRIPTION to description,
            )
            val inserted = checkNotNull(context.contentResolver.insert(CalendarContract.Events.CONTENT_URI, event)) { "The calendar refused the event." }
            JSONObject()
                .put("event_id", ContentUris.parseId(inserted))
                .put("title", title)
                .put("start", Times.format(begin))
                .put("end", Times.format(finish))
        }

    private fun writableCalendar(): Long? = context.contentResolver.query(
        CalendarContract.Calendars.CONTENT_URI,
        arrayOf(CalendarContract.Calendars._ID),
        "${CalendarContract.Calendars.VISIBLE} = 1 AND ${CalendarContract.Calendars.CALENDAR_ACCESS_LEVEL} >= ?",
        arrayOf(CalendarContract.Calendars.CAL_ACCESS_CONTRIBUTOR.toString()),
        "${CalendarContract.Calendars.IS_PRIMARY} DESC",
    )?.use { c -> if (c.moveToFirst()) c.getLong(0) else null }

    private companion object {
        const val HOUR = 3_600_000L
        const val DAY = 24 * HOUR
    }
}
