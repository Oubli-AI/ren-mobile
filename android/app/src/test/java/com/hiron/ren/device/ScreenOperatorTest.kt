package com.hiron.ren.device

import android.graphics.Rect
import android.os.Looper
import android.view.ViewConfiguration
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.util.ReflectionHelpers
import java.time.Duration

/** The app operator on a screen: what it reads, how long it waits for the screen, and when it says something was done. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class ScreenOperatorTest {
    private val service = Robolectric.buildService(ScreenOperator::class.java).create().get()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    // As Android's connecting it does, without the link to the hub that starts with it.
    @Before
    fun connect() = ReflectionHelpers.setStaticField(ScreenOperator::class.java, "instance", service)

    @After
    fun disconnect() = service.onDestroy()

    private fun element(label: String, change: AccessibilityNodeInfo.() -> Unit = {}) = AccessibilityNodeInfo().apply {
        text = label
        isVisibleToUser = true
        setBoundsInScreen(Rect(0, 100, 200, 160))
        change()
    }

    private fun show(vararg elements: AccessibilityNodeInfo) {
        val root = AccessibilityNodeInfo().apply { isVisibleToUser = true; packageName = "com.shop" }
        elements.forEach { shadowOf(root).addChild(it) }
        shadowOf(service).setRootInActiveWindow(root)
        service.onAccessibilityEvent(AccessibilityEvent(AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED))
    }

    private fun start(work: suspend () -> JSONObject): Deferred<JSONObject> = scope.async { work() }.also { pass(0) }

    private fun pass(ms: Long) = shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(ms))

    private fun Deferred<JSONObject>.answer(): JSONObject {
        assertTrue(isCompleted)
        return runBlocking { await() }
    }

    private fun read(): JSONObject = start { ScreenOperator.read() }.also { pass(500) }.answer()

    @Test
    fun readsEveryElementAndEveryLabelWhole() {
        val long = "Terms of the sale, clause after clause. ".repeat(20).trim()
        show(*Array(300) { element("Row $it") }, element(long))
        val elements = read().getJSONArray("elements")
        assertEquals(301, elements.length())
        assertEquals(long, elements.getJSONObject(300).getString("label"))
    }

    @Test
    fun waitsUntilTheScreenIsStill() {
        show(element("Loading"), element("Cancel"))
        val reading = start { ScreenOperator.read() }
        pass(400)
        show(element("Cart"), element("Checkout"))
        pass(400)
        assertFalse(reading.isCompleted)
        pass(100)
        assertEquals("Cart", reading.answer().getJSONArray("elements").getJSONObject(0).getString("label"))
    }

    @Test
    fun aPageThatFillsInAfterTheFirstReadIsReadAgain() {
        show(element("Web page"))
        val reading = start { ScreenOperator.read() }
        pass(1_000)
        assertFalse(reading.isCompleted)
        show(element("Web page"), element("Sign in"))
        pass(500)
        assertEquals(2, reading.answer().getJSONArray("elements").length())
    }

    @Test
    fun aScreenWithOneElementIsAnsweredWhenTheWaitIsOver() {
        show(element("Photo"))
        val reading = start { ScreenOperator.read() }
        pass(2_900)
        assertFalse(reading.isCompleted)
        pass(100)
        assertEquals("com.shop", reading.answer().getString("app"))
    }

    @Test
    fun aTapIsDoneOnceAndroidHasFinishedIt() {
        show(element("Map pin"), element("Menu"))
        val _ = read()
        val tapping = start { ScreenOperator.act("tap", 0, "Map pin", null) }
        pass(500)
        val first = shadowOf(service).gesturesDispatched.single()
        assertEquals(ViewConfiguration.getTapTimeout().toLong(), first.description().getStroke(0).duration)
        assertFalse(tapping.isCompleted)
        first.callback().onCompleted(first.description())
        pass(0)
        assertEquals("Map pin", tapping.answer().getString("tapped"))

        val broken = start { ScreenOperator.act("tap", 0, "Map pin", null) }
        pass(500)
        val second = shadowOf(service).gesturesDispatched.last()
        second.callback().onCancelled(second.description())
        pass(0)
        assertEquals("Android didn't carry out the tap.", assertThrows(IllegalStateException::class.java) { val _ = broken.answer() }.message)
    }

    @Test
    fun anElementThatSaysItClicksIsClickedWithoutTouchingTheScreen() {
        val clicks = mutableListOf<Int>()
        val buy = element("Buy") { isClickable = true }
        shadowOf(buy).setOnPerformActionListener { action, _ -> clicks.add(action) }
        show(buy, element("Menu"))
        val _ = read()
        assertEquals("Buy", start { ScreenOperator.act("tap", 0, "buy", null) }.also { pass(500) }.answer().getString("tapped"))
        assertEquals(listOf(AccessibilityNodeInfo.ACTION_CLICK), clicks)
        assertTrue(shadowOf(service).gesturesDispatched.isEmpty())
    }

    @Test
    fun aLabelThatChangedIsRefusedWithoutSayingWhatTheScreenReads() {
        show(element("Balance: 1,204.11"), element("Menu"))
        val _ = read()
        val tapping = start { ScreenOperator.act("tap", 0, "Send", null) }
        pass(500)
        val refused = assertThrows(IllegalStateException::class.java) { val _ = tapping.answer() }
        assertEquals("Element 0 no longer reads \"Send\". The screen changed; read it again.", refused.message)
        assertTrue(shadowOf(service).gesturesDispatched.isEmpty())
    }

    @Test
    fun aPasswordFieldIsNeverReadOrTypedInto() {
        val typed = mutableListOf<Int>()
        val secret = element("hunter2") { isPassword = true; isEditable = true }
        shadowOf(secret).setOnPerformActionListener { action, _ -> typed.add(action) }
        show(secret, element("Sign in"))
        assertEquals("(password field)", read().getJSONArray("elements").getJSONObject(0).getString("label"))
        val typing = start { ScreenOperator.act("type", 0, "(password field)", "guess") }
        pass(500)
        assertEquals("Oubli never types into password fields. Ask the user to enter it.", assertThrows(IllegalStateException::class.java) { val _ = typing.answer() }.message)
        assertTrue(typed.isEmpty())
    }
}
