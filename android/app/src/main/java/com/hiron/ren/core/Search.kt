package com.hiron.ren.core

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.channels.trySendBlocking
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.takeWhile
import kotlinx.coroutines.runInterruptible
import kotlinx.serialization.DeserializationStrategy
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.sse.EventSource
import okhttp3.sse.EventSourceListener
import okhttp3.sse.EventSources
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException

/** Brave's search endpoints, one for each of the agents' search tools; [wire] is its name on the chat page. */
public enum class SearchKind(public val wire: String, internal val path: String, internal val response: DeserializationStrategy<SearchResponse>) {
    // With Brave's default, descriptions carry highlight markup.
    Web("web", "web/search?text_decorations=false", WebSearchApiResponse.serializer()),
    News("news", "news/search", NewsSearchApiResponse.serializer()),
    Images("images", "images/search", ImageSearchApiResponse.serializer()),
    Videos("videos", "videos/search", VideoSearchApiResponse.serializer()),
    Places("places", "local/place_search", LocalPlaceSearchApiResponse.serializer()),
    Context("context", "llm/context?enable_source_metadata=true", LlmContextApiResponse.serializer()),
    Answers("answers", "chat/completions", Answer.serializer()),
}

/** What Brave answered: its own types and names (its openapi.json), with the fields the chat shows and the agents read. */
@Serializable
public sealed interface SearchResponse {
    /** Absent from Brave's place, page-text and answer responses. */
    public val query: Query? get() = null
}

@Serializable
public data class Query(val original: String, val altered: String?) {
    /** The query Brave ran: its spellchecker's when that changed it. */
    val ran: String get() = altered ?: original
}

@Serializable
@SerialName("search")
public data class WebSearchApiResponse(override val query: Query?, val web: Search?) : SearchResponse

@Serializable
public data class Search(val results: List<SearchResult>)

@Serializable
@SerialName("news")
public data class NewsSearchApiResponse(override val query: Query, val results: List<SearchResult> = emptyList()) : SearchResponse

@Serializable
public data class SearchResult(val title: String, val url: String, val description: String?, val age: String?, val profile: Profile?)

@Serializable
public data class Profile(val name: String)

@Serializable
@SerialName("images")
public data class ImageSearchApiResponse(override val query: Query, val results: List<ImageResult>) : SearchResponse

/** [url] is the page the image is on; [properties] has the full-size image. */
@Serializable
public data class ImageResult(val title: String?, val url: String?, val source: String?, val thumbnail: Thumbnail?, val properties: ImageProperties?)

@Serializable
public data class Thumbnail(val src: String?)

@Serializable
public data class ImageProperties(val url: String?, val width: Int?, val height: Int?)

@Serializable
@SerialName("videos")
public data class VideoSearchApiResponse(override val query: Query, val results: List<VideoResult> = emptyList()) : SearchResponse

@Serializable
public data class VideoResult(val title: String, val url: String, val description: String?, val age: String?, val video: VideoData?, val thumbnail: Thumbnail?)

@Serializable
public data class VideoData(val duration: String?, val views: Long?, val creator: String?)

@Serializable
@SerialName("locations")
public data class LocalPlaceSearchApiResponse(val results: List<LocationResult>?) : SearchResponse

/** [coordinates] are latitude and longitude. */
@Serializable
public data class LocationResult(
    val title: String,
    val url: String,
    val coordinates: List<Double>?,
    @SerialName("postal_address") val postalAddress: PostalAddress?,
    val contact: Contact?,
    val rating: Rating?,
    @SerialName("price_range") val priceRange: String?,
    @SerialName("opening_hours") val openingHours: OpeningHours?,
    val distance: Distance?,
)

@Serializable
public data class PostalAddress(val displayAddress: String)

@Serializable
public data class Contact(val telephone: String?)

@Serializable
public data class Rating(val ratingValue: Double, val bestRating: Double, val reviewCount: Int?)

@Serializable
public data class OpeningHours(@SerialName("current_day") val currentDay: List<DayOpeningHours>?)

@Serializable
public data class DayOpeningHours(val opens: String, val closes: String)

@Serializable
public data class Distance(val value: Double, val units: String)

/** Page text; [sources] is keyed by the pages' URLs. */
@Serializable
@SerialName("context")
public data class LlmContextApiResponse(val grounding: LlmContext = LlmContext(), val sources: Map<String, Source> = emptyMap()) : SearchResponse

@Serializable
public data class LlmContext(val generic: List<LlmContextItem> = emptyList())

@Serializable
public data class LlmContextItem(val url: String = "", val title: String = "", val snippets: List<String> = emptyList())

@Serializable
public data class Source(@SerialName("site_name") val siteName: String?)

/** A streamed answer: its text, with each citation as the link Brave's own example makes of it, and the pages it cites. */
@Serializable
@SerialName("answer")
public data class Answer(val text: String, val citations: List<Citation>) : SearchResponse

@Serializable
public data class Citation(val number: Int, val url: String, val snippet: String?)

/** One event of a streamed answer. */
@Serializable
private data class OpenAiChatResponse(val choices: List<ChoiceChunk>)

@Serializable
private data class ChoiceChunk(val delta: Delta)

@Serializable
private data class Delta(val content: String?)

/** What a search tool found, under the query Brave ran, or the agent's own where Brave's response has none. */
public data class SearchResults(val query: String, val response: SearchResponse)

/**
 * Brave's Search API (https://api-dashboard.search.brave.com/llms.txt), called straight from the phone with the user's
 * keys: the Search plan's, and the Answers plan's for [SearchKind.Answers]. The agent's parameters are Brave's own and go
 * as they are, so Brave's defaults, limits and refusals apply. Nothing is kept: Brave prohibits retaining API results.
 */
public class BraveSearch(private val http: OkHttpClient, private val searchKey: () -> String, private val answersKey: () -> String) {
    /** [kind]'s answer to the query [parameters]; throws Brave's own words when it refuses. */
    public suspend fun search(kind: SearchKind, parameters: Map<String, Any>): SearchResponse {
        if (kind == SearchKind.Answers) return answer(parameters["q"])
        val url = (API + kind.path).toHttpUrl().newBuilder()
        parameters.forEach { (name, value) -> val _ = url.addQueryParameter(name, value.toString()) }
        val request = Request.Builder().url(url.build()).header(KEY, searchKey()).build()
        return runInterruptible(Dispatchers.IO) {
            http.newCall(request).execute().use { response ->
                if (!response.isSuccessful) throw refusal(response)
                JSON.decodeFromString(kind.response, checkNotNull(response.body).string())
            }
        }
    }

    /** Brave sends citations only on a stream, each `<citation>` whole in one event; other tags are to be skipped. */
    private suspend fun answer(question: Any?): Answer {
        val body = JSONObject().put("messages", JSONArray().put(JSONObject().put("role", "user").put("content", question)))
            .put("stream", true).put("enable_citations", true)
        val request = Request.Builder().url(API + SearchKind.Answers.path).header(KEY, answersKey()).header("Accept", "application/json")
            .post(body.toString().toRequestBody("application/json".toMediaType())).build()
        val text = StringBuilder()
        val citations = mutableListOf<Citation>()
        events(request).takeWhile { it != "[DONE]" }.collect { event ->
            val content = JSON.decodeFromString<OpenAiChatResponse>(event).choices.firstOrNull()?.delta?.content.orEmpty()
            if (content.startsWith("<citation>")) {
                val citation = JSON.decodeFromString<Citation>(content.removeSurrounding("<citation>", "</citation>"))
                citations += citation
                text.append("[${citation.number}](${citation.url})")
            } else if (!content.startsWith("<")) {
                text.append(content)
            }
        }
        return Answer(text.toString(), citations.distinctBy { it.number })
    }

    private fun events(request: Request): Flow<String> = callbackFlow {
        val source = EventSources.createFactory(http).newEventSource(
            request,
            object : EventSourceListener() {
                override fun onEvent(eventSource: EventSource, id: String?, type: String?, data: String) {
                    val _ = trySendBlocking(data)
                }

                override fun onClosed(eventSource: EventSource) {
                    val _ = close()
                }

                override fun onFailure(eventSource: EventSource, t: Throwable?, response: Response?) {
                    val _ = close(t ?: response?.let(::refusal))
                }
            },
        )
        awaitClose { source.cancel() }
    }

    private fun refusal(response: Response) = IOException("Brave answered ${response.code}: ${response.body?.string()}")

    public companion object {
        private const val API = "https://api.search.brave.com/res/v1/"
        private const val KEY = "X-Subscription-Token"

        /** New response fields can come at any time (Brave's versioning guide); an absent one is null. */
        internal val JSON = Json {
            ignoreUnknownKeys = true
            explicitNulls = false
        }
    }
}
