package com.hiron.ren.device

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import androidx.core.content.ContextCompat
import com.hiron.ren.service.Notifications
import org.json.JSONObject

/**
 * The phone tools the agents call, as ElevenLabs client tools and through Oubli's hub, by their tool names. A tool answers
 * a JSON object, or throws with the reason as its message, which each SDK hands to the agent. Only answers pass through
 * the vault's scrub, so no reason quotes what is on the screen or in a message.
 */
public class DeviceTools(
    private val context: Context,
    private val reminders: Reminders,
    private val userId: () -> String,
    private val isVisible: () -> Boolean,
) {
    private val messaging = Messaging(context)
    private val calendar = CalendarTool(context)
    private val apps = Apps(context, isVisible)
    private val activity = PhoneActivity(context, userId)

    private val tools: Map<String, Tool> = mapOf(
        "sms_send" to Tool(listOf(Manifest.permission.SEND_SMS)) { messaging.send(it.text("to"), it.text("body")) },
        "sms_list" to Tool(listOf(Manifest.permission.READ_SMS)) {
            messaging.list(it.textOrNull("contact"), it.optInt("limit", 20))
        },
        "contacts_search" to Tool(listOf(Manifest.permission.READ_CONTACTS)) {
            messaging.contacts(it.text("query"), it.optInt("limit", 10))
        },
        "contact_save" to Tool(listOf(Manifest.permission.READ_CONTACTS, Manifest.permission.WRITE_CONTACTS)) {
            messaging.saveContact(it.text("name"), it.strings("phones"), it.strings("emails"))
        },
        "calls_recent" to Tool(listOf(Manifest.permission.READ_CALL_LOG)) { messaging.recentCalls(it.optInt("limit", 20)) },
        "phone_call" to Tool(listOf(Manifest.permission.CALL_PHONE)) { messaging.call(it.text("number")) },
        "calendar_list" to Tool(listOf(Manifest.permission.READ_CALENDAR)) {
            calendar.list(it.optInt("days", 7), it.textOrNull("query"))
        },
        "calendar_create" to Tool(listOf(Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR)) {
            calendar.create(
                it.text("title"), it.text("start"), it.textOrNull("end"),
                it.textOrNull("location"), it.textOrNull("description"),
            )
        },
        "notifications_list" to Tool { RenNotificationListener.list(it.textOrNull("app")) },
        "notification_reply" to Tool { RenNotificationListener.reply(it.text("key"), it.text("text")) },
        "reminder_create" to Tool { reminders.create(it.text("text"), it.text("at")) },
        "reminders_list" to Tool { reminders.list() },
        "reminder_cancel" to Tool { reminders.cancel(it.text("id")) },
        "notify_user" to Tool {
            Notifications.alert(context, it.text("title"), it.text("text"), it.optString("kind") == "crisis", it.optString("kind") == "call")
            JSONObject().put("notified", true)
        },
        "email_draft" to Tool { apps.emailDraft(it.textOrNull("to"), it.textOrNull("subject"), it.textOrNull("body")) },
        "apps_list" to Tool { apps.list(it.textOrNull("query")) },
        "app_open" to Tool { apps.open(it.text("app")) },
        "device_status" to Tool { apps.status() },
        "screen_read" to Tool { ScreenOperator.read() },
        "activity_since" to Tool { activity.since(it.optLong("since", 0L)) },
        "location_get" to Tool(listOf(Manifest.permission.ACCESS_FINE_LOCATION)) { activity.location() },
        "photos_since" to Tool(listOf(PhoneActivity.PHOTOS)) { activity.photos(it.optLong("since", 0L)) },
        "steps_get" to Tool(listOf(Manifest.permission.ACTIVITY_RECOGNITION)) { activity.steps() },
        "screen_act" to Tool {
            ScreenOperator.act(
                it.text("action"),
                if (it.isNull("node")) null else it.getInt("node"),
                it.textOrNull("label"),
                it.textOrNull("text"),
            )
        },
    )

    public val names: Set<String> get() = tools.keys

    /** Runs [tool], one of [names]. Without an Android permission it needs, the error says what the user has to allow. */
    public suspend fun run(tool: String, input: JSONObject): JSONObject {
        val entry = tools.getValue(tool)
        val missing = entry.permissions.filter {
            ContextCompat.checkSelfPermission(context, it) != PackageManager.PERMISSION_GRANTED
        }
        check(missing.isEmpty()) {
            "Oubli doesn't have permission for this on the phone (${missing.joinToString { it.substringAfterLast('.') }}). " +
                "Ask the user to open Oubli › Settings › What Oubli can use and allow it."
        }
        return entry.run(input)
    }

    private class Tool(val permissions: List<String> = emptyList(), val run: suspend (JSONObject) -> JSONObject)
}

private fun JSONObject.textOrNull(key: String): String? = if (isNull(key)) null else getString(key).ifBlank { null }

private fun JSONObject.text(key: String): String = requireNotNull(textOrNull(key)) { "Missing required input \"$key\"." }

private fun JSONObject.strings(key: String): List<String> =
    optJSONArray(key)?.let { list -> List(list.length(), list::getString) }.orEmpty().filter(String::isNotBlank)
