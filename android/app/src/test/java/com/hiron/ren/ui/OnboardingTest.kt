package com.hiron.ren.ui

import android.provider.Settings as AndroidSettings
import androidx.activity.ComponentActivity
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isToggleable
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import com.hiron.ren.core.PermissionGroups
import com.hiron.ren.core.ren
import com.hiron.ren.testing.shot
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** The phone's three setup steps with the real runtime; saves build/screens/00a–00c (and the narrow 00an–00cn) for review. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w411dp-h891dp-xxhdpi")
class OnboardingTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    private var finished = 0

    private fun show() = compose.setContent {
        RenTheme { Onboarding(compose.activity.ren, onFinish = { finished++ }) }
    }

    private fun tap(text: String) {
        compose.onNodeWithText(text).performClick()
        compose.waitForIdle()
    }

    private fun shot(name: String) = shot(compose, compose.activity, name)

    @Test
    fun walksThroughEveryStep() {
        show()
        compose.onNodeWithText("See your screen.").assertIsDisplayed()
        compose.onNodeWithText("Restricted settings").assertIsDisplayed()
        compose.onNodeWithText("Notification access").assertIsDisplayed()
        compose.onNodeWithText("App operator").assertIsDisplayed()
        compose.onNodeWithText("Keep Oubli running").assertIsDisplayed()
        shot("00a-onboarding-screen")

        tap("Continue")
        compose.onNodeWithText("Your messages and day.").assertIsDisplayed()
        compose.onNodeWithText("Texts").assertIsDisplayed()
        compose.onNodeWithText("Allow all").assertIsDisplayed()
        shot("00b-onboarding-messages")

        tap("Skip for now")
        compose.onNodeWithText("Make Oubli yours.").assertIsDisplayed()
        compose.onNodeWithText("Default browser").assertIsDisplayed()
        compose.onNodeWithText("Default assistant").assertIsDisplayed()
        shot("00c-onboarding-defaults")

        // Back walks one step back, not out of the app.
        compose.runOnUiThread { compose.activity.onBackPressedDispatcher.onBackPressed() }
        compose.waitForIdle()
        compose.onNodeWithText("Your messages and day.").assertIsDisplayed()
        assertEquals(0, finished)
    }

    @Test
    @Config(qualifiers = "w360dp-h740dp-xxhdpi")
    fun everyStepFitsANarrowPhoneWithLargeText() {
        RuntimeEnvironment.setFontScale(1.3f)
        show()
        compose.onNodeWithText("See your screen.").assertIsDisplayed()
        compose.onNodeWithText("Continue").assertIsDisplayed()
        shot("00an-onboarding-screen-narrow")
        tap("Continue")
        compose.onNodeWithText("Your messages and day.").assertIsDisplayed()
        shot("00bn-onboarding-messages-narrow")
        tap("Skip for now")
        compose.onNodeWithText("Make Oubli yours.").assertIsDisplayed()
        shot("00cn-onboarding-defaults-narrow")
    }

    @Test
    fun setUpLaterFinishesInOneTap() {
        show()
        tap("Set up later in Settings")
        assertEquals(1, finished)
    }

    @Test
    fun theAppOperatorRowOpensAccessibility() {
        show()
        val allow = compose.onAllNodesWithText("Allow")
        // App operator, Restricted settings, Notification access, Keep Oubli running: the operator comes first, because
        // Android offers Allow restricted settings only after its switch was tapped.
        allow[0].performClick()
        assertEquals(AndroidSettings.ACTION_ACCESSIBILITY_SETTINGS, shadowOf(compose.activity).nextStartedActivity.action)
    }

    @Test
    fun theRestrictedSettingsRowOpensRensAppInfo() {
        show()
        compose.onAllNodesWithText("Allow")[1].performClick()
        val opened = shadowOf(compose.activity).nextStartedActivity
        assertEquals(AndroidSettings.ACTION_APPLICATION_DETAILS_SETTINGS, opened.action)
        assertEquals("package:${compose.activity.packageName}", opened.dataString)
    }

    @Test
    fun grantedPermissionsShowOnAndTheStepMovesOn() {
        shadowOf(compose.activity.application).grantPermissions(*PermissionGroups.ALL.flatMap { it.permissions }.toTypedArray())
        show()
        tap("Continue")
        assertEquals(0, compose.onAllNodesWithText("Allow all").fetchSemanticsNodes().size)
        tap("Continue")
        compose.onNodeWithText("Make Oubli yours.").assertIsDisplayed()
    }

    @Test
    fun theTalkKeyWritesSettings() {
        val settings = compose.activity.ren.settings
        settings.voiceModel = true
        show()
        tap("Continue")
        tap("Skip for now")
        val voice = compose.onNode(isToggleable() and hasText("Talk key"))
        voice.assertIsOn().performClick()
        compose.waitForIdle()
        voice.assertIsOff()
        assertFalse(settings.voiceModel)
        tap("Done")
        assertEquals(1, finished)
    }

    @Test
    fun enabledAccessibilityInSecureSettingsHidesRestrictedSettingsRow() {
        val ctx = compose.activity
        AndroidSettings.Secure.putString(
            ctx.contentResolver,
            AndroidSettings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
            "${ctx.packageName}/com.hiron.ren.device.ScreenOperator",
        )
        assertEquals(true, accessibilityAccess(ctx))
        assertEquals(false, restrictedSettingsBlocking(ctx, operator = true, listener = false))
        assertEquals(false, restrictedSettingsBlocking(ctx, operator = false, listener = true))
        show()
        assertEquals(0, compose.onAllNodesWithText("Restricted settings").fetchSemanticsNodes().size)
    }
}
