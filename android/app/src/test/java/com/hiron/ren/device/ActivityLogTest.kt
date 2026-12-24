package com.hiron.ren.device

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** The phone's own record for the server's reads: kept on disk, read from a moment on, typing kept at its last text. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class ActivityLogTest {
    private val context get() = RuntimeEnvironment.getApplication()

    private fun typed(app: String, text: String) = JSONObject().put("package", app).put("text", text)

    @Test
    fun readsWhatCameAfterAMomentAndForgetsWhatCameBefore() {
        ActivityLog.add(context, "notification", 100, JSONObject().put("title", "Dana").put("text", "Run at 7?"))
        ActivityLog.add(context, "tap", 200, JSONObject().put("text", "Reply"))
        ActivityLog.add(context, "typing", 300, typed("com.messages", "Su"))
        ActivityLog.add(context, "typing", 310, typed("com.messages", "Sure"))
        ActivityLog.add(context, "typing", 320, typed("com.mail", "Hi"))
        ActivityLog.add(context, "tap", 400, JSONObject().put("text", "Send"))

        val all = ActivityLog.since(context, 0)
        assertEquals(listOf("notification", "tap", "typing", "typing", "tap"), all.map { it.getString("kind") })
        assertEquals(listOf("Sure", "Hi"), all.filter { it.getString("kind") == "typing" }.map { it.getString("text") })
        assertEquals("Dana", all.first().getString("title"))

        // Read up to 310: what came before is off the disk, the rest stays for the next read.
        assertEquals(listOf(320L, 400L), ActivityLog.since(context, 310).map { it.getLong("t") })
        assertEquals(listOf(320L, 400L), ActivityLog.since(context, 0).map { it.getLong("t") })
        assertEquals(emptyList<JSONObject>(), ActivityLog.since(context, 400))
    }
}
