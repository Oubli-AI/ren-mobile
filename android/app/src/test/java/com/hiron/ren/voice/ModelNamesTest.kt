package com.hiron.ren.voice

import org.junit.Assert.assertEquals
import org.junit.Test

/** A model's name and maker from its id alone, by the same rules as Oubli desktop (its `lib/model-names.test.ts`). */
class ModelNamesTest {
    @Test
    fun aModelIdReadsAsItsName() {
        val names = mapOf(
            "mistral-5-flash" to "Mistral 5 Flash", "claude-opus-4-6" to "Claude Opus 4.6", "gpt-6.2-sol" to "GPT 6.2 Sol",
            "z-ai/glm-5.3-flash" to "GLM 5.3 Flash", "minimaxai/minimax-m3.1-flash" to "MiniMax M3.1 Flash", "music_v2_5" to "Music V2.5",
            "gemini-4-argon" to "Gemini 4 Argon",
            "openai/gpt-oss-120b" to "GPT OSS 120B", "google/gemma-4-26B-A4B-it" to "Gemma 4 26B A4B IT", "mistralai/mistral-large-4-1t-a52b" to "Mistral Large 4 1T A52B",
            "nvidia/nemotron-3.5-bolt-e4b" to "Nemotron 3.5 Bolt E4B", "poolside/laguna-xs-2.1" to "Laguna XS 2.1",
            // As Mistral lists other companies' models, and the ones somebody tuned there.
            "zai-glm-5-3-flash" to "GLM 5.3 Flash", "deepseek-v4-1-flash-1017" to "DeepSeek V4.1 Flash 1017",
            "ft:mistral-small-latest:1a2b3c4d:20250811:5e6f7a8b" to "Mistral Small Latest Tuned 2025-08-11",
            // Without the dot of their version, as ElevenLabs lists them.
            "qwen36-35b-a3b" to "Qwen3.6 35B A3B", "qwen35-397b-a17b" to "Qwen3.5 397B A17B", "qwen4-35b-a3b" to "Qwen4 35B A3B", "qwen3-4b" to "Qwen3 4B",
            "glm-52" to "GLM 5.2", "deepseek-v41-flash" to "DeepSeek V4.1 Flash", "deepseek-v41-flash-1214" to "DeepSeek V4.1 Flash 1214",
            "nemotron-35-super-vl-nvfp4" to "Nemotron 3.5 Super VL NVFP4",
            // Fixed releases keep their day.
            "gpt-5.5-2026-04-23" to "GPT 5.5 2026-04-23", "claude-haiku-4-5@20251001" to "Claude Haiku 4.5 2025-10-01",
        )
        names.forEach { (id, name) -> assertEquals(name, readableModelName(id)) }
    }

    @Test
    fun aModelBelongsToWhoeverItsIdNamesElseToTheCompanyItIsListedUnder() {
        assertEquals(Maker("openai", "OpenAI"), makerOf("gpt-6.2-sol"))
        assertEquals(Maker("zai", "Z.ai"), makerOf("zai-glm-5-3-flash", "mistral"))
        assertEquals(Maker("nvidia", "NVIDIA"), makerOf("nvidia/llama-3.1-nemoguard-8b-topic-control", "nim"))
        assertEquals(Maker("mistral", "Mistral"), makerOf("labs-leanstral-2603", "mistral"))
        assertEquals(Maker("mistral", "Mistral"), makerOf("ft:mistral-small-latest:1a2b3c4d:20250811:5e6f7a8b"))
        assertEquals(Maker("stepfun-ai", "StepFun"), makerOf("stepfun-ai/step-5-preview", "nim"))
        assertEquals(Maker("ibm", "IBM"), makerOf("ibm/granite-5"))
    }

    @Test
    fun modelsStandUnderTheirMakersMostFirstSingleOnesTogetherAtTheEnd() {
        val models = listOf("glm-52", "gpt-5.5", "claude-opus-5", "qwen3-4b", "claude-haiku-5-5", "gpt-6.2-sol", "gpt-6.3-astra")
        assertEquals(
            listOf("OpenAI" to listOf("gpt-5.5", "gpt-6.2-sol", "gpt-6.3-astra"), "Anthropic" to listOf("claude-opus-5", "claude-haiku-5-5"), null to listOf("glm-52", "qwen3-4b")),
            byMaker(models) { makerOf(it) }.map { (maker, made) -> maker?.name to made },
        )
    }

    @Test
    fun sizesAndLevelsReadAsWords() {
        assertEquals(listOf("272K", "131K", "1M", "1M", "2.5M"), listOf(272_000L, 131_072L, 1_000_000L, 1_048_576L, 2_500_000L).map(::contextSize))
        assertEquals(listOf("Extra high", "Max", "Standard"), listOf("xhigh", "max", "standard").map(::levelName))
    }
}
