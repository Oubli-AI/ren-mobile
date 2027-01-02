package com.hiron.ren.ui

import android.content.ClipData
import android.content.ClipboardManager
import androidx.activity.ComponentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isSelectable
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.Density
import com.hiron.ren.core.ChatMessage
import com.hiron.ren.core.RenState
import com.hiron.ren.core.ren
import com.hiron.ren.testing.textApproval
import com.hiron.ren.testing.shot
import com.hiron.ren.testing.withoutPass
import com.hiron.ren.voice.Provider
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import com.hiron.ren.core.Activity as RenActivity

/** The agent panel in the states people see, at the narrowest phone width, saved to build/screens/g2-*.png. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w360dp-h780dp-xxhdpi")
class HomeScreenTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private val approval = textApproval()
    private fun home(state: MutableState<RenState>, fontScale: Float = 1f, voice: Boolean = true) {
        compose.activity.withoutPass()
        compose.activity.ren.settings.voiceModel = voice
        compose.setContent {
            RenTheme {
                val d = LocalDensity.current
                CompositionLocalProvider(LocalDensity provides Density(d.density, fontScale)) {
                    val p = LocalPalette.current
                    Column(Modifier.fillMaxSize().background(p.bg)) {
                        TopBar({}, center = { StateWord(state.value) })
                        Column(Modifier.weight(1f)) { HomeScreen(compose.activity.ren, state.value, onListen = {}, onReviewApprovals = {}) }
                    }
                }
            }
        }
    }

    private fun shot(name: String) = shot(compose, compose.activity, name)

    @Test
    fun anIdleHomeGreetsAndOffersTheTalkKey() {
        home(mutableStateOf(RenState()))
        compose.onNodeWithText("Type, talk, or pick one below.").assertExists()
        compose.onNodeWithText(Quick.CatchUp.detail).assertExists()
        compose.onAllNodes(hasContentDescription("Speak to Oubli")).assertCountEquals(1)
        compose.onAllNodes(hasContentDescription("Send")).assertCountEquals(0)
        shot("g2-home-idle")
    }

    @Test
    fun withoutTheVoiceModelTheComposerKeepsOneSendKey() {
        home(mutableStateOf(RenState()), voice = false)
        compose.onAllNodes(hasContentDescription("Send")).assertCountEquals(1)
        compose.onAllNodes(hasContentDescription("Speak to Oubli")).assertCountEquals(0)
        compose.onNodeWithTag(COMPOSER_TAG).performTextInput("Text Dana")
        compose.onAllNodes(hasContentDescription("Send")).assertCountEquals(1)
        shot("g2-home-typed")
    }

    @Test
    fun aPasteBecomesACardAndTheFieldKeepsWhatWasTyped() {
        home(mutableStateOf(RenState()), voice = false)
        compose.activity.getSystemService(ClipboardManager::class.java)
            .setPrimaryClip(ClipData.newPlainText("", "# Migration plan\n\nMove the worker off the laptop."))
        compose.onNodeWithTag(COMPOSER_TAG).performTextInput("Check this")
        val _ = compose.onNodeWithTag(COMPOSER_TAG).performSemanticsAction(SemanticsActions.PasteText)
        compose.waitUntil { compose.activity.ren.attachments.value.isNotEmpty() }
        compose.onNodeWithText("Migration plan").assertExists()
        val _ = compose.onNodeWithTag(COMPOSER_TAG).assert(SemanticsMatcher.expectValue(SemanticsProperties.EditableText, AnnotatedString("Check this")))
        shot("g2-home-pasted")
    }

    @Test
    fun waitingApprovalsShowABannerAndALargeFontStillFits() {
        home(mutableStateOf(RenState(activity = RenActivity.Working, approvals = listOf(approval, approval.copy(id = "a2")))), fontScale = 1.3f)
        compose.onNodeWithText("Oubli is waiting on 2 actions").assertExists()
        compose.onAllNodesWithText("Review").assertCountEquals(1)
        shot("g2-home-approvals-large-font")
    }

    @Test
    fun aConversationTakesTheWholeScreen() {
        home(
            mutableStateOf(
                RenState(activity = RenActivity.Thinking, messages = listOf(ChatMessage("m1", true, "What's on my calendar tomorrow?"))),
            ),
        )
        // The chat page itself runs in the app's WebView; ChatEventsTest and the on-device run cover what it shows.
        compose.onNodeWithTag(CHAT_TAG).assertExists()
        compose.onNodeWithText(Quick.CatchUp.label).assertDoesNotExist()
        compose.onNodeWithTag(COMPOSER_TAG).assertExists()
        // The model pill stays over the composer mid-chat, and opens the model picker.
        compose.onNodeWithTag(MODEL_TAG).performClick()
        Provider.entries.forEach { compose.onNode(hasText(it.label) and isSelectable()).assertExists() }
    }

    @Test
    fun aVoiceConversationTakesTheWholeScreenToo() {
        home(
            mutableStateOf(
                RenState(voice = true, activity = RenActivity.Listening, messages = listOf(ChatMessage("m1", true, "What's on my calendar tomorrow?"))),
            ),
        )
        compose.onNodeWithTag(CHAT_TAG).assertExists()
        compose.onNodeWithText(Quick.CatchUp.label).assertDoesNotExist()
        shot("g2-home-voice")
    }
}
