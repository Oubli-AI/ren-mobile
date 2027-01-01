package com.hiron.ren.voice

import com.hiron.ren.core.BraveSearch
import com.hiron.ren.core.RenState
import com.hiron.ren.core.RenStore
import com.hiron.ren.core.SearchKind
import com.hiron.ren.core.SearchResponse
import com.hiron.ren.core.SearchResults
import io.elevenlabs.ClientTool
import io.elevenlabs.ClientToolResult

/** The agents' seven search tools, as client tools and on the phone's MCP server: each is one of Brave's endpoints. */
public object SearchTools {
    public val NAMES: Map<String, SearchKind> = mapOf(
        "web_search" to SearchKind.Web, "news_search" to SearchKind.News, "image_search" to SearchKind.Images,
        "video_search" to SearchKind.Videos, "place_search" to SearchKind.Places, "answers" to SearchKind.Answers,
        "llm_context" to SearchKind.Context,
    )

    public fun build(search: BraveSearch, update: ((RenState) -> RenState) -> Unit): Map<String, ClientTool> = NAMES.keys.associateWith { name ->
        object : ClientTool {
            override suspend fun execute(parameters: Map<String, Any>): ClientToolResult = ClientToolResult.success(call(name, parameters, search, update))
        }
    }

    /** Runs the search tool [name], puts what it found on the tool's step in the chat and answers the agent with Brave's response. */
    public suspend fun call(name: String, parameters: Map<String, Any>, search: BraveSearch, update: ((RenState) -> RenState) -> Unit): String {
        val response = search.search(NAMES.getValue(name), parameters)
        val query = response.query?.ran ?: parameters["q"]?.toString().orEmpty()
        update { RenStore.searched(it, name, SearchResults(query, response)) }
        return BraveSearch.JSON.encodeToString(SearchResponse.serializer(), response)
    }
}
