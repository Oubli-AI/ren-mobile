package com.hiron.ren.device

import android.Manifest
import android.provider.CallLog
import android.provider.ContactsContract
import android.provider.ContactsContract.CommonDataKinds.Contactables
import android.provider.ContactsContract.CommonDataKinds.Email
import android.provider.ContactsContract.CommonDataKinds.Phone
import android.provider.ContactsContract.CommonDataKinds.StructuredName
import android.provider.Telephony
import android.telephony.TelephonyManager
import com.hiron.ren.testing.Rows
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** Texts, contacts and calls as Android's own number rules, contact search and call log give them. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class MessagingTest {
    private val context = RuntimeEnvironment.getApplication()
    private val messaging = Messaging(context)
    private val sms = provider("sms")
    private val people = provider(ContactsContract.AUTHORITY)
    private val calls = provider(CallLog.AUTHORITY)

    private fun provider(authority: String): Rows = Robolectric.buildContentProvider(Rows::class.java).create(authority).get()

    @Before
    fun aPhoneInTheUnitedStates() {
        shadowOf(context).grantPermissions(Manifest.permission.READ_SMS, Manifest.permission.READ_CONTACTS, Manifest.permission.READ_CALL_LOG)
        shadowOf(context.getSystemService(TelephonyManager::class.java)).setNetworkCountryIso("us")
        sms.rows = {
            listOf("+18015550100", "(801) 555-0100", "+448015550100", "55501").map {
                mapOf(Telephony.Sms.ADDRESS to it, Telephony.Sms.BODY to "Hi", Telephony.Sms.DATE to 1_000L, Telephony.Sms.TYPE to Telephony.Sms.MESSAGE_TYPE_INBOX, Telephony.Sms.READ to 1)
            }
        }
    }

    private fun numbers(contact: String): List<String> =
        messaging.texts(contact, 20, 0L).let { rows -> List(rows.length()) { rows.getJSONObject(it).getString("number") } }

    @Test
    fun aNumberIsTheSameHoweverItIsWritten() = assertEquals(listOf("+18015550100", "(801) 555-0100"), numbers("801-555-0100"))

    @Test
    fun withoutANetworkOrASimTheCountryIsTheLanguages() {
        shadowOf(context.getSystemService(TelephonyManager::class.java)).setNetworkCountryIso("")
        aNumberIsTheSameHoweverItIsWritten()
    }

    @Test
    fun aNameMeansTheNumbersAndroidFindsForIt() {
        people.rows = { uri ->
            if (uri.toString() != "${Contactables.CONTENT_FILTER_URI}/Dana%20Reed") emptyList() else listOf(
                mapOf(Contactables.CONTACT_ID to 7L, Contactables.DISPLAY_NAME to "Dana Reed", Contactables.MIMETYPE to Phone.CONTENT_ITEM_TYPE, Contactables.DATA to "55501", Contactables.TYPE to Phone.TYPE_MOBILE),
                mapOf(Contactables.CONTACT_ID to 7L, Contactables.DISPLAY_NAME to "Dana Reed", Contactables.MIMETYPE to Email.CONTENT_ITEM_TYPE, Contactables.DATA to "dana@example.com", Contactables.TYPE to Email.TYPE_HOME),
            )
        }
        assertEquals(listOf("55501"), numbers("Dana Reed"))
        val dana = runBlocking { messaging.contacts("Dana Reed", 10) }.getJSONArray("contacts").getJSONObject(0)
        assertEquals("55501", dana.getJSONArray("phones").getJSONObject(0).getString("number"))
        assertEquals("dana@example.com", dana.getJSONArray("emails").getString(0))
    }

    @Test
    fun aNameIsNeverTextedOrCalled() {
        for (name in listOf("Dana", "1-800-FLOWERS", "")) {
            val text = assertThrows(IllegalArgumentException::class.java) { runBlocking { val _ = messaging.send(name, "Hi") } }
            assertEquals("\"$name\" is not a phone number. Look the contact up first.", text.message)
            val call = assertThrows(IllegalArgumentException::class.java) { val _ = messaging.call(name) }
            assertEquals(text.message, call.message)
        }
    }

    @Test
    fun aNewContactNamesNoAccount() {
        val answer = runBlocking { messaging.saveContact("Dana Reed", listOf("801-555-0100"), listOf("dana@example.com")) }
        assertTrue(answer.getBoolean("created"))
        assertEquals(ContactsContract.RawContacts.CONTENT_URI, people.saved.first().first)
        assertTrue(people.saved.first().second.isEmpty)
        val details = people.saved.drop(1).map { it.second }
        assertEquals(listOf(StructuredName.CONTENT_ITEM_TYPE, Phone.CONTENT_ITEM_TYPE, Email.CONTENT_ITEM_TYPE), details.map { it.getAsString(ContactsContract.Data.MIMETYPE) })
        assertEquals(listOf(1L, 1L, 1L), details.map { it.getAsLong(ContactsContract.Data.RAW_CONTACT_ID) })
    }

    @Test
    fun aKnownContactGetsOnlyWhatItLacks() {
        people.rows = { uri ->
            when (uri) {
                ContactsContract.RawContacts.CONTENT_URI -> listOf(mapOf(ContactsContract.RawContacts._ID to 7L))
                ContactsContract.Data.CONTENT_URI -> listOf(mapOf(ContactsContract.Data.MIMETYPE to Phone.CONTENT_ITEM_TYPE, ContactsContract.Data.DATA1 to "(801) 555-0100"))
                else -> emptyList()
            }
        }
        val answer = runBlocking { messaging.saveContact("Dana Reed", listOf("+1 801-555-0100"), listOf("dana@example.com")) }
        assertFalse(answer.getBoolean("created"))
        assertEquals("""["dana@example.com"]""", answer.getJSONArray("added").toString())
        assertEquals(7L, people.saved.single().second.getAsLong(ContactsContract.Data.RAW_CONTACT_ID))
    }

    @Test
    fun androidIsAskedForAsManyCallsAsWanted() {
        val _ = runBlocking { messaging.recentCalls(5) }
        assertEquals("5", calls.asked.single().getQueryParameter(CallLog.Calls.LIMIT_PARAM_KEY))
    }
}
