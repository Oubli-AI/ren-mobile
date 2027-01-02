package com.hiron.ren.testing

import android.content.Context
import androidx.core.content.edit
import okhttp3.Interceptor
import okhttp3.Protocol
import okhttp3.Request
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import okio.Buffer
import org.json.JSONObject
import java.net.UnknownHostException
import java.util.Collections
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** Takes the app's pass to Oubli's server away, so a test that shows the agent panel never has the live server build an agent. */
fun Context.withoutPass(): Unit = getSharedPreferences("ren", Context.MODE_PRIVATE).edit(commit = true) { putString("gemini_token", "") }

/**
 * Stands where Oubli's server stands for the model picker: every provider's models and levels (`resources/models`, as the
 * providers listed them), and what is picked for the owner's two ElevenLabs agents. Anything else gets an empty answer.
 */
class OubliServer : Interceptor {
    /** What was asked of it, as "GET /models". */
    val asked: MutableList<String> = Collections.synchronizedList(mutableListOf())

    /** What each ElevenLabs agent runs on for the person here; the owner's settings until something is picked. */
    val kept: MutableMap<String, JSONObject> = ConcurrentHashMap(OWNERS.mapValues { JSONObject(it.value) })

    /** Why a pick, or a model's levels, are refused, in the provider's words. */
    @Volatile
    var refusal: String? = null

    /** Whether it can't be reached at all. */
    @Volatile
    var down: Boolean = false

    /** Holds every pick back until it is open. */
    @Volatile
    var gate: CountDownLatch = CountDownLatch(0)

    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        if (down) throw UnknownHostException("Unable to resolve host")
        asked += "${request.method} ${request.url.encodedPath}"
        val (code, body) = answer(request, request.url.pathSegments)
        return Response.Builder().request(request).protocol(Protocol.HTTP_1_1).code(code).message("").body(body.toResponseBody()).build()
    }

    private fun answer(request: Request, path: List<String>): Pair<Int, String> {
        val kind = path.getOrNull(1).orEmpty()
        return when {
            path == listOf("models") -> 200 to list("oubli")
            path.first() == "models" -> refusal?.let { 502 to JSONObject().put("detail", it).toString() } ?: (200 to """{"efforts": ["low", "medium", "high"]}""")
            path.first() != "elevenlabs" -> 202 to ""
            request.method == "PUT" -> {
                val _ = gate.await(10, TimeUnit.SECONDS)
                refusal?.let { return 502 to JSONObject().put("detail", it).toString() }
                kept[kind] = JSONObject(Buffer().also { checkNotNull(request.body).writeTo(it) }.readUtf8()).getJSONObject("settings")
                204 to ""
            }
            path.last() == "session" -> 200 to JSONObject().put(if (kind == "voice") "conversationToken" else "signedUrl", "opens ${kept.getValue(kind).getString("llm")}").toString()
            else -> 200 to """{"models": ${list("elevenlabs")}, "realtime": ["eleven_realtime_v1_max", "eleven_realtime_v1_mini"], "default": ${OWNERS.getValue(kind)}, "mine": ${kept.getValue(kind)}}"""
        }
    }

    private fun list(name: String) = checkNotNull(javaClass.getResource("/models/$name.json")).readText()

    private companion object {
        val OWNERS = mapOf(
            "text" to """{"llm": "gpt-6.2-sol", "reasoning_effort": "max", "service_tier": "standard", "backup_llm_config": {"preference": "override", "order": ["gemini-4-neon", "gemini-4-hydrogen"]}, "cascade_timeout_seconds": 15.0, "realtime_model": null}""",
            "voice" to """{"llm": "gpt-6-astra", "reasoning_effort": null, "service_tier": "standard", "backup_llm_config": {"preference": "override", "order": ["gemini-4-argon", "gpt-6.1-sol"]}, "cascade_timeout_seconds": 4.0, "realtime_model": "eleven_realtime_v1_max"}""",
        )
    }
}
