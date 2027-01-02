package com.hiron.ren.ui

import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isSelectable
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.unit.Density
import com.hiron.ren.core.RenRuntime
import com.hiron.ren.core.RenState
import com.hiron.ren.core.Settings
import com.hiron.ren.testing.OubliServer
import com.hiron.ren.testing.shot
import com.hiron.ren.voice.Provider
import okhttp3.OkHttpClient
import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** The model picker over the composer, with the providers' real model lists, saved to build/screens/picker-*.png. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w411dp-h891dp-xxhdpi")
class ModelPickerTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val server = OubliServer()
    private val runtime by lazy { RenRuntime(compose.activity.application, OkHttpClient.Builder().addInterceptor(server).build()) }

    private fun shot(name: String) = shot(compose, compose.activity, name)

    private fun until(text: String) = compose.waitUntil(10_000) { compose.onAllNodes(hasText(text)).fetchSemanticsNodes().isNotEmpty() }

    private fun kept(kind: String) = server.kept.getValue(kind)

    private fun keeps(kind: String, what: String, value: Any) = compose.waitUntil(10_000) { kept(kind).get(what).toString() == value.toString() }

    /** The composer, with [provider] in use, and the picker open over it. */
    private fun open(provider: Provider, dark: Boolean = false, fontScale: Float = 1f) {
        composer(provider, dark, fontScale)
        compose.onNodeWithTag(MODEL_TAG).performClick()
    }

    private fun composer(provider: Provider, dark: Boolean = false, fontScale: Float = 1f) {
        runtime.settings.provider = provider
        compose.setContent {
            RenTheme(dark) {
                CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density, fontScale)) {
                    Column(Modifier.fillMaxSize().background(LocalPalette.current.bg)) { HomeScreen(runtime, RenState(), onListen = {}, onReviewApprovals = {}) }
                }
            }
        }
    }

    private fun dial(label: String) = compose.onNode(hasContentDescription(label) and SemanticsMatcher.keyIsDefined(SemanticsActions.SetProgress))

    private fun says(words: String) = SemanticsMatcher.expectValue(SemanticsProperties.StateDescription, words)

    private fun turn(label: String, to: Float) {
        val _ = dial(label).performScrollTo().performSemanticsAction(SemanticsActions.SetProgress) { assertTrue(it(to)) }
    }

    /** Opens the list, goes to [model] in it, and taps it. */
    private fun pick(model: String) {
        scrollTo(model)
        compose.onAllNodes(hasText(model) and isSelectable()).onLast().performClick()
    }

    private fun scrollTo(model: String) {
        val _ = compose.onAllNodes(hasScrollAction() and SemanticsMatcher.keyIsDefined(SemanticsActions.ScrollToIndex) and SemanticsMatcher.keyIsDefined(SemanticsProperties.VerticalScrollAxisRange))
            .onLast().performScrollToNode(hasText(model))
    }

    @Test
    fun aProvidersModelAndItsReasoning() {
        open(Provider.Mistral)
        until("All 10 models")
        compose.onNodeWithText("Default").assertExists()
        compose.waitUntil(10_000) { compose.onAllNodes(hasContentDescription("Reasoning")).fetchSemanticsNodes().isNotEmpty() }
        dial("Reasoning").assert(says("Auto"))
        turn("Reasoning", 3f)
        assertEquals("high", runtime.settings.effort(Provider.Mistral))
        compose.onNodeWithText("Your pick").assertExists()
        shot("picker-1-mistral")

        compose.onNodeWithText("All 10 models").performClick()
        shot("picker-2-mistral-models")
        pick("Magistral Medium Latest")
        compose.waitForIdle()
        assertEquals("magistral-medium-latest", runtime.settings.textModel(Provider.Mistral))
        // Another model starts at its own level.
        assertEquals(Settings.AUTO, runtime.settings.effort(Provider.Mistral))
        compose.onNodeWithText("Reset").performClick()
        compose.waitForIdle()
        assertEquals(null, runtime.settings.textModel(Provider.Mistral))
    }

    @Test
    fun theComposerNamesTheModelThatAnswers() {
        composer(Provider.ElevenLabs)
        until("GPT 6.2 Sol · Max")
        shot("picker-18-composer")
    }

    @Test
    fun reasoningThatCannotBeReadSaysWhyAndIsReadAgain() {
        server.refusal = "Model not found"
        open(Provider.Mistral)
        until("Reasoning levels unavailable. Model not found")
        shot("picker-19-no-levels")
        server.refusal = null
        compose.onNodeWithText("Try again").performScrollTo().performClick()
        compose.waitUntil(10_000) { compose.onAllNodes(hasText("Reasoning levels", substring = true)).fetchSemanticsNodes().isEmpty() }
        turn("Reasoning", 3f)
        assertEquals("high", runtime.settings.effort(Provider.Mistral))
    }

    @Test
    fun elevenLabsModelsForChatWithTheirReasoningSpeedAndBackups() {
        open(Provider.ElevenLabs)
        until("All 58 models")
        dial("Reasoning").assert(says("Max"))
        dial("Step in after").assert(says("15 seconds"))
        shot("picker-3-chat")

        compose.onNodeWithText("All 58 models").performClick()
        shot("picker-4-chat-models")
        pick("Claude Opus 5.5")
        keeps("text", "llm", "claude-opus-5-5")
        compose.onNodeWithText("Your pick").assertExists()
        compose.onNodeWithText("1M context", substring = true).assertExists()
        turn("Reasoning", 1f)
        keeps("text", "reasoning_effort", "medium")
        // From 2 seconds up, one at a time.
        turn("Step in after", 6f)
        keeps("text", "cascade_timeout_seconds", 8.0)
        shot("picker-5-chat-claude")
    }

    @Test
    fun backupsGoInTheOrderTheyAreTapped() {
        open(Provider.ElevenLabs)
        until("All 58 models")
        compose.onNode(hasContentDescription("Edit the backups")).performScrollTo().performClick()
        until("Backups for chat")
        scrollTo("GPT 6.2 Sol")
        compose.onAllNodes(hasText("GPT 6.2 Sol") and hasText("In use")).onFirst().assertIsNotEnabled()
        scrollTo("Claude Haiku 5.5")
        compose.onAllNodes(hasText("Claude Haiku 5.5")).onLast().performClick()
        keeps("text", "backup_llm_config", """{"preference":"override","order":["gemini-4-neon","gemini-4-hydrogen","claude-haiku-5-5"]}""")
        compose.onAllNodes(hasText("Claude Haiku 5.5") and hasText("3")).onLast().assertIsOn()
        shot("picker-6-backups")
        // A look at the others keeps the order.
        compose.onNodeWithText("Off").performClick()
        keeps("text", "backup_llm_config", """{"preference":"disabled"}""")
        compose.onNodeWithText("My order").performClick()
        compose.waitUntil(10_000) { kept("text").getJSONObject("backup_llm_config").optJSONArray("order") == JSONArray(listOf("gemini-4-neon", "gemini-4-hydrogen", "claude-haiku-5-5")) }
        compose.onNodeWithText("Done").performClick()
        compose.waitUntil(10_000) { compose.onAllNodes(hasText("Backups for chat")).fetchSemanticsNodes().isEmpty() }
    }

    @Test
    fun grokIsBilledByXaiAndIsNoBackupItself() {
        open(Provider.ElevenLabs)
        until("All 58 models")
        compose.onNodeWithText("All 58 models").performClick()
        pick("Grok 4.7")
        keeps("text", "llm", "grok-4.7")
        compose.onNodeWithText("500K context · Billed by xAI").assertExists()
        dial("Reasoning").assert(says("Extra high"))
        shot("picker-20-grok")
        compose.onNode(hasContentDescription("Edit the backups")).performScrollTo().performClick()
        until("Backups for chat")
        // ElevenLabs picks none for it either.
        compose.onNodeWithText("My order").assertExists()
        compose.onNodeWithText("Automatic").assertDoesNotExist()
        shot("picker-21-grok-backups")
        compose.onAllNodes(hasText("Search backups") and SemanticsMatcher.keyIsDefined(SemanticsActions.SetText)).onLast().performTextInput("grok")
        until("No models match.")
    }

    @Test
    fun aVoiceRunsOnARealtimeModelOrOnAnyOther() {
        open(Provider.ElevenLabs)
        until("All 58 models")
        compose.onNodeWithText("Voice").performClick()
        until("All 60 models")
        compose.onNodeWithText("Eleven Realtime v1 Max").assertExists()
        compose.onNodeWithText("ElevenLabs sets its reasoning and speed.", substring = true).assertExists()
        shot("picker-7-voice")
        compose.onNodeWithText("All 60 models").performClick()
        compose.onAllNodes(hasText("Eleven Realtime v1 Max") and isSelectable()).onLast().assertIsSelected()
        shot("picker-8-voice-models")
        pick("Gemini 4 Argon")
        keeps("voice", "llm", "gemini-4-argon")
        keeps("voice", "realtime_model", "null")
        // A voice has to answer at once: the lowest level that still thinks.
        dial("Reasoning").assert(says("Low"))
        shot("picker-9-voice-llm")
        // What chats run on is its own.
        assertEquals("gpt-6.2-sol", kept("text").getString("llm"))
    }

    @Test
    fun aSearchGoesThroughEveryProviderAndAPickSwitchesToItsOwn() {
        open(Provider.Mistral)
        until("All 10 models")
        compose.onNodeWithText("All 10 models").performClick()
        compose.onAllNodes(hasText("Search every model") and SemanticsMatcher.keyIsDefined(SemanticsActions.SetText)).onLast().performTextInput("glm 5.3")
        until("NVIDIA NIM")
        shot("picker-10-search")
        compose.onAllNodes(hasText("GLM 5.3 Flash") and isSelectable()).onLast().performClick()
        until("All 33 models")
        assertEquals("z-ai/glm-5.3-flash", runtime.settings.textModel(Provider.Nim))
        // The provider counts once the picker closes: looking through them leaves the chat alone.
        assertEquals(Provider.Mistral, runtime.settings.provider)
    }

    @Test
    fun aProviderThatCannotBeReadSaysWhy() {
        open(Provider.Telnyx)
        until("Model list failed: 401 Authentication failed")
        compose.onNodeWithText("Default model").assertExists()
        compose.onNodeWithText("Try again").assertExists()
        shot("picker-11-failed")
    }

    @Test
    fun settingsHaveTheSamePickerAndAnotherProviderCountsAtOnce() {
        runtime.settings.provider = Provider.Mistral
        compose.setContent { RenTheme { SettingsScreen(runtime, onClose = {}) } }
        compose.onNodeWithText("Agents").performClick()
        until("All 10 models")
        shot("picker-16-settings")
        compose.onNode(hasText("ElevenLabs") and isSelectable()).performScrollTo().performClick()
        until("All 58 models")
        assertEquals(Provider.ElevenLabs, runtime.settings.provider)
        shot("picker-17-settings-elevenlabs")
    }

    @Test
    fun itReadsInTheDark() {
        open(Provider.ElevenLabs, dark = true)
        until("All 58 models")
        shot("picker-12-dark")
        compose.onNodeWithText("All 58 models").performClick()
        shot("picker-13-dark-models")
    }

    @Test
    @Config(qualifiers = "w360dp-h780dp-xxhdpi")
    fun aLargeFontFitsTheNarrowestPhone() {
        open(Provider.ElevenLabs, fontScale = 1.3f)
        until("All 58 models")
        shot("picker-14-large-font")
        compose.onNodeWithText("All 58 models").performClick()
        shot("picker-15-large-font-models")
    }
}
