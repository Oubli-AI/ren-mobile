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

    private fun happened(second: Long, type: Int, app: String = "com.shop") =
        shadowOf(context.getSystemService(UsageStatsManager::class.java))
            .addEvent(EventBuilder.buildEvent().setPackage(app).setTimeStamp(second * 1_000).setEventType(type).build())

    @Test
    fun anAppThatOpensASecondScreenIsStillOnScreen() {
        happened(0, UsageEvents.Event.ACTIVITY_RESUMED)
        happened(60, UsageEvents.Event.ACTIVITY_PAUSED)
        happened(60, UsageEvents.Event.ACTIVITY_RESUMED)
        happened(61, UsageEvents.Event.ACTIVITY_STOPPED)
        happened(600, UsageEvents.Event.ACTIVITY_PAUSED)
        happened(601, UsageEvents.Event.ACTIVITY_STOPPED)
        assertEquals(10, usage.between(0, 700_000).single().minutes)
        assertEquals(listOf(60L, 540L), usage.spans(0, 700_000).map { it.getLong("seconds") })
    }

    @Test
    fun anAppStillOpenCountsUntilNowAndAShutdownEndsTheCount() {
        happened(0, UsageEvents.Event.ACTIVITY_RESUMED, "com.mail")
        happened(300, UsageEvents.Event.DEVICE_SHUTDOWN, "android")
        happened(600, UsageEvents.Event.ACTIVITY_RESUMED)
        assertEquals(listOf("com.shop" to 300L), usage.spans(0, 900_000).map { it.getString("package") to it.getLong("seconds") })
    }
}
