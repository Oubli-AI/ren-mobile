package com.hiron.ren.device

import android.Manifest
import android.content.ComponentName
import android.content.Intent
import android.content.IntentFilter
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.io.File

/** What a phone tool answers when it can't run, and how it opens an app. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class DeviceToolsTest {
    private val context = RuntimeEnvironment.getApplication()
    private var visible = false
    private val tools = DeviceTools(context, Reminders(context, ReminderStore(File(context.filesDir, "test-reminders.json"))), { "" }, { visible })

    private fun run(tool: String, vararg input: Pair<String, String>): JSONObject =
        runBlocking { tools.run(tool, JSONObject().apply { input.forEach { (key, value) -> put(key, value) } }) }

    @Test
    fun saysWhatTheUserHasToAllowAndWhatIsMissing() {
        val refused = assertThrows(IllegalStateException::class.java) { val _ = run("sms_send", "to" to "801-555-0100", "body" to "Hi") }
        assertEquals(
            "Oubli doesn't have permission for this on the phone (SEND_SMS). Ask the user to open Oubli › Settings › What Oubli can use and allow it.",
            refused.message,
        )
        shadowOf(context).grantPermissions(Manifest.permission.SEND_SMS)
        assertEquals("Missing required input \"body\".", assertThrows(IllegalArgumentException::class.java) { val _ = run("sms_send", "to" to "801-555-0100", "body" to " ") }.message)
    }

    @Test
    fun anAppOpensFromOublisScreenAndAsksFirstFromBehindIt() {
        val shop = ComponentName("com.shop", "com.shop.Main")
        val launcher = IntentFilter(Intent.ACTION_MAIN).apply { addCategory(Intent.CATEGORY_LAUNCHER) }
        val _ = shadowOf(context.packageManager).addActivityIfNotPresent(shop)
        shadowOf(context.packageManager).addIntentFilterForActivity(shop, launcher)

        assertEquals("notification", run("app_open", "app" to "com.shop").getString("opened"))
        assertNull(shadowOf(context).nextStartedActivity)
        visible = true
        assertEquals("opened", run("app_open", "app" to "com.shop").getString("opened"))
        assertEquals(shop, shadowOf(context).nextStartedActivity.component)
        assertTrue(assertThrows(IllegalStateException::class.java) { val _ = run("app_open", "app" to "Nowhere") }.message.orEmpty().startsWith("No installed app matches"))
    }
}
