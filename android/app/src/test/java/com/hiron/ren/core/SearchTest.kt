package com.hiron.ren.core

import com.hiron.ren.ui.ChatPage
import com.hiron.ren.voice.SearchTools
import kotlinx.coroutines.runBlocking
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Request
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import okio.Buffer
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File
import java.io.IOException

/** Brave's endpoints, answered with real Brave responses (web/src/data) and the examples in Brave's documentation. No search is run. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class SearchTest {
    private val asked = mutableListOf<Request>()
    private var state = RenState()

    private fun brave(body: String, type: String = "application/json", code: Int = 200): BraveSearch {
        val http = OkHttpClient.Builder().addInterceptor { chain ->
            asked += chain.request()
            Response.Builder().request(chain.request()).protocol(Protocol.HTTP_1_1).code(code).message("").body(body.toResponseBody(type.toMediaType())).build()
        }
        return BraveSearch(http.build(), { "search-key" }, { "answers-key" })
    }

    private fun recorded(name: String) = File("../web/src/data/$name.json").readText()

    /** What the tool [name] answers the agent, and the step it leaves on the chat page. */
    private fun call(name: String, brave: BraveSearch, vararg parameters: Pair<String, Any>): Pair<JSONObject, JSONObject> {
        val answer = runBlocking { SearchTools.call(name, mapOf(*parameters), brave) { state = it(state) } }
        val parts = JSONObject(ChatPage.payload(state)).getJSONArray("messages").getJSONObject(0).getJSONArray("parts")
        return JSONObject(answer) to parts.getJSONObject(parts.length() - 1)
    }

    @Test
    fun theAgentsParametersGoToBraveAsTheyAre() {
        val _ = call("web_search", brave(recorded("um")), "q" to "utilization management", "count" to 3, "freshness" to "pw")
        val _ = call("news_search", brave(recorded("bills")), "q" to "The Buffalo Bills")
        val (web, news) = asked
        assertEquals("https://api.search.brave.com/res/v1/web/search?text_decorations=false&q=utilization%20management&count=3&freshness=pw", web.url.toString())
        assertEquals("https://api.search.brave.com/res/v1/news/search?q=The%20Buffalo%20Bills", news.url.toString())
        assertEquals(listOf("search-key", "search-key"), asked.map { it.header("X-Subscription-Token") })
    }

    @Test
    fun pagesAndNewsShowTheirSource() {
        val (answer, step) = call("web_search", brave(recorded("local")), "q" to "events")
        assertEquals("search", answer.getString("type"))
        assertEquals(20, answer.getJSONObject("web").getJSONArray("results").length())
        assertEquals("“Upcoming Events in Salt Lake City”", step.getString("detail"))
        assertEquals(20, step.getJSONArray("links").length())
        val news = call("news_search", brave(recorded("bills")), "q" to "bills").second.getJSONArray("links").getJSONObject(0)
        assertEquals("nytimes.com", news.getString("name"))
    }

    @Test
    fun picturesAndVideosGoOnTheStep() {
        val picture = """{"title":"Golden Gate","url":"https://a.example/p","source":"a.example","thumbnail":{"src":"https://a.example/t.jpg","width":500,"height":300},"properties":{"url":"https://a.example/full.jpg","width":1600,"height":900}}"""
        val (_, step) = call("image_search", brave("""{"type":"images","query":{"original":"bridge"},"results":[$picture],"extra":{"might_be_offensive":false}}"""), "q" to "bridge")
        assertEquals("https://a.example/t.jpg", step.getJSONArray("pictures").getJSONObject(0).getString("thumbnail"))
        assertEquals("https://a.example/full.jpg", ChatPage.image(state, step.getString("id"), 1)?.properties?.url)
        val (answer, videos) = call("video_search", brave(recorded("video")), "q" to "ai")
        assertEquals("11:38", videos.getJSONArray("videos").getJSONObject(0).getString("duration"))
        assertEquals("AI Uncovered", answer.getJSONArray("results").getJSONObject(0).getJSONObject("video").getString("creator"))
    }

    @Test
    fun aPlaceOpensOnTheMap() {
        val places = JSONObject(recorded("local")).getJSONObject("locations").toString()
        val (answer, step) = call("place_search", brave(places), "location" to "salt lake city ut united states")
        assertEquals("location=salt%20lake%20city%20ut%20united%20states", asked.single().url.encodedQuery)
        assertEquals("536 W 100 S, Salt Lake City, UT 84101", answer.getJSONArray("results").getJSONObject(0).getJSONObject("postal_address").getString("displayAddress"))
        assertEquals("geo:0,0?q=40.767692499999995,-111.9066226(The%20Complex)", step.getJSONArray("links").getJSONObject(0).getString("url"))
        assertTrue(step.isNull("detail"))
    }

    @Test
    fun pageTextComesWholeWithItsSite() {
        val text = "Relevant text chunk extracted from the page... ".repeat(100)
        val body = JSONObject("""{"grounding":{"generic":[{"url":"https://example.com/page","title":"Page Title","snippets":[]}],"map":[]},"sources":{"https://example.com/page":{"title":"Page Title","hostname":"example.com","site_name":"Example"}}}""")
        body.getJSONObject("grounding").getJSONArray("generic").getJSONObject(0).getJSONArray("snippets").put(text)
        val (answer, step) = call("llm_context", brave(body.toString()), "q" to "pages", "maximum_number_of_tokens" to 32768)
        assertEquals("enable_source_metadata=true&q=pages&maximum_number_of_tokens=32768", asked.single().url.encodedQuery)
        assertEquals(text, answer.getJSONObject("grounding").getJSONArray("generic").getJSONObject(0).getJSONArray("snippets").getString(0))
        assertEquals("Example", step.getJSONArray("links").getJSONObject(0).getString("name"))
        assertEquals("“pages”", step.getString("detail"))
    }

    @Test
    fun anAnswerReadsAsBravesExampleDoesAndListsItsSources() {
        fun event(content: String) = "data: " + JSONObject("""{"object":"chat.completion.chunk","choices":[{"delta":{"role":"assistant"}}]}""")
            .apply { val _ = getJSONArray("choices").getJSONObject(0).getJSONObject("delta").put("content", content) } + "\n\n"
        val cited = """<citation>{"start_index": 0, "end_index": 10, "number": 1, "url": "https://rome.example/", "favicon": "", "snippet": "Founded in 753 BC"}</citation>"""
        val stream = event("Rome was founded") + event(cited) + event(" in 753 BC") + event(cited) + event("""<usage>{"X-Request-Requests": 1}</usage>""") + "data: [DONE]\n\n"
        val (answer, step) = call("answers", brave(stream, "text/event-stream"), "q" to "History of Rome")
        assertEquals("Rome was founded[1](https://rome.example/) in 753 BC[1](https://rome.example/)", answer.getString("text"))
        assertEquals(1, answer.getJSONArray("citations").length())
        assertEquals("Founded in 753 BC", step.getJSONArray("links").getJSONObject(0).getString("title"))
        val sent = Buffer().also { asked.single().body?.writeTo(it) }.readUtf8()
        assertEquals("""{"messages":[{"role":"user","content":"History of Rome"}],"stream":true,"enable_citations":true}""", sent)
        assertEquals("answers-key", asked.single().header("X-Subscription-Token"))
    }

    @Test
    fun aRefusalIsInBravesOwnWords() {
        val refusal = """{"type": "ErrorResponse", "error": {"id": "5d832250", "code": "SUBSCRIPTION_TOKEN_INVALID", "detail": "The provided API key is invalid.", "status": 422}, "time": 1663072993}"""
        listOf("web_search", "answers").forEach { tool ->
            val error = assertThrows(IOException::class.java) { val _ = call(tool, brave(refusal, code = 422), "q" to "rain") }
            assertEquals("Brave answered 422: $refusal", error.message)
        }
        assertTrue(state.messages.isEmpty())
    }
}
