package com.hiron.ren.device

import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/** `activity_since`: the phone's log after a moment, whose phone it is, and what Oubli isn't allowed to read. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class PhoneActivityTest {
    private val context get() = RuntimeEnvironment.getApplication()

    @Test
    fun answersTheLogTheAccountAndWhatIsMissing() = runBlocking {
        val now = System.currentTimeMillis()
        ActivityLog.add(context, "notification", now - 2_000, JSONObject().put("app", "Messages").put("title", "Dana"))
        ActivityLog.add(context, "tap", now - 1_000, JSONObject().put("app", "Messages").put("text", "Reply"))
        ActivityLog.add(context, "screen", now - 900, JSONObject().put("app", "Hinge").put("text", "Sam\nHey there"))
        ActivityLog.add(context, "location", now - 800, JSONObject().put("latitude", 40.76).put("longitude", -111.89))
        ActivityLog.add(context, "notification_removed", now - 700, JSONObject().put("title", "Dana").put("reason", "dismissed"))
        val result = PhoneActivity(context) { "f67117b6" }.since(now - 5_000)
        assertTrue(result.ok)
        val answer = result.data as JSONObject
        assertEquals("f67117b6", answer.getString("user_id"))
        assertEquals("Dana", answer.getJSONArray("notifications").getJSONObject(0).getString("title"))
        assertEquals("Reply", answer.getJSONArray("actions").getJSONObject(0).getString("text"))
        assertEquals("Sam\nHey there", answer.getJSONArray("screens").getJSONObject(0).getString("text"))
        assertEquals(40.76, answer.getJSONArray("locations").getJSONObject(0).getDouble("latitude"), 0.0)
        assertEquals("dismissed", answer.getJSONArray("notifications_removed").getJSONObject(0).getString("reason"))
        assertTrue(answer.getLong("until") >= now)
        val missing = answer.getJSONArray("not_allowed").let { list -> (0 until list.length()).map(list::getString) }
        assertTrue(missing.toString(), "Notification access" in missing && "Photos" in missing && "Videos" in missing && "Physical activity" in missing)
        assertEquals(0, answer.getJSONArray("photos").length())
        assertEquals(0, answer.getJSONArray("videos").length())
        assertEquals(0, answer.getJSONArray("device").length())
        assertEquals(0, answer.getJSONArray("mms").length())
        assertEquals(JSONObject.NULL, answer.get("steps"))
    }
}
