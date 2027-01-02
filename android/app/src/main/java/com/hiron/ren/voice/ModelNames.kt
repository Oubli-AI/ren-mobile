package com.hiron.ren.voice

import kotlin.math.roundToInt

/*
 * A model's readable name and who makes it, both from its id: neither the providers' catalogues nor ElevenLabs' list
 * names them. The rules are Oubli desktop's (`lib/model-names.ts`).
 */

private val SPECIAL_WORDS = mapOf("deepseek" to "DeepSeek", "minimax" to "MiniMax", "stepfun" to "StepFun")

/** Written in capitals: abbreviations, and sizes ("35b" of parameters, "a3b" of them active). */
private val CAPITALS = Regex("cli|fim|glm|gpt|it|nvfp4|ocr|oss|tts|ttv|vl|xs|[ae]?\\d+[bt]", RegexOption.IGNORE_CASE)

/** A model somebody tuned at Mistral: the model it comes from, whose it is, the day, and its job. */
private val TUNED = Regex("""^ft:([^:]+):[^:]*:(\d{8}):.*$""")

/** A fixed release's day at the end of an id: `-2026-04-23`, `@20251001`. */
private val RELEASED = Regex("""[-@](\d{4})-?(\d{2})-?(\d{2})$""")

/** Families ElevenLabs writes without the dot of their version ("qwen36-35b-a3b" is Qwen3.6 35B A3B). */
private val DOTLESS = Regex("""^((?:qwen|glm-|deepseek-v|nemotron-)\d)(\d)(?=-|$)""")

internal fun readableModelName(listed: String): String {
    val id = listed.replace(TUNED, "$1-tuned-$2")
    val released = RELEASED.find(id)?.groupValues.orEmpty().drop(1).joinToString("-")
    // Mistral lists Z.ai's models as "zai-glm-5-3", and DeepSeek's V4.1 as "deepseek-v4-1".
    val name = id.substringAfter('/').replace(RELEASED, "").removePrefix("zai-").replace(DOTLESS, "$1.$2").replace(Regex("""(v\d)-(?=\d(?:-|$))"""), "$1.")
    // ElevenLabs writes its ids with underscores ("music_v2_5").
    val words = name.replace(Regex("""(\d)_(?=\d)"""), "$1.").split('-', '_')
    val named = mutableListOf<String>()
    var version = false
    for (word in words) {
        val number = word.isNotEmpty() && word.all(Char::isDigit)
        if (number && version) named[named.lastIndex] += ".$word"
        else named += SPECIAL_WORDS[word.lowercase()] ?: if (CAPITALS.matches(word)) word.uppercase() else word.replaceFirstChar(Char::uppercase)
        version = number
    }
    return (named + released).filter { it.isNotEmpty() }.joinToString(" ")
}

/** Who makes a model: their name, and the id their logo goes by. */
internal data class Maker(val id: String, val name: String)

private val MAKERS = listOf(
    Maker("openai", "OpenAI") to listOf("gpt", "openai"),
    Maker("google", "Google") to listOf("gemini", "gemma", "google"),
    Maker("anthropic", "Anthropic") to listOf("claude", "anthropic"),
    Maker("mistral", "Mistral") to listOf("mistral", "codestral", "devstral", "magistral", "ministral", "pixtral", "voxtral"),
    Maker("xai", "xAI") to listOf("grok", "xai", "x-ai"),
    Maker("deepseek", "DeepSeek") to listOf("deepseek"),
    Maker("alibaba", "Qwen") to listOf("qwen", "alibaba"),
    Maker("zai", "Z.ai") to listOf("glm", "zai", "z-ai", "zhipu"),
    Maker("moonshotai", "Moonshot AI") to listOf("kimi", "moonshot"),
    Maker("minimax", "MiniMax") to listOf("minimax"),
    Maker("nvidia", "NVIDIA") to listOf("nemotron", "nvidia"),
    Maker("meta", "Meta") to listOf("llama", "meta"),
    Maker("elevenlabs", "ElevenLabs") to listOf("eleven"),
    Maker("thinkingmachines", "Thinking Machines") to listOf("thinkingmachines"),
)

/** The maker of a model: whoever its id names ("z-ai/glm-5.3-flash", "zai-glm-5-3-flash"), else the company it is listed under. */
internal fun makerOf(id: String, listedUnder: String = ""): Maker {
    val owner = if ('/' in id) id.substringBefore('/') else ""
    for (name in listOf(owner.ifEmpty { id.removePrefix("ft:") }, listedUnder)) {
        MAKERS.firstOrNull { (_, starts) -> starts.any { name.startsWith(it, ignoreCase = true) } }?.let { return it.first }
    }
    val other = owner.ifEmpty { listedUnder }.ifEmpty { id }
    val name = other.replace(Regex("[-_]?ai$", RegexOption.IGNORE_CASE), "").ifEmpty { other }
    return Maker(other.lowercase(), if (name.length <= 3) name.uppercase() else readableModelName(name))
}

/** Models in groups by maker, the one with most first. Makers of a single model share the last group, which names none. */
internal fun <T> byMaker(models: List<T>, maker: (T) -> Maker): List<Pair<Maker?, List<T>>> {
    val (several, single) = models.groupBy(maker).entries.partition { it.value.size > 1 }
    return several.sortedByDescending { it.value.size }.map { it.key to it.value } +
        listOf(null to single.flatMap { it.value }).filter { it.second.isNotEmpty() }
}

/** A context window as people write it: 272K, 1M. */
internal fun contextSize(tokens: Long): String {
    val tenths = (tokens / 100_000.0).roundToInt()
    return if (tokens < 1_000_000) "${(tokens / 1000.0).roundToInt()}K" else if (tenths % 10 == 0) "${tenths / 10}M" else "${tenths / 10}.${tenths % 10}M"
}

/** A reasoning level or speed in words. */
internal fun levelName(level: String): String = if (level == "xhigh") "Extra high" else level.replaceFirstChar(Char::uppercase)
