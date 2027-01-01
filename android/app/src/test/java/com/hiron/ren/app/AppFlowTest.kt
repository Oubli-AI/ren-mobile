package com.hiron.ren.app

import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import com.hiron.ren.MainActivity
import com.hiron.ren.core.ApprovalAnswer
import com.hiron.ren.core.ren
import com.hiron.ren.testing.textApproval
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import com.hiron.ren.testing.shot
import com.hiron.ren.testing.windowRoots
import com.hiron.ren.testing.withoutPass
import com.hiron.ren.browser.Addresses
import com.hiron.ren.browser.SearchLevel
import com.hiron.ren.widget.RenWidgets
import android.app.SearchManager
import android.content.Intent
import androidx.compose.ui.test.assertIsFocused
import com.hiron.ren.ui.HOME_SEARCH_HINT
import com.hiron.ren.ui.ADDRESS_TAG
import com.hiron.ren.ui.ASK_REN_TAG
import com.hiron.ren.ui.HOME_SEARCH_TAG
import com.hiron.ren.ui.MORE_TAG
import com.hiron.ren.ui.TABS_TAG
import com.hiron.ren.ui.ThemeChoice
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.util.ReflectionHelpers

private const val SEARCH_PAGE = "https://appassets.androidplatform.net/assets/ren/web/search/index.html"

/** Drives the real app (MainActivity, runtime, screens) and saves a screenshot of every screen to build/screens for review. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w411dp-h891dp-xxhdpi")
class AppFlowTest {
    @get:Rule
    val compose = createAndroidComposeRule<MainActivity>()

    private fun shot(name: String) = shot(compose, compose.activity, name)

    private fun until(timeoutMs: Long = 10_000, check: () -> Boolean) {
        val end = System.currentTimeMillis() + timeoutMs
        while (!check()) {
            check(System.currentTimeMillis() < end) { "timed out" }
            compose.mainClock.advanceTimeBy(100)
            Thread.sleep(50)
            compose.waitForIdle()
        }
    }

    @Test
    fun anAgentsApprovalShowsTheSheetAndDenyAnswersIt() {
        passWelcome()
        compose.onNodeWithText("See your screen.").assertIsDisplayed()
        shot("00-onboarding")
        compose.onNodeWithText("Set up later in Settings").performClick()
        compose.waitForIdle()
        assertTrue(compose.activity.ren.settings.onboarded)
        shot("01-browser-home")

        // The text agent called request_approval: the sheet asks, and Deny goes back as the tool's result.
        val runtime = compose.activity.ren
        val request = textApproval()
        val answer = CompletableDeferred<ApprovalAnswer>()
        CoroutineScope(Dispatchers.Default).launch { answer.complete(runtime.approve(request)) }
        until { compose.onAllNodesWithTextCount(request.details) > 0 }
        shot("02-approval-sheet")
        compose.onNodeWithText("Deny").performClick()
        until { answer.isCompleted }
        assertEquals(ApprovalAnswer(false), runBlocking { answer.await() })
        assertTrue(runtime.state.value.approvals.isEmpty())

        menu("Activity")
        until { compose.onAllNodesWithTextCount("Declined: ${request.details}") > 0 }
        shot("03-activity")
        close()

        menu("Settings")
        shot("04-settings-top")
        compose.onNodeWithText("Call answering").performClick()
        compose.onNode(hasText("Set up forwarding")).performScrollTo()
        shot("05-settings-call-answering")
        compose.onNode(androidx.compose.ui.test.hasContentDescription("Back to Settings")).performClick()
        compose.onNodeWithText("What Oubli can use").performClick()
        compose.onNode(hasText("Open Oubli's app info")).performScrollTo().assertIsDisplayed()
        shot("06-settings-bottom")
        compose.onNode(androidx.compose.ui.test.hasContentDescription("Back to Settings")).performClick()
        close()
        compose.onNodeWithTag(HOME_SEARCH_TAG).assertIsDisplayed()
    }

    @Test
    fun firstRunOpensRensWelcomeThenWalksTheSetup() {
        val runtime = compose.activity.ren
        // A fresh install opens on Oubli's first-run page, the whole screen, and the setup waits for it.
        assertEquals(Addresses.WELCOME, runtime.browser.state.value.current?.url)
        assertEquals(1, webViews().size)
        assertEquals(0, compose.onAllNodesWithTextCount("See your screen."))
        // The look chosen before the opening is the app's theme from then on.
        compose.runOnUiThread { runtime.browser.themeChosen(ThemeChoice.Dark) }
        assertEquals(ThemeChoice.Dark, runtime.settings.theme)
        passWelcome()
        assertTrue(runtime.settings.welcomed)
        assertTrue(runtime.browser.state.value.tabs.none { it.url == Addresses.WELCOME })
        compose.onNodeWithText("See your screen.").assertIsDisplayed()
        compose.onNodeWithText("App operator").assertIsDisplayed()
        compose.onNodeWithText("Continue").performClick()
        compose.waitForIdle()
        compose.onNodeWithText("Your messages and day.").assertIsDisplayed()
        compose.onNodeWithText("Skip for now").performClick()
        compose.waitForIdle()
        compose.onNodeWithText("Make Oubli yours.").assertIsDisplayed()
        compose.onNodeWithText("Done").performClick()
        compose.waitForIdle()
        assertTrue(runtime.settings.onboarded)
        compose.onNodeWithTag(HOME_SEARCH_TAG).assertIsDisplayed()
    }

    /** What ren://welcome says once the opening, an account (or a guest) and the interview are through. */
    private fun passWelcome() {
        val browser = compose.activity.ren.browser
        compose.runOnUiThread { browser.welcomed() }
        compose.waitForIdle()
    }

    /** Past Oubli's first-run page and the setup; the app then opens on the browser's home page. */
    private fun skipOnboarding() {
        passWelcome()
        compose.onNodeWithText("Set up later in Settings").performClick()
        compose.waitForIdle()
        assertTrue(compose.activity.ren.settings.onboarded)
    }

    /** Opens [item] from the browser's menu. */
    private fun menu(item: String) {
        compose.onNodeWithTag(MORE_TAG).performClick()
        compose.onNodeWithText(item).performClick()
        compose.waitForIdle()
    }

    /** Closes the agent panel, Activity or Settings back to the browser. */
    private fun close() {
        compose.onNode(androidx.compose.ui.test.hasContentDescription("Close")).performClick()
        compose.waitForIdle()
    }

    private fun askRen() {
        compose.activity.withoutPass()
        compose.onNodeWithTag(ASK_REN_TAG).performClick()
        compose.waitForIdle()
    }

    private fun webViews(): List<WebView> = windowRoots().flatMap(::webViewsIn)

    private fun webViewsIn(view: View): List<WebView> = when (view) {
        is WebView -> listOf(view)
        is ViewGroup -> (0 until view.childCount).flatMap { webViewsIn(view.getChildAt(it)) }
        else -> emptyList()
    }

    @Test
    fun askRenOpensThePanelOverTheBrowser() {
        skipOnboarding()
        askRen()
        compose.onNodeWithText("Catch me up").assertIsDisplayed()
        shot("07-agent-panel")
        close()
        compose.onNodeWithTag(HOME_SEARCH_TAG).assertIsDisplayed()
    }

    /** The active tab's page, once the tab has left home. */
    private fun tabPage(): WebView = webViews().single()

    @Test
    fun anAddressTypedOnHomeLoadsInTheTab() {
        skipOnboarding()
        val browser = compose.activity.ren.browser
        compose.onNodeWithText(HOME_SEARCH_HINT).assertIsDisplayed()
        assertEquals(emptyList<WebView>(), webViews())

        compose.onNodeWithTag(HOME_SEARCH_TAG).performTextInput("example.com/docs")
        compose.onNodeWithTag(HOME_SEARCH_TAG).performImeAction()
        compose.waitForIdle()
        assertEquals("https://example.com/docs", shadowOf(tabPage()).lastLoadedUrl)
        assertEquals("https://example.com/docs", browser.state.value.current?.url)
        // At rest the bar shows the page's identity, not its plumbing.
        compose.onNodeWithText("example.com/docs").assertIsDisplayed()
        shot("08-browser-page")

        // Back from a tab's first page returns to home, and Forward goes to the page again.
        compose.runOnUiThread { browser.back() }
        compose.waitForIdle()
        assertEquals(Addresses.HOME, browser.state.value.current?.url)
        compose.onNodeWithTag(HOME_SEARCH_TAG).assertIsDisplayed()
        assertTrue(browser.state.value.current?.canGoForward == true)
    }

    @Test
    fun aPhraseInTheAddressBarOpensRensSearchPage() {
        skipOnboarding()
        val runtime = compose.activity.ren
        runtime.settings.searchLevel = SearchLevel.High
        // On home the bar is only Ask Oubli; the bottom bar's Search opens the address bar.
        compose.onNode(androidx.compose.ui.test.hasContentDescription("Search")).performClick()
        compose.onNodeWithTag(ADDRESS_TAG).performTextInput("best ramen in reno")
        compose.onNodeWithTag(ADDRESS_TAG).performImeAction()
        compose.waitForIdle()
        assertEquals("$SEARCH_PAGE?q=best%20ramen%20in%20reno&level=medium", shadowOf(tabPage()).lastLoadedUrl)
        assertEquals("ren://search?q=best%20ramen%20in%20reno&level=medium", runtime.browser.state.value.current?.url)
        // The bar reads as the query.
        compose.onNodeWithText("best ramen in reno").assertIsDisplayed()
    }

    /** What another app hands Oubli: a web search (Intent.ACTION_WEB_SEARCH) or selected text ("Search with Oubli"). */
    @Test
    fun aWebSearchOrSelectedTextFromAnotherAppOpensRensSearchInANewTab() {
        skipOnboarding()
        val browser = compose.activity.ren.browser
        deliver(Intent(Intent.ACTION_WEB_SEARCH).putExtra(SearchManager.QUERY, "best ramen in reno"))
        assertEquals(2, browser.state.value.tabs.size)
        assertEquals("ren://search?q=best%20ramen%20in%20reno&level=low", browser.state.value.current?.url)

        deliver(Intent(Intent.ACTION_PROCESS_TEXT).setType("text/plain").putExtra(Intent.EXTRA_PROCESS_TEXT, "Great Basin"))
        assertEquals(3, browser.state.value.tabs.size)
        assertEquals("ren://search?q=Great%20Basin&level=low", browser.state.value.current?.url)
    }

    /** The search widget opens Home with the address bar taking the typing; Home is reused, not opened again. */
    @Test
    fun theSearchWidgetOpensHomeReadyToType() {
        skipOnboarding()
        val browser = compose.activity.ren.browser
        deliver(Intent(RenWidgets.ACTION_SEARCH))
        assertEquals(1, browser.state.value.tabs.size)
        compose.onNodeWithTag(ADDRESS_TAG).assertIsFocused()
        shot("10-search-widget-opened")
    }

    private fun deliver(intent: Intent) {
        compose.runOnUiThread {
            val _ = ReflectionHelpers.callInstanceMethod<Unit>(compose.activity, "onNewIntent", ReflectionHelpers.ClassParameter.from(Intent::class.java, intent))
        }
        compose.waitForIdle()
    }

    @Test
    fun tabsOpenSwitchAndClose() {
        skipOnboarding()
        val browser = compose.activity.ren.browser
        val first = checkNotNull(browser.state.value.active)
        compose.onNodeWithTag(TABS_TAG).performClick()
        shot("09-browser-tabs")
        compose.onNodeWithText("New tab").performClick()
        compose.waitForIdle()
        assertEquals(2, browser.state.value.tabs.size)
        val second = checkNotNull(browser.state.value.active)
        assertTrue(first != second)

        compose.runOnUiThread { browser.close(second) }
        compose.waitForIdle()
        assertEquals(listOf(first), browser.state.value.tabs.map { it.id })
        assertEquals(first, browser.state.value.active)
        // Closing the last tab leaves a fresh home tab, never an empty browser.
        compose.runOnUiThread { browser.close(first) }
        compose.waitForIdle()
        assertEquals(1, browser.state.value.tabs.size)
        assertTrue(browser.state.value.current?.home == true)
    }

    private fun androidx.compose.ui.test.junit4.AndroidComposeTestRule<*, *>.onAllNodesWithTextCount(text: String): Int =
        onAllNodes(hasText(text, substring = true)).fetchSemanticsNodes().size
}
