package com.hiron.ren.voice

import org.junit.Assert.assertEquals
import org.junit.Test

/** What a pick for an ElevenLabs agent does to its other settings, by the same rules as Oubli desktop (its `lib/elevenlabs-agents.test.ts`). */
class ElevenLabsModelsTest {
    private val owners = ElevenLabsSettings("gpt-6.2-sol", "max", "standard", Backups.Mine(listOf("gemini-4-neon", "gemini-4-hydrogen")), 15.0, realtime = null)

    private fun model(llm: String, levels: List<String>?, speeds: List<String> = listOf("standard")) = ElevenLabsModel(llm, fixed = false, 1, images = true, levels, speeds)

    private fun agent(mine: ElevenLabsSettings = owners, own: ElevenLabsSettings = owners) = ElevenLabsAgent(
        listOf(
            model("gpt-6.2-sol", listOf("none", "low", "medium", "high", "xhigh", "max"), listOf("standard", "fast")),
            model("gemini-4-argon", listOf("minimal", "low", "medium", "high"), listOf("standard", "fast")),
            model("claude-haiku-4-5", null),
        ),
        listOf("eleven_realtime_v1_max", "eleven_realtime_v1_mini"), own, mine,
    )

    @Test
    fun aModelNeverStartsWithoutThinkingAndOffersNoSuchLevel() {
        assertEquals(listOf(listOf("low", "medium", "high", "xhigh", "max"), listOf("low", "medium", "high"), emptyList()), agent().models.map { it.levels })
        assertEquals("high", agent().withModel("gemini-4-argon", AgentMode.Text).effort)
        assertEquals("low", agent().withModel("gemini-4-argon", AgentMode.Voice).effort)
        // The level stays where the next model has it; a model without levels is sent none.
        assertEquals("medium", agent(owners.copy(effort = "medium")).withModel("gemini-4-argon", AgentMode.Text).effort)
        assertEquals(null, agent().withModel("claude-haiku-4-5", AgentMode.Text).effort)
    }

    @Test
    fun theFastSpeedStaysOnlyWhereTheNextModelHasIt() {
        val fast = agent(owners.copy(speed = "fast"))
        assertEquals("fast", fast.withModel("gemini-4-argon", AgentMode.Text).speed)
        assertEquals("standard", fast.withModel("claude-haiku-4-5", AgentMode.Text).speed)
    }

    @Test
    fun theOwnersModelBringsBackTheOwnersLevelAndSpeed() {
        val away = agent(owners.copy(speed = "fast")).withModel("claude-haiku-4-5", AgentMode.Text)
        assertEquals(owners, agent(away).withModel("gpt-6.2-sol", AgentMode.Text))
    }

    @Test
    fun aVoiceRunsOnARealtimeModelOrOnAnLlmOfItsOwn() {
        val live = owners.copy(realtime = "eleven_realtime_v1_max", effort = null)
        assertEquals("eleven_realtime_v1_max", live.model)
        val mini = agent(live, live).withModel("eleven_realtime_v1_mini", AgentMode.Voice)
        assertEquals(live.copy(realtime = "eleven_realtime_v1_mini"), mini)
        val own = agent(mini, live).withModel("gemini-4-argon", AgentMode.Voice)
        assertEquals(listOf("gemini-4-argon", null, "low"), listOf(own.model, own.realtime, own.effort))
        assertEquals(live, agent(own, live).withModel("eleven_realtime_v1_max", AgentMode.Voice))
    }

    @Test
    fun theOwnersBackupsStepInForAModelElevenLabsPicksNoneFor() {
        val grok = model("grok-4.7", listOf("low", "medium", "high", "xhigh")).copy(biller = "xAI")
        fun picked(backups: Backups) = agent(owners.copy(backups = backups)).let { it.copy(models = it.models + grok) }.withModel(grok.llm, AgentMode.Text)
        assertEquals(owners.copy(llm = grok.llm, effort = "xhigh"), picked(Backups.Automatic))
        // A person's own order stays, and so does none at all.
        assertEquals(Backups.Mine(listOf("claude-haiku-4-5")), picked(Backups.Mine(listOf("claude-haiku-4-5"))).backups)
        assertEquals(Backups.Off, picked(Backups.Off).backups)
    }

    @Test
    fun backupsStepInInTheOrderTheyWereTappedAndNoneLeftIsOff() {
        val two = owners.copy(backups = Backups.Automatic).withBackup("gpt-5.5").withBackup("claude-haiku-4-5")
        assertEquals(listOf("gpt-5.5", "claude-haiku-4-5"), two.order)
        assertEquals(Backups.Off, two.withBackup("gpt-5.5").withBackup("claude-haiku-4-5").backups)
    }

    @Test
    fun noModelBacksItselfUpAndTheOwnersBackupsComeBackOnceTheirsIsNotInUse() {
        val neon = agent().withModel("gemini-4-neon", AgentMode.Text)
        assertEquals(listOf("gemini-4-hydrogen"), neon.order)
        assertEquals(listOf("gemini-4-neon", "gemini-4-hydrogen"), agent(neon).withModel("claude-haiku-4-5", AgentMode.Text).order)
        assertEquals(owners, agent(neon).withModel("gpt-6.2-sol", AgentMode.Text))
        // A person's own order only loses the model they take from it.
        val taken = agent(owners.copy(backups = Backups.Mine(listOf("claude-haiku-4-5", "gpt-5.5")))).withModel("gpt-5.5", AgentMode.Text)
        assertEquals(listOf("claude-haiku-4-5"), taken.order)
        assertEquals(listOf("claude-haiku-4-5"), agent(taken).withModel("gemini-4-neon", AgentMode.Text).order)
        // The only backup stays, and so do ElevenLabs' order and none at all.
        assertEquals(listOf("claude-haiku-4-5"), agent(taken).withModel("claude-haiku-4-5", AgentMode.Text).order)
        assertEquals(Backups.Off, agent(owners.copy(backups = Backups.Off)).withModel("gemini-4-neon", AgentMode.Text).backups)
    }
}
