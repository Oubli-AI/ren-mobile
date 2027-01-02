package com.hiron.ren.voice

import android.app.Service
import android.content.Context
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** The services that keep an answer and a voice conversation going. Android closes an app that takes one down before it came to the foreground. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class HoldServicesTest {
    private val app = RuntimeEnvironment.getApplication()

    /** Starts [type] and ends it before Android has run it, then runs it with what it was asked, in order. */
    private fun <T : Service> endedAtOnce(type: Class<T>, start: (Context) -> Unit, stop: (Context) -> Unit) {
        start(app)
        stop(app)
        val asked = generateSequence(shadowOf(app)::getNextStartedService).filter { it.component?.className == type.name }.toList()
        assertEquals(2, asked.size)
        assertNull(shadowOf(app).nextStoppedService)

        val service = Robolectric.buildService(type).create().get()
        val _ = service.onStartCommand(asked[0], 0, 1)
        assertNotNull(shadowOf(service).lastForegroundNotification)
        assertFalse(shadowOf(service).isStoppedBySelf)

        val _ = service.onStartCommand(asked[1], 0, 2)
        assertEquals(2, shadowOf(service).stopSelfId)
    }

    @Test
    fun anAnswerThatEndsAtOnce() = endedAtOnce(ChatService::class.java, ChatService::start, ChatService::stop)

    @Test
    fun aVoiceConversationThatEndsAtOnce() = endedAtOnce(TalkService::class.java, TalkService::start, TalkService::stop)
}
