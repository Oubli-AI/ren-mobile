package com.hiron.ren.device

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.Manifest
import android.content.ContentProviderOperation
import android.content.ContentValues
import android.content.pm.PackageManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.CallLog
import android.provider.ContactsContract
import android.provider.ContactsContract.CommonDataKinds.Contactables
import android.provider.ContactsContract.CommonDataKinds.Email
import android.provider.ContactsContract.CommonDataKinds.Phone
import android.provider.ContactsContract.CommonDataKinds.StructuredName
import android.provider.Telephony
import android.telecom.TelecomManager
import android.telephony.PhoneNumberUtils
import android.telephony.SmsManager
import android.telephony.TelephonyManager
import androidx.core.content.ContextCompat
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale
import java.util.UUID

/** SMS, contacts, the call log and placing calls. */
public class Messaging(private val context: Context) {

    public suspend fun send(to: String, body: String): JSONObject {
        require(isNumber(to)) { "\"$to\" is not a phone number. Look the contact up first." }
        val sms = if (Build.VERSION.SDK_INT >= 31) {
            context.getSystemService(SmsManager::class.java)
        } else {
            @Suppress("DEPRECATION")
            SmsManager.getDefault()
        } ?: error("This phone cannot send SMS.")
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
            sms.sendMultipartTextMessage(to, null, parts, sent, null)
            val failed = List(parts.size) { results.receive() }.firstOrNull { it != Activity.RESULT_OK }
            if (failed != null) error("The carrier rejected the text (${failedReason(failed)}). It was not sent.")
            return JSONObject().put("sent", true).put("to", to).put("parts", parts.size)
        } finally {
            context.unregisterReceiver(receiver)
        }
    }

    public suspend fun list(contact: String?, limit: Int): JSONObject = withContext(Dispatchers.IO) {
        val rows = texts(contact, limit, 0L)
        JSONObject().put("messages", rows).put("count", rows.length())
    }

    /**
     * Texts, newest first, from [since] on (`sms_list`'s rows), at most [limit] (null: every one); none without the SMS
     * permission. With a [contact], a number or a name, only those with that number or with the people Android finds for it.
     */
    public fun texts(contact: String?, limit: Int?, since: Long): JSONArray {
        val rows = JSONArray()
        if (!granted(Manifest.permission.READ_SMS)) return rows
        val numbers = contact?.let { who -> listOf(who).filter(::isNumber) + matching(who).filter { it.type == Phone.CONTENT_ITEM_TYPE }.map { it.value } }
        val wanted = HashMap<String, Boolean>()
        val names = HashMap<String, String?>()
        context.contentResolver.query(
            Telephony.Sms.CONTENT_URI,
            arrayOf(Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE, Telephony.Sms.TYPE, Telephony.Sms.READ),
            "${Telephony.Sms.DATE} >= ?", arrayOf(since.toString()), "${Telephony.Sms.DATE} DESC",
        )?.use { c ->
            while (c.moveToNext() && (limit == null || rows.length() < limit)) {
                val address = c.getString(0).orEmpty()
                if (numbers != null && !wanted.getOrPut(address) { numbers.any { sameNumber(it, address) } }) continue
                val name = names.getOrPut(address) { lookupName(address) }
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

    /** People whose name, number or email matches [query], each with all their numbers and emails. */
    public suspend fun contacts(query: String, limit: Int): JSONObject = withContext(Dispatchers.IO) {
        val people = matching(query).groupBy { it.contact }.values.take(limit).map { details ->
            val (phones, emails) = details.partition { it.type == Phone.CONTENT_ITEM_TYPE }
            JSONObject().put("name", details.first().name)
                .put("phones", JSONArray(phones.map { JSONObject().put("number", it.value).put("type", it.label) }))
                .put("emails", JSONArray(emails.map { it.value }))
        }
        JSONObject().put("contacts", JSONArray(people))
    }

    /** A number or email ([type], its MIME type) of a contact. */
    private class Detail(val contact: Long, val name: String?, val type: String, val value: String, val label: String)

    /** Every number and email of the contacts Android finds for [query], favorites first; none without the Contacts permission. */
    private fun matching(query: String): List<Detail> {
        val found = mutableListOf<Detail>()
        if (!granted(Manifest.permission.READ_CONTACTS)) return found
        context.contentResolver.query(
            Uri.withAppendedPath(Contactables.CONTENT_FILTER_URI, Uri.encode(query)),
            arrayOf(
                Contactables.CONTACT_ID, Contactables.DISPLAY_NAME, Contactables.MIMETYPE, Contactables.DATA, Contactables.TYPE, Contactables.LABEL,
            ),
            null, null, "${Contactables.STARRED} DESC, ${Contactables.SORT_KEY_PRIMARY}",
        )?.use { c ->
            while (c.moveToNext()) {
                val value = c.getString(3) ?: continue
                val label = Phone.getTypeLabel(context.resources, c.getInt(4), c.getString(5)).toString()
                found += Detail(c.getLong(0), c.getString(1), c.getString(2), value, label)
            }
        }
        return found
    }

    /**
     * Saves [name] in the phone's contacts: a contact with exactly that name gets the [phones] and [emails] it lacks. A new
     * one names no account, so Android saves it where the user keeps new contacts
     * (https://developer.android.com/reference/android/provider/ContactsContract.RawContacts.DefaultAccount).
     */
    public suspend fun saveContact(name: String, phones: List<String>, emails: List<String>): JSONObject = withContext(Dispatchers.IO) {
        val resolver = context.contentResolver
        val raw = resolver.query(
            ContactsContract.RawContacts.CONTENT_URI, arrayOf(ContactsContract.RawContacts._ID),
            "${ContactsContract.RawContacts.DISPLAY_NAME_PRIMARY} = ? AND ${ContactsContract.RawContacts.DELETED} = 0", arrayOf(name), null,
        )?.use { if (it.moveToFirst()) it.getLong(0) else null }
        val numbers = mutableListOf<String>()
        val addresses = mutableListOf<String>()
        if (raw != null) {
            resolver.query(
                ContactsContract.Data.CONTENT_URI, arrayOf(ContactsContract.Data.MIMETYPE, ContactsContract.Data.DATA1),
                "${ContactsContract.Data.RAW_CONTACT_ID} = ? AND ${ContactsContract.Data.DATA1} NOT NULL", arrayOf(raw.toString()), null,
            )?.use { c ->
                while (c.moveToNext()) when (c.getString(0)) {
                    Phone.CONTENT_ITEM_TYPE -> numbers += c.getString(1)
                    Email.CONTENT_ITEM_TYPE -> addresses += c.getString(1)
                }
            }
        }
        val newPhones = phones.filter { phone -> numbers.none { sameNumber(it, phone) }.also { if (it) numbers += phone } }
        val newEmails = emails.filter { email -> addresses.none { it.equals(email, ignoreCase = true) }.also { if (it) addresses += email } }
        val ops = ArrayList<ContentProviderOperation>()
        fun row(mime: String) = ContentProviderOperation.newInsert(ContactsContract.Data.CONTENT_URI).withValue(ContactsContract.Data.MIMETYPE, mime)
            .let { if (raw == null) it.withValueBackReference(ContactsContract.Data.RAW_CONTACT_ID, 0) else it.withValue(ContactsContract.Data.RAW_CONTACT_ID, raw) }
        if (raw == null) {
            ops += ContentProviderOperation.newInsert(ContactsContract.RawContacts.CONTENT_URI).withValues(ContentValues()).build()
            ops += row(StructuredName.CONTENT_ITEM_TYPE).withValue(StructuredName.DISPLAY_NAME, name).build()
        }
        newPhones.mapTo(ops) { row(Phone.CONTENT_ITEM_TYPE).withValue(Phone.NUMBER, it).withValue(Phone.TYPE, Phone.TYPE_MOBILE).build() }
        newEmails.mapTo(ops) { row(Email.CONTENT_ITEM_TYPE).withValue(Email.ADDRESS, it).withValue(Email.TYPE, Email.TYPE_OTHER).build() }
        if (ops.isNotEmpty()) resolver.applyBatch(ContactsContract.AUTHORITY, ops)
        JSONObject().put("name", name).put("created", raw == null).put("added", JSONArray(newPhones + newEmails))
    }

    /** Whether [text] is a number Android can text or call, and not a name: Android would send a name's letters as keypad digits. */
    private fun isNumber(text: String) = text.none(Char::isLetter) && PhoneNumberUtils.isWellFormedSmsAddress(text)

    /**
     * Whether [a] and [b] are the same number however each is written, by the dialing rules of the country the phone is in:
     * by its network, else its SIM, else its language, as Android finds it for its own contacts (ComprehensiveCountryDetector).
     */
    private fun sameNumber(a: String, b: String): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            @Suppress("DEPRECATION")
            return PhoneNumberUtils.compare(context, a, b)
        }
        val telephony = context.getSystemService(TelephonyManager::class.java)
        val country = telephony.networkCountryIso.ifEmpty { telephony.simCountryIso }.ifEmpty { Locale.getDefault().country }
        return PhoneNumberUtils.areSamePhoneNumber(a, b, country)
    }

    public suspend fun recentCalls(limit: Int): JSONObject = withContext(Dispatchers.IO) { JSONObject().put("calls", calls(limit, 0L)) }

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
                val message = Uri.withAppendedPath(Telephony.Mms.CONTENT_URI, id.toString())
                resolver.query(Uri.withAppendedPath(message, "addr"), arrayOf(Telephony.Mms.Addr.ADDRESS, Telephony.Mms.Addr.TYPE), null, null, null)
                    ?.use { a -> while (a.moveToNext()) people.put(JSONObject().put("number", a.getString(0).orEmpty()).put("role", if (a.getInt(1) == FROM) "from" else "to")) }
                val text = StringBuilder()
                val attached = JSONArray()
                resolver.query(Uri.withAppendedPath(message, "part"), arrayOf(Telephony.Mms.Part.CONTENT_TYPE, Telephony.Mms.Part.TEXT), null, null, null)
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
        val uri = CallLog.Calls.CONTENT_URI.buildUpon()
        if (limit != null) uri.appendQueryParameter(CallLog.Calls.LIMIT_PARAM_KEY, limit.toString())
        context.contentResolver.query(
            uri.build(),
            arrayOf(CallLog.Calls.NUMBER, CallLog.Calls.CACHED_NAME, CallLog.Calls.TYPE, CallLog.Calls.DATE, CallLog.Calls.DURATION),
            "${CallLog.Calls.DATE} >= ?", arrayOf(since.toString()), "${CallLog.Calls.DATE} DESC",
        )?.use { c ->
            while (c.moveToNext()) {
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

    public fun call(number: String): JSONObject {
        require(isNumber(number)) { "\"$number\" is not a phone number. Look the contact up first." }
        val telecom = context.getSystemService(TelecomManager::class.java) ?: error("This phone cannot place calls.")
        telecom.placeCall(Uri.fromParts("tel", number, null), Bundle())
        return JSONObject().put("calling", number)
    }

    /** The contact's name for [number], or null: none has it, or Oubli lacks the Contacts permission. */
    private fun lookupName(number: String): String? {
        if (number.isEmpty() || !granted(Manifest.permission.READ_CONTACTS)) return null
        return context.contentResolver.query(
            Uri.withAppendedPath(ContactsContract.PhoneLookup.CONTENT_FILTER_URI, Uri.encode(number)),
            arrayOf(ContactsContract.PhoneLookup.DISPLAY_NAME), null, null, null,
        )?.use { c -> if (c.moveToFirst()) c.getString(0) else null }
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

/** An MMS address row's type for its sender: PduHeaders.FROM, 0x89 in AOSP's telephony PDU headers (OMA MMS encapsulation). */
private const val FROM = 0x89
