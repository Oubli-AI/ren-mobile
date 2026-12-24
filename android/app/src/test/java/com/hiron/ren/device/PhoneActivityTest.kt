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
        val result = PhoneActivity(context) { "f67117b6" }.since(now - 5_000)
        assertTrue(result.ok)
        val answer = result.data as JSONObject
        assertEquals("f67117b6", answer.getString("user_id"))
        assertEquals("Dana", answer.getJSONArray("notifications").getJSONObject(0).getString("title"))
        assertEquals("Reply", answer.getJSONArray("actions").getJSONObject(0).getString("text"))
        assertTrue(answer.getLong("until") >= now)
        val missing = answer.getJSONArray("not_allowed").let { list -> (0 until list.length()).map(list::getString) }
        assertTrue(missing.toString(), "Notification access" in missing && "Photos" in missing && "Physical activity" in missing)
        assertEquals(0, answer.getJSONArray("photos").length())
        assertEquals(JSONObject.NULL, answer.get("steps"))
    }
}
