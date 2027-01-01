package com.hiron.ren.device

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.os.Process
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowUsageStatsManager.EventBuilder

/** How long an app was on screen, counted from Android's usage events. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class AppUsageTest {
    private val context = RuntimeEnvironment.getApplication()
    private val usage = AppUsage(context)

    @Before
    fun allow() = shadowOf(context.getSystemService(AppOpsManager::class.java))
        .setMode(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.packageName, AppOpsManager.MODE_ALLOWED)

    private fun happened(second: Long, type: Int, screen: String = "Item", app: String = "com.shop") =
        shadowOf(context.getSystemService(UsageStatsManager::class.java))
            .addEvent(EventBuilder.buildEvent().setPackage(app).setClass(screen).setTimeStamp(second * 1_000).setEventType(type).build())

    private fun seconds(until: Long): List<Long> = usage.spans(0, until * 1_000).map { it.getLong("seconds") }

    /** [first] opens [second] after a minute, and [second] is left nine minutes later. */
    private fun aSecondScreen(first: String, second: String) {
        happened(0, UsageEvents.Event.ACTIVITY_RESUMED, first)
        happened(60, UsageEvents.Event.ACTIVITY_PAUSED, first)
        happened(60, UsageEvents.Event.ACTIVITY_RESUMED, second)
        happened(61, UsageEvents.Event.ACTIVITY_STOPPED, first)
        happened(600, UsageEvents.Event.ACTIVITY_PAUSED, second)
        happened(601, UsageEvents.Event.ACTIVITY_STOPPED, second)
    }

    @Test
    fun anAppThatOpensASecondScreenIsStillOnScreen() {
        aSecondScreen("Shop", "Item")
        assertEquals(10, usage.between(0, 700_000).single().minutes)
        assertEquals(listOf(60L, 540L), seconds(700))
    }

    @Test
    fun aScreenOpenedOverItselfIsStillOnScreen() {
        aSecondScreen("Item", "Item")
        assertEquals(listOf(60L, 540L), seconds(700))
    }

    @Test
    fun twoScreensSideBySideCountOnce() {
        happened(0, UsageEvents.Event.ACTIVITY_RESUMED, "Shop")
        happened(5, UsageEvents.Event.ACTIVITY_RESUMED, "Item")
        happened(10, UsageEvents.Event.ACTIVITY_PAUSED, "Shop")
        happened(20, UsageEvents.Event.ACTIVITY_PAUSED, "Item")
        assertEquals(listOf(20L), seconds(700))
    }

    @Test
    fun anAppThatCrashesIsGoneWithoutAPause() {
        happened(10, UsageEvents.Event.ACTIVITY_RESUMED)
        happened(20, UsageEvents.Event.ACTIVITY_STOPPED)
        assertEquals(listOf(10L), seconds(1_000))
    }

    @Test
    fun aSecondScreenThatCrashesIsGoneToo() {
        happened(0, UsageEvents.Event.ACTIVITY_RESUMED)
        happened(60, UsageEvents.Event.ACTIVITY_PAUSED)
        happened(60, UsageEvents.Event.ACTIVITY_RESUMED)
        happened(61, UsageEvents.Event.ACTIVITY_STOPPED)
        happened(100, UsageEvents.Event.ACTIVITY_STOPPED)
        assertEquals(listOf(60L, 40L), seconds(1_000))
    }

    /** Its crash can't be told from the stop the dialog's pause asks for, so the stay runs until the app is next left. */
    @Test
    fun anAppThatCrashesAfterADialogIsGoneOnceItIsNextLeft() {
        happened(0, UsageEvents.Event.ACTIVITY_RESUMED)
        happened(10, UsageEvents.Event.ACTIVITY_PAUSED)
        happened(12, UsageEvents.Event.ACTIVITY_RESUMED)
        happened(20, UsageEvents.Event.ACTIVITY_STOPPED)
        happened(100, UsageEvents.Event.ACTIVITY_RESUMED)
        happened(160, UsageEvents.Event.ACTIVITY_PAUSED)
        assertEquals(listOf(10L, 148L), seconds(1_000))
    }

    @Test
    fun anAppStillOpenCountsUntilNowAndAShutdownEndsTheCount() {
        happened(0, UsageEvents.Event.ACTIVITY_RESUMED, app = "com.mail")
        happened(300, UsageEvents.Event.DEVICE_SHUTDOWN, app = "android")
        happened(600, UsageEvents.Event.ACTIVITY_RESUMED)
        assertEquals(listOf("com.shop" to 300L), usage.spans(0, 900_000).map { it.getString("package") to it.getLong("seconds") })
    }
}
