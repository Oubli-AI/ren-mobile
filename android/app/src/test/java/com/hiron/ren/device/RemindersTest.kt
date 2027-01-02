package com.hiron.ren.device

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationManager
import android.content.Intent
import com.hiron.ren.core.ren
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowAlarmManager
import java.io.File
import java.time.Instant

/** The reminders on the phone: kept on disk, listed soonest first, gone once taken off, and rung by Android's alarms. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class RemindersTest {
    @get:Rule
    val folder: TemporaryFolder = TemporaryFolder()

    private lateinit var store: ReminderStore
    private val context = RuntimeEnvironment.getApplication()
    private val reminders by lazy { Reminders(context, store) }
    private val manager = context.getSystemService(AlarmManager::class.java)
    private val alarms get() = shadowOf(manager).scheduledAlarms

    @Before
    fun open() {
        store = ReminderStore(File(folder.root, "reminders.json"))
        ShadowAlarmManager.setCanScheduleExactAlarms(true)
    }

    private fun lunch(): JSONObject = reminders.create("Lunch", "2099-01-01T12:00:00Z")

    @Test
    fun areKeptOnDiskAndListedSoonestFirst() {
        store.put("b", "Call Dana", 2_000)
        store.put("a", "Lunch", 1_000)
        val kept = ReminderStore(File(folder.root, "reminders.json")).all()
        assertEquals(listOf("Lunch", "Call Dana"), List(kept.length()) { kept.getJSONObject(it).getString("text") })
        assertTrue(store.remove("a"))
        assertFalse(store.remove("a"))
        assertNull(store.get("a"))
    }

    @Test
    fun aTimeThatHasPassedIsRefused() {
        val refused = assertThrows(IllegalStateException::class.java) { val _ = reminders.create("Lunch", "2020-01-01T12:00:00Z") }
        assertEquals("That time (${Times.format(1_577_880_000_000L)}) has already passed.", refused.message)
        assertEquals(0, store.all().length())
    }

    @Test
    fun ringAtTheMinuteAlsoWhileThePhoneSleeps() {
        assertFalse(lunch().has("note"))
        val alarm = alarms.single()
        assertEquals(AlarmManager.RTC_WAKEUP, alarm.getType())
        assertEquals(Instant.parse("2099-01-01T12:00:00Z").toEpochMilli(), alarm.triggerAtMs)
        assertEquals(ShadowAlarmManager.WINDOW_EXACT, alarm.windowLengthMs)
        assertTrue(alarm.isAllowWhileIdle)
    }

    @Test
    fun theAgentHearsThatTheyMayBeLateUntilTheUserAllowsThem() {
        ShadowAlarmManager.setCanScheduleExactAlarms(false)
        assertTrue(lunch().getString("note").contains("Alarms & reminders"))
        assertEquals(ShadowAlarmManager.WINDOW_HEURISTIC, alarms.single().windowLengthMs)
        assertTrue(alarms.single().isAllowWhileIdle)

        ShadowAlarmManager.setCanScheduleExactAlarms(true)
        reminders.schedule()
        assertEquals(ShadowAlarmManager.WINDOW_EXACT, alarms.single().windowLengthMs)
    }

    @Test
    fun eachHasItsOwnAlarmWhichGoesWithIt() {
        val lunch = lunch().getString("id")
        val _ = reminders.create("Call Dana", "2099-01-01T13:00:00Z")
        assertEquals(2, alarms.size)
        assertTrue(reminders.remove(lunch))
        assertEquals(Instant.parse("2099-01-01T13:00:00Z").toEpochMilli(), alarms.single().triggerAtMs)
    }

    /** The app's own reminders. The tests' manifest has the libraries' receivers only, so the alarm's broadcast is handed over here. */
    @Test
    fun anAlarmShowsItsReminderAndTakesItOffTheList() {
        shadowOf(context).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        val _ = context.ren.reminders.create("Lunch", "2099-01-01T12:00:00Z")
        shadowOf(manager).fireAlarm(alarms.single())
        ReminderReceiver().onReceive(context, shadowOf(context).broadcastIntents.single { it.identifier != null })
        val shown = context.getSystemService(NotificationManager::class.java).activeNotifications.map { it.notification }
            .filter { it.flags and Notification.FLAG_GROUP_SUMMARY == 0 }
        assertEquals("Lunch", shown.single().extras.getString(Notification.EXTRA_TEXT))
        assertEquals(0, context.ren.reminders.list().getJSONArray("reminders").length())
    }

    @Test
    fun areSetAgainOnceThePhoneRestartedOrTheUserAllowsThem() {
        val _ = context.ren.reminders.create("Lunch", "2099-01-01T12:00:00Z")
        for (action in listOf(Intent.ACTION_BOOT_COMPLETED, AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED)) {
            manager.cancelAll()
            ReminderReceiver().onReceive(context, Intent(action))
            assertEquals(Instant.parse("2099-01-01T12:00:00Z").toEpochMilli(), alarms.single().triggerAtMs)
        }
    }

    @Test
    fun areSetAgainFromWhatIsOnDiskWhenAndroidHasDroppedThem() {
        val _ = lunch()
        manager.cancelAll()
        Reminders(context, ReminderStore(File(folder.root, "reminders.json"))).schedule()
        assertEquals(Instant.parse("2099-01-01T12:00:00Z").toEpochMilli(), alarms.single().triggerAtMs)
    }
}
