package com.hiron.ren.device

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.Manifest
import android.content.ContentProviderOperation
import android.content.pm.PackageManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.CallLog
import android.provider.ContactsContract
import android.provider.Telephony
import android.telecom.TelecomManager
import android.telephony.SmsManager
import androidx.core.content.ContextCompat
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/** SMS, contacts, the call log and placing calls. */
public class Messaging(private val context: Context) {

    public suspend fun send(to: String, body: String): ToolResult {
        val number = to.trim()
        if (Phones.digits(number).length < 3) return ToolResult.error("\"$to\" is not a phone number. Look the contact up first.")
        val sms = if (Build.VERSION.SDK_INT >= 31) {
            context.getSystemService(SmsManager::class.java)
        } else {
            @Suppress("DEPRECATION")
            SmsManager.getDefault()
        } ?: return ToolResult.error("This phone cannot send SMS.")
        val parts = sms.divideMessage(body)
        val action = "${context.packageName}.SMS_SENT.${UUID.randomUUID()}"
        val results = Channel<Int>(parts.size)
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(c: Context, intent: Intent) {
                results.trySend(resultCode)
            }
        }
        ContextCompat.registerReceiver(context, receiver, IntentFilter(action), ContextCompat.RECEIVER_NOT_EXPORTED)
        try {
            val sent = ArrayList(parts.indices.map { i ->
                PendingIntent.getBroadcast(
                    context, i, Intent(action).setPackage(context.packageName),
                    PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_ONE_SHOT,
                )
            })
            sms.sendMultipartTextMessage(number, null, parts, sent, null)
            val codes = List(parts.size) { results.receive() }
            val failed = codes.count { it != Activity.RESULT_OK }
            if (failed > 0) return ToolResult.error("The carrier rejected the text (${failedReason(codes.first { it != Activity.RESULT_OK })}). It was not sent.")
            return ToolResult.ok(JSONObject().put("sent", true).put("to", number).put("parts", parts.size))
        } finally {
            context.unregisterReceiver(receiver)
        }
    }

    public suspend fun list(contact: String?, limit: Int): ToolResult = withContext(Dispatchers.IO) {
        val rows = texts(contact, limit.coerceIn(1, 100), 0L)
        ToolResult.ok(JSONObject().put("messages", rows).put("count", rows.length()))
    }

    /** Texts, newest first, from [since] on (`sms_list`'s rows), at most [limit] (null: every one); none without the SMS permission. */
    public fun texts(contact: String?, limit: Int?, since: Long): JSONArray {
        val rows = JSONArray()
        if (!granted(Manifest.permission.READ_SMS)) return rows
        val want = contact?.let { Phones.digits(it).takeLast(7) }?.takeIf { it.length >= 4 }
        val nameFilter = contact?.takeIf { want == null }?.lowercase()
        val names = HashMap<String, String?>()
        context.contentResolver.query(
            Telephony.Sms.CONTENT_URI,
            arrayOf(Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE, Telephony.Sms.TYPE, Telephony.Sms.READ),
            "${Telephony.Sms.DATE} >= ?", arrayOf(since.toString()), "${Telephony.Sms.DATE} DESC",
        )?.use { c ->
            while (c.moveToNext() && (limit == null || rows.length() < limit)) {
                val address = c.getString(0).orEmpty()
                if (want != null && !Phones.digits(address).endsWith(want)) continue
                val name = names.getOrPut(address) { lookupName(address) }
                if (nameFilter != null && name?.lowercase()?.contains(nameFilter) != true) continue
                rows.put(
                    JSONObject()
                        .put("from", if (c.getInt(3) == Telephony.Sms.MESSAGE_TYPE_SENT) "me" else (name ?: address))
                        .put("number", address)
                        .put("contact", name ?: JSONObject.NULL)
                        .put("text", c.getString(1).orEmpty())
                        .put("at", Times.format(c.getLong(2)))
                        .put("unread", c.getInt(4) == 0),
                )
            }
        }
        return rows
    }

    public suspend fun contacts(query: String, limit: Int): ToolResult = withContext(Dispatchers.IO) {
        val byId = LinkedHashMap<Long, JSONObject>()
        context.contentResolver.query(
            Uri.withAppendedPath(ContactsContract.CommonDataKinds.Phone.CONTENT_FILTER_URI, Uri.encode(query)),
            arrayOf(
                ContactsContract.CommonDataKinds.Phone.CONTACT_ID,
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                ContactsContract.CommonDataKinds.Phone.NUMBER,
                ContactsContract.CommonDataKinds.Phone.TYPE,
            ),
            null, null, null,
        )?.use { c ->
            while (c.moveToNext() && byId.size <= limit) {
                val entry = byId.getOrPut(c.getLong(0)) {
                    JSONObject().put("name", c.getString(1)).put("phones", JSONArray()).put("emails", JSONArray())
                }
                val label = ContactsContract.CommonDataKinds.Phone.getTypeLabel(context.resources, c.getInt(3), "").toString()
                entry.getJSONArray("phones").put(JSONObject().put("number", c.getString(2)).put("type", label))
            }
        }
        context.contentResolver.query(
            Uri.withAppendedPath(ContactsContract.CommonDataKinds.Email.CONTENT_FILTER_URI, Uri.encode(query)),
            arrayOf(
                ContactsContract.CommonDataKinds.Email.CONTACT_ID,
                ContactsContract.CommonDataKinds.Email.DISPLAY_NAME_PRIMARY,
                ContactsContract.CommonDataKinds.Email.ADDRESS,
            ),
            null, null, null,
        )?.use { c ->
            while (c.moveToNext()) {
                val entry = byId[c.getLong(0)]
                    ?: if (byId.size < limit) {
                        JSONObject().put("name", c.getString(1)).put("phones", JSONArray()).put("emails", JSONArray())
                            .also { byId[c.getLong(0)] = it }
                    } else {
                        continue
                    }
                entry.getJSONArray("emails").put(c.getString(2))
            }
        }
        ToolResult.ok(JSONObject().put("contacts", JSONArray(byId.values.take(limit))))
    }

    /** Saves [name] in the phone's contacts: a contact with exactly that name gets the [phones] and [emails] it lacks. */
    public suspend fun saveContact(name: String, phones: List<String>, emails: List<String>): ToolResult = withContext(Dispatchers.IO) {
        val resolver = context.contentResolver
        val raw = resolver.query(
            ContactsContract.RawContacts.CONTENT_URI, arrayOf(ContactsContract.RawContacts._ID),
            "${ContactsContract.RawContacts.DISPLAY_NAME_PRIMARY} = ? AND ${ContactsContract.RawContacts.DELETED} = 0", arrayOf(name), null,
        )?.use { if (it.moveToFirst()) it.getLong(0) else null }
        val known = mutableSetOf<String>()
        if (raw != null) {
            resolver.query(
                ContactsContract.Data.CONTENT_URI, arrayOf(ContactsContract.Data.DATA1),
                "${ContactsContract.Data.RAW_CONTACT_ID} = ?", arrayOf(raw.toString()), null,
            )?.use { while (it.moveToNext()) it.getString(0)?.let { value -> known += key(value) } }
        }
        val ops = ArrayList<ContentProviderOperation>()
        fun row(mime: String) = ContentProviderOperation.newInsert(ContactsContract.Data.CONTENT_URI).withValue(ContactsContract.Data.MIMETYPE, mime)
            .let { if (raw == null) it.withValueBackReference(ContactsContract.Data.RAW_CONTACT_ID, 0) else it.withValue(ContactsContract.Data.RAW_CONTACT_ID, raw) }
        if (raw == null) {
            ops += ContentProviderOperation.newInsert(ContactsContract.RawContacts.CONTENT_URI)
                .withValue(ContactsContract.RawContacts.ACCOUNT_TYPE, null).withValue(ContactsContract.RawContacts.ACCOUNT_NAME, null).build()
            ops += row(ContactsContract.CommonDataKinds.StructuredName.CONTENT_ITEM_TYPE)
                .withValue(ContactsContract.CommonDataKinds.StructuredName.DISPLAY_NAME, name).build()
        }
        val added = (phones + emails).filter { known.add(key(it)) }
        added.forEach { value ->
            ops += if (value in emails) {
                row(ContactsContract.CommonDataKinds.Email.CONTENT_ITEM_TYPE).withValue(ContactsContract.CommonDataKinds.Email.ADDRESS, value)
                    .withValue(ContactsContract.CommonDataKinds.Email.TYPE, ContactsContract.CommonDataKinds.Email.TYPE_OTHER).build()
            } else {
                row(ContactsContract.CommonDataKinds.Phone.CONTENT_ITEM_TYPE).withValue(ContactsContract.CommonDataKinds.Phone.NUMBER, value)
                    .withValue(ContactsContract.CommonDataKinds.Phone.TYPE, ContactsContract.CommonDataKinds.Phone.TYPE_MOBILE).build()
            }
        }
        if (ops.isNotEmpty()) resolver.applyBatch(ContactsContract.AUTHORITY, ops)
        ToolResult.ok(JSONObject().put("name", name).put("created", raw == null).put("added", JSONArray(added)))
    }

    /** A number by its digits and an email in lower case, so the same one written differently matches. */
    private fun key(value: String): String = if ('@' in value) value.trim().lowercase() else value.filter(Char::isDigit).takeLast(10)

    public suspend fun recentCalls(limit: Int): ToolResult = withContext(Dispatchers.IO) {
        ToolResult.ok(JSONObject().put("calls", calls(limit.coerceIn(1, 100), 0L)))
    }

    /**
     * Picture and group messages (MMS), newest first, from [since] on: who from or to, their text and the kinds of
     * attachment, never the attachments; none without the SMS permission. Android keeps them apart from texts, with
     * their senders and parts in sub-tables (https://developer.android.com/reference/android/provider/Telephony.Mms).
     */
    public fun mms(since: Long): JSONArray {
        val rows = JSONArray()
        if (!granted(Manifest.permission.READ_SMS)) return rows
        val resolver = context.contentResolver
        resolver.query(
            Telephony.Mms.CONTENT_URI, arrayOf(Telephony.Mms._ID, Telephony.Mms.DATE, Telephony.Mms.MESSAGE_BOX, Telephony.Mms.READ),
            "${Telephony.Mms.DATE} > ?", arrayOf((since / 1000).toString()), "${Telephony.Mms.DATE} DESC",
        )?.use { c ->
            while (c.moveToNext()) {
                val id = c.getLong(0)
                val sent = c.getInt(2) == Telephony.Mms.MESSAGE_BOX_SENT
                val people = JSONArray()
                resolver.query(Uri.parse("content://mms/$id/addr"), arrayOf(Telephony.Mms.Addr.ADDRESS, Telephony.Mms.Addr.TYPE), null, null, null)
                    ?.use { a -> while (a.moveToNext()) people.put(JSONObject().put("number", a.getString(0).orEmpty()).put("role", if (a.getInt(1) == FROM) "from" else "to")) }
                val text = StringBuilder()
                val attached = JSONArray()
                resolver.query(Uri.parse("content://mms/part"), arrayOf(Telephony.Mms.Part.CONTENT_TYPE, Telephony.Mms.Part.TEXT),
                    "${Telephony.Mms.Part.MSG_ID} = ?", arrayOf(id.toString()), null)
                    ?.use { p ->
                        while (p.moveToNext()) {
                            val type = p.getString(0).orEmpty()
                            if (type == "text/plain") text.append(p.getString(1).orEmpty()) else if (type != "application/smil") attached.put(type)
                        }
                    }
                rows.put(
                    JSONObject().put("from", if (sent) "me" else JSONObject.NULL).put("people", people).put("text", text.toString())
                        .put("attachments", attached).put("at", Times.format(c.getLong(1) * 1000)).put("unread", c.getInt(3) == 0),
                )
            }
        }
        return rows
    }

    /** Calls, newest first, from [since] on (`calls_recent`'s rows), at most [limit] (null: every one); none without the call log permission. */
    public fun calls(limit: Int?, since: Long): JSONArray {
        val rows = JSONArray()
        if (!granted(Manifest.permission.READ_CALL_LOG)) return rows
        context.contentResolver.query(
            CallLog.Calls.CONTENT_URI,
            arrayOf(CallLog.Calls.NUMBER, CallLog.Calls.CACHED_NAME, CallLog.Calls.TYPE, CallLog.Calls.DATE, CallLog.Calls.DURATION),
            "${CallLog.Calls.DATE} >= ?", arrayOf(since.toString()), "${CallLog.Calls.DATE} DESC",
        )?.use { c ->
            while (c.moveToNext() && (limit == null || rows.length() < limit)) {
                rows.put(
                    JSONObject()
                        .put("number", c.getString(0).orEmpty())
                        .put("name", c.getString(1) ?: JSONObject.NULL)
                        .put("kind", callKind(c.getInt(2)))
                        .put("at", Times.format(c.getLong(3)))
                        .put("seconds", c.getLong(4)),
                )
            }
        }
        return rows
    }

    private fun granted(permission: String) = ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

    public fun call(number: String): ToolResult {
        if (Phones.digits(number).length < 3) return ToolResult.error("\"$number\" is not a phone number.")
        val telecom = context.getSystemService(TelecomManager::class.java)
            ?: return ToolResult.error("This phone cannot place calls.")
        return try {
            telecom.placeCall(Uri.fromParts("tel", number.trim(), null), Bundle())
            ToolResult.ok(JSONObject().put("calling", number.trim()))
        } catch (e: SecurityException) {
            ToolResult.error("Oubli isn't allowed to place calls. Ask the user to allow Phone in Oubli › Settings › What Oubli can use.")
        }
    }

    private fun lookupName(number: String): String? = try {
        context.contentResolver.query(
            Uri.withAppendedPath(ContactsContract.PhoneLookup.CONTENT_FILTER_URI, Uri.encode(number)),
            arrayOf(ContactsContract.PhoneLookup.DISPLAY_NAME), null, null, null,
        )?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
    } catch (e: Exception) {
        // Without READ_CONTACTS the thread still lists, just by number.
        null
    }

    private fun callKind(type: Int) = when (type) {
        CallLog.Calls.INCOMING_TYPE -> "incoming"
        CallLog.Calls.OUTGOING_TYPE -> "outgoing"
        CallLog.Calls.MISSED_TYPE -> "missed"
        CallLog.Calls.VOICEMAIL_TYPE -> "voicemail"
        CallLog.Calls.REJECTED_TYPE -> "rejected"
        CallLog.Calls.BLOCKED_TYPE -> "blocked"
        else -> "other"
    }

    private fun failedReason(code: Int) = when (code) {
        SmsManager.RESULT_ERROR_NO_SERVICE -> "no service"
        SmsManager.RESULT_ERROR_RADIO_OFF -> "radio off"
        SmsManager.RESULT_ERROR_NULL_PDU -> "bad message"
        SmsManager.RESULT_ERROR_GENERIC_FAILURE -> "generic failure"
        else -> "error $code"
    }
}

public object Phones {
    public fun digits(value: String): String = value.filter { it.isDigit() }
}

/** An MMS address row's type for its sender: PduHeaders.FROM, 0x89 in AOSP's telephony PDU headers (OMA MMS encapsulation). */
private const val FROM = 0x89
