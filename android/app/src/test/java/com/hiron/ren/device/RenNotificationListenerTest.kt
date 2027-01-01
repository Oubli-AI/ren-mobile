package com.hiron.ren.device

import android.app.PendingIntent
import android.content.Intent
import androidx.core.app.NotificationCompat
import androidx.core.app.Person
import androidx.core.app.RemoteInput
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.util.ReflectionHelpers

/** The notifications Oubli lists and answers: whole, without the ones that only say something is running. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class RenNotificationListenerTest {
    private val context = RuntimeEnvironment.getApplication()
    private val listener = Robolectric.buildService(RenNotificationListener::class.java).create().get()

    // As Android's connecting it does, without the link to the hub that starts with it.
    @Before
    fun connect() = ReflectionHelpers.setStaticField(RenNotificationListener::class.java, "instance", listener)

    @After
    fun disconnect() = listener.onDestroy()

    private fun show(id: Int, change: NotificationCompat.Builder.() -> Unit): String {
        val notification = NotificationCompat.Builder(context, "chat").setSmallIcon(android.R.drawable.ic_dialog_info).setWhen(id * 1_000L).apply(change).build()
        return shadowOf(listener).addActiveNotification("com.chat", id, notification)
    }

    private fun listed(app: String? = null): List<JSONObject> =
        RenNotificationListener.list(app).getJSONArray("notifications").let { rows -> List(rows.length(), rows::getJSONObject) }

    @Test
    fun aNotificationIsListedWholeAndTheNewestComesFirst() {
        val long = "w".repeat(1_024) // As much as Android itself keeps of a notification's text.
        val _ = show(1) { setContentTitle("Mail").setStyle(NotificationCompat.BigTextStyle().bigText(long)) }
        val _ = show(2) {
            val chat = NotificationCompat.MessagingStyle(Person.Builder().setName("Me").build())
            repeat(20) { chat.addMessage("Message $it", it * 1_000L, Person.Builder().setName("Dana").build()) }
            setStyle(chat)
        }
        val (chat, mail) = listed()
        assertEquals(long, mail.getString("text"))
        assertEquals(20, chat.getJSONArray("messages").length())
        assertEquals("Message 0", chat.getJSONArray("messages").getJSONObject(0).getString("text"))
    }

    @Test
    fun ongoingOnesAndAGroupsSummaryAreLeftOut() {
        val _ = show(1) { setContentTitle("Navigating").setOngoing(true) }
        val _ = show(2) { setContentTitle("2 new messages").setGroup("chats").setGroupSummary(true) }
        val _ = show(3) { setContentTitle("Dana").setContentText("Run at 7?") }
        assertEquals(listOf("Dana"), listed().map { it.getString("title") })
        assertEquals(emptyList<JSONObject>(), listed("maps"))
    }

    @Test
    fun aReplyGoesThroughTheNotificationsOwnAction() {
        val answer = PendingIntent.getBroadcast(context, 0, Intent("com.chat.REPLY").setPackage("com.chat"), PendingIntent.FLAG_MUTABLE)
        val key = show(1) {
            setContentTitle("Dana").setContentText("Run at 7?")
            addAction(NotificationCompat.Action.Builder(null, "Reply", answer).addRemoteInput(RemoteInput.Builder("words").build()).build())
        }
        assertEquals("Dana", RenNotificationListener.reply(key, "Yes!").getString("to"))
        val sent = shadowOf(context).broadcastIntents.single { it.action == "com.chat.REPLY" }
        assertEquals("Yes!", RemoteInput.getResultsFromIntent(sent)?.getCharSequence("words"))

        val silent = show(2) { setContentTitle("Mail").setContentText("New") }
        assertEquals("com.chat doesn't offer a reply on this notification.", assertThrows(IllegalStateException::class.java) { val _ = RenNotificationListener.reply(silent, "Hi") }.message)
        assertEquals(
            "That notification is gone (read or dismissed). List notifications again.",
            assertThrows(IllegalStateException::class.java) { val _ = RenNotificationListener.reply("gone", "Hi") }.message,
        )
    }
}
