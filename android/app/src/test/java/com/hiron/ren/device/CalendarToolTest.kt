package com.hiron.ren.device

import android.provider.CalendarContract
import com.hiron.ren.testing.Rows
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import java.time.Instant
import java.util.TimeZone

/** The calendar on a phone in Denver: what it asks Android for, and how an event's times read. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class CalendarToolTest {
    private val calendar = CalendarTool(RuntimeEnvironment.getApplication())
    private val events = Robolectric.buildContentProvider(Rows::class.java).create(CalendarContract.AUTHORITY).get()
    private val zone = TimeZone.getDefault()

    @Before
    fun inDenver() = TimeZone.setDefault(TimeZone.getTimeZone("America/Denver"))

    @After
    fun backHome() = TimeZone.setDefault(zone)

    private fun event(title: String, begin: String, end: String, allDay: Int) = mapOf(
        CalendarContract.Instances.EVENT_ID to 1L, CalendarContract.Instances.TITLE to title, CalendarContract.Instances.ALL_DAY to allDay,
        CalendarContract.Instances.BEGIN to Instant.parse(begin).toEpochMilli(), CalendarContract.Instances.END to Instant.parse(end).toEpochMilli(),
    )

    @Test
    fun anAllDayEventIsADateAndATimedOneIsInThePhonesZone() {
        events.rows = {
            listOf(
                event("Holiday", "2026-12-24T00:00:00Z", "2026-12-25T00:00:00Z", allDay = 1),
                event("Dinner", "2026-12-25T01:00:00Z", "2026-12-25T02:00:00Z", allDay = 0),
            )
        }
        val rows = runBlocking { calendar.list(7, null) }.getJSONArray("events")
        assertEquals("2026-12-24", rows.getJSONObject(0).getString("start"))
        assertEquals("2026-12-24T18:00:00-07:00", rows.getJSONObject(1).getString("start"))
    }

    @Test
    fun aQueryGoesToAndroidsCalendarSearch() {
        val before = System.currentTimeMillis()
        val _ = runBlocking { calendar.list(2, "dentist & kids") }
        val asked = events.asked.single()
        assertTrue(asked.toString().startsWith("${CalendarContract.Instances.CONTENT_SEARCH_URI}/"))
        val (begin, end, words) = asked.pathSegments.takeLast(3)
        assertTrue(begin.toLong() >= before)
        assertEquals(2 * 86_400_000L, end.toLong() - begin.toLong())
        assertEquals("dentist & kids", words)
    }

    @Test
    fun anEventEndsAfterItStarts() {
        events.rows = { uri -> if (uri == CalendarContract.Calendars.CONTENT_URI) listOf(mapOf(CalendarContract.Calendars._ID to 3L)) else emptyList() }
        val refused = assertThrows(IllegalArgumentException::class.java) {
            runBlocking { val _ = calendar.create("Call", "2026-12-24T15:00", "2026-12-24T14:00", null, null) }
        }
        assertEquals("The event ends before it starts.", refused.message)
        val made = runBlocking { calendar.create("Call", "2026-12-24T15:00", "2026-12-24T15:30", null, null) }
        assertEquals("2026-12-24T15:30:00-07:00", made.getString("end"))
        assertEquals(3L, events.saved.single().second.getAsLong(CalendarContract.Events.CALENDAR_ID))
    }
}
