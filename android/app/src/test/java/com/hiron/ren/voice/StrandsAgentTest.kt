package com.hiron.ren.voice

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.hiron.ren.core.Settings
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Request
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import okio.Buffer
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** What the phone tells Oubli's server of a chat before its first message (`POST /chat`, `action` `prepare`). */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class StrandsAgentTest {
    private val app = ApplicationProvider.getApplicationContext<Context>()
    private val settings = Settings(app)
    private val requests = LinkedBlockingQueue<Request>()
    private val http = OkHttpClient.Builder().addInterceptor { chain ->
        requests.put(chain.request())
        Response.Builder().request(chain.request()).protocol(Protocol.HTTP_1_1).code(202).message("Accepted").body("".toResponseBody()).build()
    }.build()
    private var account = ""
    private val agent = StrandsAgent(app, settings, http, {}, CoroutineScope(Dispatchers.Default)) { account }

    private fun announced(): JSONObject {
        agent.prepare()
        val request = checkNotNull(requests.poll(10, TimeUnit.SECONDS)) { "nothing was announced" }
        assertEquals("POST /chat", "${request.method} ${request.url.encodedPath}")
        assertEquals(settings.geminiToken, request.header("X-Ren-Token"))
        val body = JSONObject(Buffer().also { checkNotNull(request.body).writeTo(it) }.readUtf8())
        assertEquals("prepare", body.getString("action"))
        assertEquals("phone", body.getString("device"))
        assertFalse(body.has("message"))
        return body
    }

    @Test
    fun theOpenChatFollowsWhatIsChosenUntilItsFirstMessage() {
        val opened = announced()
        assertEquals("mistral", opened.getString("provider"))
        assertEquals(settings.userId, opened.getString("user_id"))

        settings.setTextModel(Provider.Mistral, "mistral-large-4")
        settings.setEffort(Provider.Mistral, "high")
        settings.workFolder = "~/Projects/app"
        val changed = announced()
        assertEquals(opened.getString("session_id"), changed.getString("session_id"))
        assertEquals("mistral-large-4", changed.getString("model"))
        assertEquals("high", changed.getString("reasoning_effort"))
        assertEquals("~/Projects/app", changed.getString("work"))

        // Back to the defaults: each is said, since the server keeps what an announcement leaves out.
        settings.setTextModel(Provider.Mistral, null)
        settings.workFolder = null
        val back = announced()
        assertEquals("", back.getString("model"))
        assertTrue(back.has("reasoning_effort") && back.isNull("reasoning_effort"))
        assertTrue(back.has("work") && back.isNull("work"))
    }

    @Test
    fun aNewChatAndAnotherAccountAreAnnouncedAsTheirOwn() {
        val first = announced()
        account = "0d0c2f5e-6a1b-4c3d-9e8f-7a6b5c4d3e2f"
        assertEquals(account, announced().getString("user_id"))
        agent.newConversation()
        assertNotEquals(first.getString("session_id"), announced().getString("session_id"))
    }

    @Test
    fun elevenLabsAgentsAreNotTheServersToBuild() {
        settings.provider = Provider.ElevenLabs
        agent.prepare()
        settings.provider = Provider.DeepSeek
        assertEquals("deepseek", announced().getString("provider"))
        assertTrue(requests.isEmpty())
    }
}
