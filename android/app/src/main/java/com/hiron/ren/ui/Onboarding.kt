package com.hiron.ren.ui

import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.app.role.RoleManager
import android.os.Build
import android.provider.Settings as AndroidSettings
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.animation.ContentTransform
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.view.WindowCompat
import androidx.lifecycle.compose.LifecycleResumeEffect
import com.hiron.ren.browser.Addresses
import com.hiron.ren.core.RenRuntime
import com.hiron.ren.device.RenNotificationListener

private const val STEPS = 3

/** The steps' display headline: the greeting size, shrinking (never below [HEADLINE_MIN]) to stay on one line. */
private val Headline = Type.display
private val HEADLINE_MIN = 28.sp

/**
 * Oubli's first run, in Oubli desktop's order: ren://welcome (the opening, then Create account, then the interview), then
 * [Onboarding], the phone's own setup. Each part is remembered, so a first run left halfway picks up where it was.
 */
@Composable
public fun FirstRun(runtime: RenRuntime, onFinish: () -> Unit) {
    var welcomed by rememberSaveable { mutableStateOf(runtime.settings.welcomed) }
    val context = LocalContext.current
    val opened = remember { runtime.settings.theme }
    if (welcomed) {
        Onboarding(runtime, onFinish)
    } else {
        Welcome(runtime) {
            runtime.settings.welcomed = true
            welcomed = true
            // The rest of the app takes the look chosen on the page, as it does when Settings changes the theme.
            if (runtime.settings.theme != opened) {
                runtime.themeChanged()
                context.findActivity()?.recreate()
            }
        }
    }
}

/**
 * ren://welcome on the whole screen, with no browser chrome. The page says which look was chosen, which becomes the app's
 * theme (the system bars' icons follow at once), and when it is through, and its tab closes.
 */
@Composable
private fun Welcome(runtime: RenRuntime, onDone: () -> Unit) {
    val browser = runtime.browser
    val id = remember(browser) {
        browser.state.value.tabs.firstOrNull { it.url == Addresses.WELCOME }?.id?.also(browser::select) ?: browser.open(Addresses.WELCOME)
    }
    val window = LocalContext.current.findActivity()?.window
    val systemDark = isSystemInDarkTheme()
    DisposableEffect(browser, id) {
        browser.themeChosen = { theme ->
            runtime.settings.theme = theme
            window?.let {
                val bars = WindowCompat.getInsetsController(it, it.decorView)
                val light = theme == ThemeChoice.Light || (theme != ThemeChoice.Dark && !systemDark)
                bars.isAppearanceLightStatusBars = light
                bars.isAppearanceLightNavigationBars = light
            }
        }
        browser.welcomed = {
            browser.close(id)
            onDone()
        }
        onDispose {
            browser.themeChosen = {}
            browser.welcomed = {}
        }
    }
    Box(Modifier.fillMaxSize().background(LocalPalette.current.bg).imePadding()) { TabView(browser, id) }
}

/**
 * The phone's own setup, in three steps, each a list of what Oubli can use with whether it is on, checked again whenever
 * the user comes back from one of Android's pages: what Oubli needs to see the screen (in the order Android allows), the
 * messages, calls and day it reads, and Oubli as the phone's browser, search engine and assistant.
 */
@Composable
public fun Onboarding(runtime: RenRuntime, onFinish: () -> Unit) {
    val p = LocalPalette.current
    var step by rememberSaveable { mutableIntStateOf(1) }
    BackHandler(enabled = step > 1) { step-- }
    val density = LocalDensity.current
    val slide = with(density) { 24.dp.roundToPx() }
    val reduce = rememberReduceMotion()

    Column(Modifier.fillMaxSize().background(p.bg).statusBarsPadding()) {
        Box(Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 20.dp), contentAlignment = Alignment.CenterStart) {
            StepIndicator(step, STEPS)
        }
        AnimatedContent(step, Modifier.fillMaxWidth(), transitionSpec = { stepMotion(slide, reduce) }, label = "heading") { shown ->
            StepHeading(shown)
        }
        AnimatedContent(step, Modifier.weight(1f).fillMaxWidth(), transitionSpec = { stepMotion(slide, reduce) }, label = "step") { shown ->
            when (shown) {
                1 -> ScreenStep(next = { step = 2 }, later = onFinish)
                2 -> MessagesStep(next = { step = 3 })
                else -> DefaultsStep(runtime, onFinish)
            }
        }
    }
}

/** A step arrives from the side it is travelling to while the last one fades; with motion reduced it changes in place. */
private fun AnimatedContentTransitionScope<Int>.stepMotion(slide: Int, reduce: Boolean): ContentTransform {
    if (reduce) return fadeIn(tween(0)) togetherWith fadeOut(tween(0))
    val dir = if (targetState > initialState) 1 else -1
    val fade = tween<Float>(Motion.BASE, easing = Motion.Emphasized)
    val move = tween<IntOffset>(Motion.BASE, easing = Motion.Emphasized)
    return (slideInHorizontally(move) { dir * slide } + fadeIn(fade)) togetherWith
        (slideOutHorizontally(move) { -dir * slide } + fadeOut(fade))
}

/** Each step's headline, ended by the orange stop, and the line under it. */
private fun stepCopy(step: Int): Pair<AnnotatedString, String> = when (step) {
    1 -> headline("See your screen") to "Android keeps these off until you turn them on, top to bottom. Each opens its own page; come back here after."
    2 -> headline("Your messages and day") to "So Oubli can catch you up and act for you. It asks before it sends or calls."
    else -> headline("Make Oubli yours") to "Links, searches and your assistant key, all in Oubli."
}

private fun headline(text: String) = buildAnnotatedString {
    append(text)
    appendStop()
}

/** The display headline, left aligned, and its sub-line, which always holds two lines so the list stays put. */
@Composable
private fun StepHeading(step: Int) {
    val p = LocalPalette.current
    val (title, sub) = stepCopy(step)
    Column(Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 24.dp, bottom = 8.dp)) {
        BasicText(
            title,
            Modifier.fillMaxWidth().semantics { heading() },
            style = Headline.copy(color = p.ink),
            maxLines = 1,
            inlineContent = stopContent(),
            autoSize = TextAutoSize.StepBased(minFontSize = HEADLINE_MIN, maxFontSize = Headline.fontSize, stepSize = 1.sp),
        )
        Spacer(Modifier.height(8.dp))
        Text(sub, style = Type.body.copy(lineBreak = LineBreak.Heading), color = p.ink2, minLines = 2, modifier = Modifier.widthIn(max = 330.dp))
    }
}

/** The scrolling list of a step under its headline, over its footer of keys. */
@Composable
private fun StepScaffold(keys: @Composable ColumnScope.() -> Unit, content: @Composable ColumnScope.() -> Unit) {
    val density = LocalDensity.current
    // The last row clears the footer however tall it grows (a wrapped link at large text sizes).
    var footer by remember { mutableStateOf(168.dp) }
    Box(Modifier.fillMaxSize()) {
        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(start = 20.dp, end = 20.dp, top = 16.dp, bottom = footer + 8.dp),
            content = content,
        )
        FadeFooter(
            Modifier.align(Alignment.BottomCenter).onSizeChanged { footer = with(density) { it.height.toDp() } },
            content = keys,
        )
    }
}

/** A counter that goes up each time the app comes back to the front, so a step's rows check Android again. */
@Composable
private fun rememberResumes(): Int {
    var resumes by remember { mutableIntStateOf(0) }
    LifecycleResumeEffect(Unit) {
        resumes++
        onPauseOrDispose { }
    }
    return resumes
}

@Composable
private fun ScreenStep(next: () -> Unit, later: () -> Unit) {
    val context = LocalContext.current
    val refresh = rememberResumes()
    StepScaffold(
        keys = {
            StepKey("Continue", next)
            FooterLink("Set up later in Settings", later)
        },
    ) {
        RenCard(Modifier.enter(0), padding = PaddingValues(0.dp)) { ScreenAccessRows(context, refresh) }
    }
}

@Composable
private fun MessagesStep(next: () -> Unit) {
    val context = LocalContext.current
    var changes by remember { mutableIntStateOf(0) }
    val refresh = rememberResumes() + changes
    val missing = remember(refresh) { missingPermissions(context) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { changes++ }
    StepScaffold(
        keys = {
            if (missing.isEmpty()) {
                StepKey("Continue", next)
            } else {
                StepKey("Allow all") { ask.launch(missing.toTypedArray()) }
                FooterLink("Skip for now", next)
            }
        },
    ) {
        RenCard(Modifier.enter(0), padding = PaddingValues(0.dp)) { RuntimeAccessRows(context, refresh) { changes++ } }
    }
}

@Composable
private fun DefaultsStep(runtime: RenRuntime, onFinish: () -> Unit) {
    val context = LocalContext.current
    var changes by remember { mutableIntStateOf(0) }
    val refresh = rememberResumes() + changes
    val settings = runtime.settings
    var voice by remember { mutableStateOf(settings.voiceModel) }
    StepScaffold(keys = { StepKey("Done", onFinish) }) {
        RenCard(Modifier.enter(0), padding = PaddingValues(0.dp)) {
            DefaultRoleRows(context, refresh) { changes++ }
            Toggle("Talk key", voice, "Shows the mic key, so you can talk to Oubli out loud.") {
                voice = it
                settings.voiceModel = it
            }
            HeyRenRows(runtime, refresh)
        }
    }
}

/** A step's primary key; it drops its arrow when the label would otherwise be cut short (narrow phones, large text). */
@Composable
private fun StepKey(text: String, onClick: () -> Unit) {
    val measurer = rememberTextMeasurer()
    val density = LocalDensity.current
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val label = remember(text, measurer, density) { measurer.measure(text, Type.label).size.width }
        // The pill's padding either side, then the arrow and its gap.
        val arrow = label + with(density) { (48.dp + 28.dp).toPx() } <= constraints.maxWidth
        PrimaryKey(text, onClick, trailingArrow = arrow)
    }
}

/** A text link in [TextKey]'s look whose label wraps instead of clipping on narrow screens with large text. */
@Composable
private fun FooterLink(text: String, onClick: () -> Unit) {
    val p = LocalPalette.current
    val haptics = LocalHapticFeedback.current
    val source = remember { MutableInteractionSource() }
    val pressed by source.collectIsPressedAsState()
    val ink = p.ink2
    Row(
        Modifier.heightIn(min = 44.dp).clip(RoundedCornerShape(50))
            .clickable(interactionSource = source, indication = null, role = Role.Button) {
                haptics.performHapticFeedback(HapticFeedbackType.VirtualKey)
                onClick()
            }
            .alpha(if (pressed) 0.55f else 1f).padding(horizontal = 12.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        CapsText(text, Type.caption.copy(fontSize = 14.sp, lineHeight = 18.sp), ink, textAlign = TextAlign.Center)
    }
}

internal fun Context.holdsBrowserRole(): Boolean {
    val roles = getSystemService(RoleManager::class.java) ?: return false
    return roles.isRoleAvailable(RoleManager.ROLE_BROWSER) && roles.isRoleHeld(RoleManager.ROLE_BROWSER)
}

/** Android's own prompt to make Oubli the default browser, or null where the phone has no browser role. */
internal fun Context.browserRoleIntent(): Intent? {
    val roles = getSystemService(RoleManager::class.java) ?: return null
    return if (roles.isRoleAvailable(RoleManager.ROLE_BROWSER)) roles.createRequestRoleIntent(RoleManager.ROLE_BROWSER) else null
}

/** Oubli's own switch in Notification access (Android 11 and later), else the Notification access list. */
internal fun Context.openNotificationAccess() {
    if (Build.VERSION.SDK_INT >= 30) {
        val detail = Intent(AndroidSettings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
            .putExtra(AndroidSettings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, ComponentName(this, RenNotificationListener::class.java).flattenToString())
        try {
            startActivity(detail)
            return
        } catch (_: ActivityNotFoundException) {
        }
    }
    openSettingsPage(Intent(AndroidSettings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
}

/**
 * Opens one of Android's settings pages. Android's docs for these pages say a phone may not have one ("a matching Activity
 * may not exist, so ensure you safeguard against this"), so a missing page says so instead of crashing Oubli.
 */
internal fun Context.openSettingsPage(intent: Intent) {
    try {
        startActivity(intent)
    } catch (_: ActivityNotFoundException) {
        Toast.makeText(this, "This phone doesn't have that settings page.", Toast.LENGTH_LONG).show()
    }
}
