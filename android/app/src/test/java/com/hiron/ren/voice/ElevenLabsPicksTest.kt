package com.hiron.ren.voice

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.hiron.ren.core.Settings
import com.hiron.ren.testing.OubliServer
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import okhttp3.OkHttpClient
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.util.concurrent.CountDownLatch

/** What a person picks for the owner's ElevenLabs agents, and what their next conversation opens on, with Oubli's server answered for. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class ElevenLabsPicksTest {
    private val settings = Settings(ApplicationProvider.getApplicationContext<Context>())
    private val server = OubliServer()

    private fun picks(mode: AgentMode = AgentMode.Text) =
        ElevenLabsPicks(mode, settings, OkHttpClient.Builder().addInterceptor(server).build(), CoroutineScope(Dispatchers.Default))

    private val ElevenLabsPicks.mine get() = checkNotNull(state.value.agent).mine

    private fun within(test: suspend CoroutineScope.() -> Unit) = runBlocking { withTimeout(10_000, test) }

    @Test
    fun someoneWhoPickedNothingTalksToTheOwnersAgent() = within {
        val picks = picks()
        assertNull(picks.session())
        // Once it is known, nothing more is asked.
        assertNull(picks.session())
        assertEquals(listOf("GET /elevenlabs/text"), server.asked)
    }

    @Test
    fun aPickShowsAtOnceAndAConversationWaitsForItAndOpensOnIt() = within {
        val picks = picks()
        picks.load()
        val owners = picks.mine
        server.gate = CountDownLatch(1)
        picks.save(owners.copy(llm = "gpt-5.5", effort = "low"))
        // Two more before the first is through: of those only the last goes out.
        picks.save(owners.copy(llm = "gpt-5.5", effort = "high"))
        picks.save(owners.copy(llm = "gpt-5.5", effort = "low", speed = "fast"))
        assertEquals("fast", picks.mine.speed)
        val opening = async(start = CoroutineStart.UNDISPATCHED) { picks.session() }
        server.gate.countDown()
        assertEquals(ElevenLabsSession(signedUrl = "opens gpt-5.5"), opening.await())
        assertEquals("fast", server.kept.getValue("text").getString("service_tier"))
        assertEquals(2, server.asked.count { it.startsWith("PUT") })
        assertEquals("GET /elevenlabs/text/session", server.asked.last())
        // The app opens on it the next time, before the server has answered.
        assertEquals(picks.mine, picks().mine)
    }

    @Test
    fun aConversationKeepsWhatItOpenedOn() = within {
        val picks = picks(AgentMode.Voice)
        assertNull(picks.opened)
        assertNull(picks.session())
        val owners = picks.mine
        picks.save(owners.copy(realtime = "eleven_realtime_v1_mini"))
        assertEquals(owners, picks.opened)
        assertEquals("opens gpt-6-astra", picks.session()?.conversationToken)
        assertEquals("eleven_realtime_v1_mini", picks.opened?.model)
    }

    @Test
    fun aRefusedPickGoesBackToWhatElevenLabsHasWithItsReason() = within {
        val picks = picks()
        picks.load()
        val owners = picks.mine
        server.refusal = "ElevenLabs: Reasoning effort is not supported for this LLM."
        picks.save(owners.copy(llm = "gpt-5.5"))
        assertEquals(server.refusal, picks.state.first { it.error != null }.error)
        assertEquals(owners, picks.mine)
        assertNull(picks.session())
    }

    @Test
    fun withoutAConnectionTheLastListStaysAndTheReasonIsInPlainWords() = within {
        val picks = picks()
        picks.load()
        server.down = true
        picks.load()
        assertEquals(StrandsAgent.COULD_NOT_REACH, picks.state.value.error)
        assertEquals("gpt-6.2-sol", picks.mine.llm)
        server.down = false
        picks.load()
        assertNull(picks.state.value.error)
    }

    @Test
    fun anotherPersonStartsFromTheirOwnPicks() = within {
        val picks = picks()
        picks.load()
        val owners = picks.mine
        picks.save(owners.copy(llm = "gpt-5.5"))
        assertEquals("opens gpt-5.5", picks.session()?.signedUrl)
        settings.oubliUserId = "0d0c2f5e-6a1b-4c3d-9e8f-7a6b5c4d3e2f"
        server.kept["text"] = JSONObject(server.kept.getValue("text").toString()).put("llm", owners.llm)
        assertNull(picks.session())
        assertEquals(settings.oubliUserId, picks.state.value.userId)
    }
}
