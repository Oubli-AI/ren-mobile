package com.hiron.ren.device

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
import android.graphics.Color
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.Gravity
import android.view.ViewConfiguration
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import android.widget.TextView
import androidx.core.view.accessibility.AccessibilityNodeInfoCompat
import com.hiron.ren.R
import com.hiron.ren.browser.PhoneAction
import com.hiron.ren.core.ren
import com.hiron.ren.mcp.HubService
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.FlowPreview
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.debounce
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.mapNotNull
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONArray
import org.json.JSONObject
import kotlin.coroutines.resume

/**
 * Oubli's app operator: reads the screen as a numbered list of elements and taps, types or scrolls on them.
 *
 * Every action names both the element number from the last [read] and its visible label; the phone refuses
 * the action if the label no longer matches, so what the user approved is what is really tapped. Password fields are
 * never read or typed into.
 * While Oubli operates, a Stop button floats at the edge of every app; pressing it refuses all actions until the
 * user next speaks or types to Oubli ([resume]).
 */
public class ScreenOperator : AccessibilityService() {

    private var overlay: TextView? = null
    private val main = Handler(Looper.getMainLooper())
    private val hideOverlay = Runnable { removeOverlay() }

    override fun onServiceConnected() {
        instance = this
        _state.value = true
        ren.settings.operatorConnectedAt = System.currentTimeMillis()
        HubService.startInBackground(this)
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        lastChange.value = SystemClock.uptimeMillis()
        if (event != null) seen(event)
    }

    /**
     * A tap, typing or what is on screen in any app, Oubli included, kept on disk in [ActivityLog]; taps and typing in
     * other apps also go to the phone report the Context Agent reads
     * (https://developer.android.com/reference/android/view/accessibility/AccessibilityEvent#TYPE_VIEW_CLICKED).
     * Each time a window opens or its content changes (TYPE_WINDOW_STATE_CHANGED, TYPE_WINDOW_CONTENT_CHANGED), all the
     * text shown in the active window is logged as a "screen", whenever it differs from what that app last showed: chats
     * as they arrive and are sent, feeds, profiles. Password fields are skipped; typing keeps only the latest text in
     * each app's field.
     */
    private fun seen(event: AccessibilityEvent) {
        val app = event.packageName?.toString() ?: return
        val now = System.currentTimeMillis()
        if (event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED || event.eventType == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED) {
            val root = rootInActiveWindow ?: return
            val shownApp = root.packageName?.toString() ?: app
            val lines = mutableListOf<String>()
            shownText(root, lines)
            val text = lines.joinToString("\n")
            if (text.isNotEmpty() && shown.put(shownApp, text) != text) ActivityLog.add(
                this, "screen", now,
                JSONObject().put("app", appLabel(shownApp)).put("package", shownApp).put("text", text).put("at", Times.format(now)),
            )
            return
        }
        if (event.isPassword) return
        val name = appLabel(app)
        val text = event.text.joinToString(" ").trim().ifEmpty { event.contentDescription?.toString().orEmpty().trim() }
        val kind = when (event.eventType) {
            AccessibilityEvent.TYPE_VIEW_CLICKED -> "tap"
            AccessibilityEvent.TYPE_VIEW_TEXT_CHANGED -> "typing"
            else -> null
        }
        if (kind != null && text.isNotEmpty()) ActivityLog.add(
            this, kind, now, JSONObject().put("app", name).put("package", app).put("text", text).put("at", Times.format(now)),
        )
        if (app == packageName || text.isEmpty()) return
        synchronized(actions) {
            when (event.eventType) {
                AccessibilityEvent.TYPE_VIEW_CLICKED -> actions += PhoneAction("Tapped \"$text\" in $name", now)
                AccessibilityEvent.TYPE_VIEW_TEXT_CHANGED -> {
                    val typing = "Typed in $name: "
                    if (actions.lastOrNull()?.text?.startsWith(typing) == true) actions.removeAt(actions.lastIndex)
                    actions += PhoneAction(typing + text, now)
                }
            }
        }
    }

    /** What each app last showed, so a screen is logged only when it changes. */
    private val shown = HashMap<String, String>()

    /** Every text and description shown in [node]'s visible tree, top to bottom, never a password field's. */
    private fun shownText(node: AccessibilityNodeInfo, lines: MutableList<String>) {
        if (!node.isVisibleToUser) return
        if (!node.isPassword) {
            val text = node.text?.toString().orEmpty().ifBlank { node.contentDescription?.toString().orEmpty() }.trim()
            if (text.isNotEmpty()) lines += text
        }
        for (i in 0 until node.childCount) node.getChild(i)?.let { shownText(it, lines) }
    }

    override fun onInterrupt(): Unit = Unit

    override fun onDestroy() {
        removeOverlay()
        if (instance === this) {
            instance = null
            _state.value = false
        }
        super.onDestroy()
    }

    private fun showOverlay() = main.post {
        main.removeCallbacks(hideOverlay)
        main.postDelayed(hideOverlay, OVERLAY_MS)
        if (overlay != null) return@post
        val view = TextView(this).apply {
            text = getString(R.string.operator_stop)
            setTextColor(Color.WHITE)
            textSize = 15f
            setPadding(36, 22, 36, 22)
            background = GradientDrawable().apply { cornerRadius = 60f; setColor(Color.parseColor("#E5484D")) }
            setOnClickListener {
                stopped = true
                removeOverlay()
            }
        }
        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT,
        ).apply {
            // The right edge, off the toolbars and tab bars where apps put their buttons.
            gravity = Gravity.END or Gravity.CENTER_VERTICAL
        }
        // The service can be unbound between the post and now (turned off, or paused by a UI automation session);
        // its window token is gone then, and adding the view would take the whole app down.
        if (instance !== this) return@post
        val added = runCatching { getSystemService(WindowManager::class.java)?.addView(view, params) }
        if (added.isSuccess) overlay = view
    }

    private fun removeOverlay() {
        val view = overlay ?: return
        overlay = null
        val _ = runCatching { getSystemService(WindowManager::class.java)?.removeView(view) }
    }

    public companion object {
        private const val OVERLAY_MS = 120_000L

        // An accessibility service can't ask Android whether a screen is done changing. How long it has to stay still, and
        // how long to wait for that, are the defaults of Android's own UI Automator for it (waitForStable,
        // https://developer.android.com/training/testing/other-components/ui-automator).
        private const val STABLE_INTERVAL_MS = 500L
        private const val STABLE_TIMEOUT_MS = 3_000L

        // Android's own example of a swipe (https://developer.android.com/guide/topics/ui/accessibility/service).
        private const val SWIPE_MS = 500L

        // The running service, cleared in onDestroy; the system owns its lifetime.
        @android.annotation.SuppressLint("StaticFieldLeak")
        @Volatile
        private var instance: ScreenOperator? = null

        @Volatile
        private var stopped = false

        /** When something on screen last changed, or Oubli last acted on it (uptime ms). */
        private val lastChange = MutableStateFlow(0L)

        /** Emits each time the screen has stayed still for [STABLE_INTERVAL_MS]. */
        @OptIn(FlowPreview::class)
        private val settled: Flow<Long> = lastChange.debounce { (it + STABLE_INTERVAL_MS - SystemClock.uptimeMillis()).coerceAtLeast(0L) }

        private var lastNodes: List<AccessibilityNodeInfo> = emptyList()

        private val actions = mutableListOf<PhoneAction>()

        /** What the user tapped and typed in other apps up to [until], taken once: the phone report reads them. */
        public fun taken(until: Long): List<PhoneAction> = synchronized(actions) {
            val done = actions.filter { it.at <= until }
            actions.removeAll(done)
            done
        }

        private val _state = MutableStateFlow(false)

        /**
         * Whether Android has the service connected. Android connects it a moment after it starts Oubli's process, so the
         * screens follow this rather than reading [connected] once.
         */
        public val state: StateFlow<Boolean> = _state.asStateFlow()

        public val connected: Boolean get() = instance != null

        /**
         * Why the operator went off, when Android's record of how Oubli's process last ended says so: Android takes a
         * stopped app's accessibility service off its list (force stop), or leaves it unbound (Stop under Active apps, a
         * crash). Only an exit after the operator last connected counts; null when the record doesn't say.
         */
        public fun offReason(context: Context): String? {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return null
            val since = context.ren.settings.operatorConnectedAt
            if (since == 0L) return null
            val exit = context.getSystemService(ActivityManager::class.java)
                ?.getHistoricalProcessExitReasons(context.packageName, 0, 0)
                ?.firstOrNull { it.processName == context.packageName }
                ?: return null
            return if (exit.timestamp > since) offCause(exit.reason) else null
        }

        /** What an [ApplicationExitInfo] reason means for the operator, in the user's words. */
        internal fun offCause(reason: Int): String? = when (reason) {
            ApplicationExitInfo.REASON_USER_REQUESTED ->
                "Oubli can't see your screen: Android turned the app operator off when Oubli was stopped (Force stop, Stop under Active apps, or the battery saver)."
            ApplicationExitInfo.REASON_CRASH, ApplicationExitInfo.REASON_CRASH_NATIVE, ApplicationExitInfo.REASON_ANR ->
                "Oubli can't see your screen: Android turned the app operator off when Oubli crashed."
            else -> null
        }

        /** The user spoke or typed to Oubli again, which is them asking: lifts a Stop. */
        public fun resume() {
            stopped = false
        }

        /**
         * Reads the screen once it has settled. An app that was just opened is still drawing, and Chrome (web apps
         * included) fills a page's elements in only after the first read, so a screen with at most one element is read
         * again each time it changes, until [STABLE_TIMEOUT_MS] has passed.
         */
        public suspend fun read(): JSONObject = withContext(Dispatchers.Main) {
            val service = operating()
            val screen = withTimeoutOrNull(STABLE_TIMEOUT_MS) { settled.mapNotNull { snapshot(service) }.first { it.nodes.size > 1 } }
                ?: snapshot(service)
                ?: error("No app window is readable right now.")
            lastNodes = screen.nodes
            JSONObject()
                .put("app", screen.app)
                .put("elements", screen.rows)
                .put("note", "Act with screen_act using an element's number and its label exactly as shown.")
        }

        private class Screen(val app: String, val nodes: List<AccessibilityNodeInfo>, val rows: JSONArray)

        /** The app in front as it is now. */
        private fun snapshot(service: ScreenOperator): Screen? {
            val root = service.rootInActiveWindow
                ?: service.windows.firstOrNull { it.type == AccessibilityWindowInfo.TYPE_APPLICATION && it.isActive }?.root
                ?: return null
            val nodes = mutableListOf<AccessibilityNodeInfo>()
            val rows = JSONArray()
            collect(root, nodes, rows)
            return Screen(root.packageName?.toString().orEmpty(), nodes, rows)
        }

        /** Acts on the screen once it has settled. A scroll without a [node] moves the whole screen. */
        public suspend fun act(action: String, node: Int?, label: String?, text: String?): JSONObject = withContext(Dispatchers.Main) {
            val service = operating()
            val _ = withTimeoutOrNull(STABLE_TIMEOUT_MS) { settled.first() }
            val answer = when (action) {
                "back" -> global(service, AccessibilityService.GLOBAL_ACTION_BACK)
                "home" -> global(service, AccessibilityService.GLOBAL_ACTION_HOME)
                "recents" -> global(service, AccessibilityService.GLOBAL_ACTION_RECENTS)
                "notifications" -> global(service, AccessibilityService.GLOBAL_ACTION_NOTIFICATIONS)
                "tap" -> tap(service, target(node, label))
                "type" -> type(target(node, label), label, text)
                "scroll_down", "scroll_up" -> scroll(service, node?.let { target(it, label) }, action == "scroll_down")
                else -> error("Unknown action \"$action\". Use tap, type, scroll_down, scroll_up, back, home, recents or notifications.")
            }
            // What Android did may still be on its way to the app: the next read or action waits from here.
            lastChange.value = SystemClock.uptimeMillis()
            answer
        }

        /** The running service, its Stop button showing; throws when the operator is off or the user pressed Stop. */
        private fun operating(): ScreenOperator {
            val service = instance ?: error(
                "Oubli can't operate apps yet. Ask the user to open Oubli › Settings › What Oubli can use › App operator and turn on " +
                    "Oubli's accessibility service.",
            )
            check(!stopped) { "The user pressed Stop. Don't operate apps again until they ask you to." }
            val _ = service.showOverlay()
            return service
        }

        /**
         * The whole label as read, so the label the approval was judged on is the one tapped. An element read with no
         * label (a list, a map pin, a photo tile) is named by its number alone.
         */
        internal fun sameLabel(shown: String, label: String?): Boolean = shown.equals(label.orEmpty().trim(), ignoreCase = true)

        /** Element [node] of the last read as it is now, if it still has its [label]. */
        private fun target(node: Int?, label: String?): AccessibilityNodeInfo {
            val n = lastNodes.getOrNull(requireNotNull(node) { "Say which element to act on (its number from screen_read)." })
            checkNotNull(n) { "Element $node is not on the last screen read. Read the screen again." }
            check(n.refresh()) { "Element $node is gone. The screen changed; read it again." }
            check(sameLabel(labelOf(n), label)) { "Element $node no longer reads \"${label.orEmpty()}\". The screen changed; read it again." }
            return n
        }

        /**
         * Clicks [n] or what it sits in. Many apps don't take that click; they get a tap where [n] is
         * (https://developer.android.com/reference/android/accessibilityservice/AccessibilityService#dispatchGesture).
         */
        private suspend fun tap(service: ScreenOperator, n: AccessibilityNodeInfo): JSONObject {
            val label = labelOf(n)
            val clickable = generateSequence(n) { it.parent }.firstOrNull { it.isClickable }
            if (clickable?.performAction(AccessibilityNodeInfo.ACTION_CLICK) != true) {
                val r = Rect().also { n.getBoundsInScreen(it) }
                check(!r.isEmpty) { "That element has no position on screen." }
                val spot = Path().apply { moveTo(r.exactCenterX(), r.exactCenterY()) }
                check(touch(service, spot, ViewConfiguration.getTapTimeout().toLong())) { "Android didn't carry out the tap." }
            }
            return JSONObject().put("tapped", label)
        }

        private fun type(n: AccessibilityNodeInfo, label: String?, text: String?): JSONObject {
            check(!n.isPassword) { "Oubli never types into password fields. Ask the user to enter it." }
            check(n.isEditable) { "Element \"${label.orEmpty()}\" is not a text field." }
            requireNotNull(text) { "Say what text to type." }
            val args = Bundle().apply { putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text) }
            check(n.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)) { "The field didn't accept text." }
            return JSONObject().put("typed", text.length)
        }

        /**
         * Scrolls what holds [n]. Web pages and custom views often scroll without saying so: they, and the whole screen
         * without an [n], get a swipe that moves the content by most of a page.
         */
        private suspend fun scroll(service: ScreenOperator, n: AccessibilityNodeInfo?, down: Boolean): JSONObject {
            val scrollable = generateSequence(n) { it.parent }.firstOrNull { it.isScrollable }
            val op = if (down) AccessibilityNodeInfo.ACTION_SCROLL_FORWARD else AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD
            if (scrollable?.performAction(op) != true) {
                val metrics = service.resources.displayMetrics
                val r = Rect(0, 0, metrics.widthPixels, metrics.heightPixels)
                n?.getBoundsInScreen(r)
                if (r.height() < metrics.heightPixels / 4) r.set(0, 0, metrics.widthPixels, metrics.heightPixels)
                val low = r.top + r.height() * 0.75f
                val high = r.top + r.height() * 0.25f
                val swipe = Path().apply {
                    moveTo(r.exactCenterX(), if (down) low else high)
                    lineTo(r.exactCenterX(), if (down) high else low)
                }
                check(touch(service, swipe, SWIPE_MS)) { "Android didn't carry out the swipe." }
            }
            return JSONObject().put("scrolled", if (down) "down" else "up")
        }

        /** Draws [path] on the screen over [ms]: true once Android has finished it, false when it refused it or broke it off. */
        private suspend fun touch(service: ScreenOperator, path: Path, ms: Long): Boolean = suspendCancellableCoroutine { done ->
            val gesture = GestureDescription.Builder().addStroke(GestureDescription.StrokeDescription(path, 0, ms)).build()
            val result = object : GestureResultCallback() {
                override fun onCompleted(gestureDescription: GestureDescription): Unit = done.resume(true)

                override fun onCancelled(gestureDescription: GestureDescription): Unit = done.resume(false)
            }
            if (!service.dispatchGesture(gesture, result, null)) done.resume(false)
        }

        private fun global(service: ScreenOperator, action: Int): JSONObject {
            check(service.performGlobalAction(action)) { "Android refused that action." }
            return JSONObject().put("done", true)
        }

        private fun collect(node: AccessibilityNodeInfo, nodes: MutableList<AccessibilityNodeInfo>, rows: JSONArray) {
            if (!node.isVisibleToUser) return
            val label = labelOf(node)
            val interesting = label.isNotBlank() || node.isClickable || node.isEditable || node.isScrollable
            if (interesting) {
                val r = Rect().also { node.getBoundsInScreen(it) }
                rows.put(
                    JSONObject()
                        .put("n", nodes.size)
                        .put("label", label)
                        .put("kind", node.className?.toString()?.substringAfterLast('.').orEmpty())
                        .apply {
                            if (node.isClickable) put("tap", true)
                            if (node.isEditable) put("edit", true)
                            if (node.isScrollable) put("scroll", true)
                            if (AccessibilityNodeInfoCompat.wrap(node).checked == AccessibilityNodeInfoCompat.CHECKED_STATE_TRUE) put("checked", true)
                            if (node.isPassword) put("password", true)
                        }
                        .put("at", "${r.centerX()},${r.centerY()}"),
                )
                nodes += node
            }
            for (i in 0 until node.childCount) node.getChild(i)?.let { collect(it, nodes, rows) }
        }

        private fun labelOf(n: AccessibilityNodeInfo): String {
            if (n.isPassword) return "(password field)"
            val text = n.text?.toString().orEmpty().ifBlank { n.contentDescription?.toString().orEmpty() }
                .ifBlank { n.hintText?.toString().orEmpty() }
            return text.replace(Regex("\\s+"), " ").trim()
        }
    }
}
