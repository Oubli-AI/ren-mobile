package com.hiron.ren.mcp

import android.app.Application
import androidx.test.core.app.ApplicationProvider
import com.hiron.ren.browser.Browser
import com.hiron.ren.browser.BrowserStore
import com.hiron.ren.browser.Favorites
import com.hiron.ren.browser.SearchLevel
import com.hiron.ren.testing.vault
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.setMain
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** What the browser tools answer the ElevenLabs agents ([BrowserTools.text]): text, or an error that says why. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
@OptIn(ExperimentalCoroutinesApi::class)
class BrowserToolsTest {
    private lateinit var tools: BrowserTools

    @Before
    fun setUp() {
        Dispatchers.setMain(UnconfinedTestDispatcher())
        val app = ApplicationProvider.getApplicationContext<Application>()
        val browser = Browser(app, BrowserStore({ null }, {}), Favorites({ null }, {}), token = { "" })
        tools = BrowserTools(browser, { SearchLevel.entries.first() }, vault(), { _, _ -> true })
    }

    @After
    fun tearDown() = Dispatchers.resetMain()

    private fun failure(name: String, input: JSONObject = JSONObject()): String? =
        assertThrows(Exception::class.java) { val _ = runBlocking { tools.text(name, input) } }.message

    @Test
    fun aToolAnswersWithItsText() {
        val tabs = JSONObject(runBlocking { tools.text("browser_tabs", JSONObject()) }).getJSONArray("tabs")
        assertEquals("ren://home", tabs.getJSONObject(0).getString("url"))
    }

    @Test
    fun aToolThatFailsOrThrowsSaysWhy() {
        assertEquals("No tab nowhere. Call browser_tabs for the open tabs.", failure("browser_read", JSONObject().put("tab", "nowhere")))
        assertEquals("Unknown browser tool browser_dance.", failure("browser_dance"))
    }
}
