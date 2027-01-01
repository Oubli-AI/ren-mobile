package com.hiron.ren.mcp

import com.hiron.ren.core.PermAction
import io.modelcontextprotocol.kotlin.sdk.types.Tool
import io.modelcontextprotocol.kotlin.sdk.types.ToolAnnotations
import io.modelcontextprotocol.kotlin.sdk.types.ToolSchema
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.add
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonArray

/**
 * The phone tools as MCP tools: the same 24 names and inputs [com.hiron.ren.device.DeviceTools] runs ([all]), then
 * `request_approval` ([approval]) and the search tools ([searches]), the rest of what the agents call on the phone.
 */
internal object PhoneTools {
    private const val ISO = "ISO-8601 in the phone's time zone, like 2026-10-27T09:00, or epoch milliseconds"

    /** Tools that reach people outside the phone. */
    private val OPEN_WORLD = setOf("sms_send", "phone_call", "notification_reply", "screen_act")

    /** Tools that can remove or overwrite something rather than only add. */
    private val DESTRUCTIVE = setOf("reminder_cancel", "screen_act")

    val all: List<Tool> = listOf(
        tool("sms_send", "Send a text message.", false, required("to", "body"), "to" to str("Phone number or contact name"), "body" to str("The message")),
        tool("sms_list", "Recent text messages, newest first.", true, none(), "contact" to str("Only messages with this contact"), "limit" to int("How many, default 20")),
        tool("contacts_search", "Find contacts by name or number.", true, required("query"), "query" to str("Name or number"), "limit" to int("How many, default 10")),
        tool(
            "contact_save", "Save a person in the phone's contacts; a contact with exactly this name gets the numbers and emails it lacks.", false,
            required("name"), "name" to str("Their name"), "phones" to strings("Their phone numbers"), "emails" to strings("Their email addresses"),
        ),
        tool("calls_recent", "Recent calls, newest first.", true, none(), "limit" to int("How many, default 20")),
        tool("phone_call", "Place a phone call from this phone.", false, required("number"), "number" to str("The number to call")),
        tool("calendar_list", "Upcoming calendar events.", true, none(), "days" to int("How many days ahead, default 7"), "query" to str("Only events matching this text")),
        tool("calendar_create", "Create a calendar event.", false, required("title", "start"), "title" to str("Event title"), "start" to str("Start, $ISO"), "end" to str("End, $ISO"), "location" to str("Where"), "description" to str("Notes")),
        tool("notifications_list", "Notifications showing on the phone.", true, none(), "app" to str("Only this app")),
        tool("notification_reply", "Reply to a notification that offers a reply.", false, required("key", "text"), "key" to str("The notification's key from notifications_list"), "text" to str("The reply")),
        tool("reminder_create", "Set a reminder.", false, required("text", "at"), "text" to str("What to remind"), "at" to str("When, $ISO")),
        tool("reminders_list", "Pending reminders.", true, none()),
        tool("reminder_cancel", "Cancel a reminder.", false, required("id"), "id" to str("The reminder's id from reminders_list")),
        tool(
            "notify_user", "Show the user a notification from Oubli now. kind \"call\" rings like an incoming call; answering starts a voice conversation about it. kind \"crisis\" adds Call 988, Text 988 and Chat buttons.", false,
            required("title", "text"), "title" to str("A short title"), "text" to str("What Oubli has to tell the user"),
            "kind" to enum("update", "call", "crisis"),
        ),
        tool("email_draft", "Open a draft in the phone's email app.", false, none(), "to" to str("Recipient"), "subject" to str("Subject"), "body" to str("Body")),
        tool("apps_list", "Installed apps.", true, none(), "query" to str("Only apps matching this text")),
        tool("app_open", "Open an app.", false, required("app"), "app" to str("App name or package")),
        tool("device_status", "Battery, network and the app in front.", true, none()),
        tool("screen_read", "Read the screen as a numbered list of elements.", true, none()),
        tool(
            "screen_act", "Tap, type or scroll on an element from the last screen_read, or press back, home, recents or notifications.", false, required("action"),
            "action" to enum("tap", "type", "scroll_down", "scroll_up", "back", "home", "recents", "notifications"),
            "node" to int("The element's number from screen_read"), "label" to str("The element's label exactly as screen_read showed it"), "text" to str("The text to type"),
        ),
        tool(
            "activity_since",
            "Everything that happened on the phone after a moment: each notification as it arrived and when and why it went " +
                "away, in full, ongoing ones too, each tap and the text typed in any app, all the text shown on screen as it changes " +
                "(never password fields), every location fix, " +
                "each app on screen and when, the screen turning on and off, locking, unlocking, shutting down and starting up, " +
                "every call, text and picture or group message (MMS), new photos and videos, where the phone is now, the step count, the signed-in Oubli account " +
                "(user_id) and which permissions Oubli lacks (not_allowed). What the phone logged up to `since` is taken off the " +
                "phone, so give the time you last read up to: the answer's `until`.",
            true, none(), "since" to int("Epoch milliseconds; 0 for everything the phone kept"),
        ),
        tool("location_get", "Where the phone is: its last known location, with accuracy and when.", true, none()),
        tool("photos_since", "Photos added to the phone after a moment, newest first.", true, none(), "since" to int("Epoch milliseconds")),
        tool("steps_get", "The phone's step count since it last restarted.", true, none()),
    )

    /** `request_approval`, with the agents' own client tool definition. */
    val approval: Tool = tool(
        "request_approval",
        "Ask the user to approve an action before you run it, when the action's permission is \"prompt\". The phone shows the user " +
            "an approval with the details and an \"Always allow\" choice. Returns approved (true or false) and remember_decision (true " +
            "when the user chose Always allow, which the phone saves as \"granted\").",
        true, required("action_type", "details"),
        "action_type" to enum(*PermAction.entries.map { it.wire }.toTypedArray()),
        "details" to str("Exactly what will happen, in plain words the user can check, e.g. \"Text Dana at +1 801-555-0100: 'Friday at 9 works.'\""),
    )

    /** `app_crashes`: Oubli's own crash log on the phone ([com.hiron.ren.core.Crashes]). */
    val crashes: Tool = tool(
        "app_crashes",
        "Oubli's own crash log on this phone: the last crash's full error, and Android's records of why Oubli's process last closed.",
        true, none(),
    )

    private const val FRESHNESS = "Filter results by discovery time: pd (past day), pw (past week), pm (past month), py (past year)."

    /** The seven search tools ([com.hiron.ren.voice.SearchTools]), whose inputs are Brave's own parameters, with its ranges and defaults. */
    val searches: List<Tool> = listOf(
        tool("web_search", "Search the web with Brave: titles, URLs and snippets, shown to the user in the chat.", true, required("q"),
            "q" to str("The search query string."), "count" to count(20, 20), "freshness" to fresh()),
        tool("news_search", "Search news articles with Brave, shown to the user in the chat.", true, required("q"),
            "q" to str("The news search query string."), "count" to count(20, 50), "freshness" to fresh()),
        tool("image_search", "Search images with Brave, shown to the user in the chat.", true, required("q"),
            "q" to str("The image search query string."), "count" to count(50, 200)),
        tool("video_search", "Search videos with Brave, shown to the user in the chat.", true, required("q"),
            "q" to str("The video search query string."), "count" to count(20, 50), "freshness" to fresh()),
        tool("place_search", "Search local businesses, places and points of interest with Brave, shown to the user in the chat. Give q, location or both.", true, none(),
            "q" to str("The place or local query string (e.g. coffee shop, restaurant)."), "location" to str("Location string (e.g. \"austin tx united states\")."),
            "count" to count(20, 100)),
        tool("answers", "Ask Brave Answers for a synthesized answer with citations; the sources are shown to the user in the chat.", true, required("q"),
            "q" to str("The question to answer.")),
        tool("llm_context", "Get clean LLM context from web pages. Best for retrieving detailed page content or background info for grounding.", true, required("q"),
            "q" to str("The search query string."), "count" to count(20, 50), "freshness" to fresh(),
            "maximum_number_of_tokens" to int("Maximum number of tokens to return (1024-32768, default 8192).")),
    )

    private fun tool(name: String, description: String, readOnly: Boolean, required: List<String>, vararg properties: Pair<String, JsonObject>): Tool = Tool(
        name = name,
        description = description,
        inputSchema = ToolSchema(
            properties = buildJsonObject { properties.forEach { (key, schema) -> put(key, schema) } },
            required = required.ifEmpty { null },
        ),
        annotations = ToolAnnotations(readOnlyHint = readOnly, destructiveHint = name in DESTRUCTIVE, openWorldHint = name in OPEN_WORLD),
    )

    private fun required(vararg keys: String): List<String> = keys.toList()
    private fun none(): List<String> = emptyList()
    private fun str(description: String): JsonObject = buildJsonObject { put("type", "string"); put("description", description) }
    private fun strings(description: String): JsonObject = buildJsonObject {
        put("type", "array")
        put("items", buildJsonObject { put("type", "string") })
        put("description", description)
    }
    private fun int(description: String): JsonObject = buildJsonObject { put("type", "integer"); put("description", description) }
    private fun count(default: Int, maximum: Int): JsonObject = int("Number of results to return (1-$maximum, default $default).")
    private fun enum(vararg values: String): JsonObject = buildJsonObject { put("type", "string"); putJsonArray("enum") { values.forEach { add(it) } } }
    private fun fresh(): JsonObject = buildJsonObject { put("type", "string"); put("description", FRESHNESS); putJsonArray("enum") { listOf("pd", "pw", "pm", "py").forEach { add(it) } } }
}
