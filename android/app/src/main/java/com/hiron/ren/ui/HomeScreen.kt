package com.hiron.ren.ui

import android.text.format.DateFormat
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CalendarToday
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.FormatQuote
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.Public
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hiron.ren.device.ScreenOperator
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.Clipboard
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.NativeClipboard
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.hiron.ren.core.Activity
import com.hiron.ren.core.ChatMessage
import com.hiron.ren.core.PromptAttachment
import com.hiron.ren.core.PromptAttachments
import com.hiron.ren.core.RenRuntime
import com.hiron.ren.core.RenState
import kotlinx.coroutines.delay
import java.util.Calendar
import java.util.Date

/** One-tap requests on the dock, the widget and the launcher shortcuts: the things people ask Ren for most. */
public enum class Quick(public val label: String, public val tag: String, public val prompt: String) {
    CatchUp("Catch me up", "ALL", "Catch me up: unread texts, missed calls, messages callers left, and anything waiting on me."),
    MyDay("My day", "CAL", "What's on my calendar today?"),
    Texts("Texts", "SMS", "Read my unread texts and suggest replies."),
    Calls("Calls", "TEL", "Did anyone call or leave a message? Tell me what they wanted."),
    ;

    public companion object {
        public fun of(key: String?): Quick? = entries.firstOrNull { it.name.equals(key, ignoreCase = true) }
    }
}

public const val STAGE_HINT: String = "Drag to look · tap to say hi"

/** The page's side margins: 20dp, and 16dp on phones under 360dp wide. */
@Composable
private fun gutter(): Dp {
    val wide = with(LocalDensity.current) { LocalWindowInfo.current.containerSize.width.toDp() }
    return if (wide > 0.dp && wide < 360.dp) 16.dp else 20.dp
}

/**
 * Home: Ren on its stage with a greeting and the quick keys until there is a conversation. A conversation, typed or
 * spoken, takes the whole panel, with Ren's stage folded into a bar over it that opens like an accordion. The
 * composer stays at the bottom of both.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
public fun HomeScreen(
    runtime: RenRuntime,
    state: RenState,
    onListen: () -> Unit,
    onReviewApprovals: () -> Unit,
    focusRequests: Int = 0,
) {
    val p = LocalPalette.current
    val keyboard = WindowInsets.isImeVisible
    val chatting = state.messages.isNotEmpty()
    val voice = runtime.settings.voiceModel
    var stage by rememberSaveable { mutableStateOf(false) }
    // Whether Ren's App operator is connected, read again whenever Ren comes back from Android's settings.
    var resumed by remember { mutableIntStateOf(0) }
    LifecycleResumeEffect(Unit) {
        resumed++
        onPauseOrDispose { }
    }
    val blind = remember(resumed) { !ScreenOperator.connected }
    var setup by rememberSaveable { mutableStateOf(false) }
    if (setup) ScreenAccessSheet(onDismiss = { setup = false })
    Column(Modifier.fillMaxSize().background(p.bg)) {
        if (chatting) {
            ChatBar(stage, onStage = { stage = !stage }, onNewChat = if (state.voice) null else runtime::newChat)
            AnimatedVisibility(stage) {
                StageFrame(Modifier.fillMaxWidth().height(STAGE_FOLD), framed = false) {
                    RobotView(runtime, Modifier.fillMaxSize(), focus = RobotFocus.Stage)
                }
            }
        } else {
            val idle = !keyboard
            val fade by animateDpAsState(if (idle) 260.dp else 96.dp, tween(Motion.SLOW, easing = Motion.Emphasized), label = "fade")
            StageFrame(Modifier.weight(1f).fillMaxWidth(), framed = false, hint = if (idle) STAGE_HINT else null) {
                // While the greeting shows, Ren stands in the upper part of the stage with the words under its feet.
                RobotView(runtime, Modifier.fillMaxSize(), focus = if (idle) RobotFocus.Greet else RobotFocus.Stage)
                // The stage melts into what sits below it, and the greeting stays legible over the floor.
                Box(
                    Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(fade)
                        .background(Brush.verticalGradient(0f to Color.Transparent, 0.5f to p.bg.copy(alpha = 0.78f), 1f to p.bg)),
                )
                StageGreeting(idle, state, voice)
            }
        }
        AnimatedVisibility(state.approvals.isNotEmpty()) {
            val count = state.approvals.size
            Banner(if (count == 1) "Ren is waiting on 1 action" else "Ren is waiting on $count actions", "Review", onReviewApprovals)
        }
        AnimatedVisibility(blind && state.approvals.isEmpty()) {
            Banner("Ren can't see your screen", "Set up") { setup = true }
        }
        if (chatting) {
            ChatView(state, Modifier.weight(1f).fillMaxWidth())
        } else {
            state.lastError?.let { ErrorNote(it, Modifier.padding(horizontal = gutter(), vertical = 8.dp)) }
        }
        val attachments by runtime.attachments.collectAsStateWithLifecycle()
        // Work mode is the Strands agents' (Settings › Agents); the ElevenLabs agents' tools are set in ElevenLabs.
        var work by remember { mutableStateOf(runtime.settings.workFolder) }
        var choosing by rememberSaveable { mutableStateOf(false) }
        var picking by rememberSaveable { mutableStateOf(false) }
        var picked by remember { mutableIntStateOf(0) }
        if (picking) {
            ModelPickerSheet(runtime, onDismiss = {
                picking = false
                picked++
            })
        }
        if (choosing) {
            WorkDialog(work, onDone = { choice ->
                choosing = false
                if (choice != null) {
                    work = choice.ifEmpty { null }
                    runtime.work(work)
                }
            })
        }
        Dock(
            quick = !chatting && !keyboard,
            voice = voice,
            listening = state.activity == Activity.Listening,
            focusRequests = focusRequests,
            attachments = attachments,
            onPaste = runtime::attachPaste,
            onRemove = runtime::detach,
            onSend = { val _ = runtime.send(it) },
            onListen = onListen,
            work = if (runtime.settings.provider.strands != null) work.orEmpty() else null,
            onWork = { choosing = true },
            model = modelLabel(runtime, picked),
            onModel = { picking = true },
        )
    }
}

/** How tall Ren's stage opens over a conversation. */
private val STAGE_FOLD = 240.dp

public const val SHOW_REN: String = "Show Ren"

/** The bar over a conversation: it opens and folds Ren's stage, and starts a new chat when [onNewChat] is set. */
@Composable
private fun ChatBar(stage: Boolean, onStage: () -> Unit, onNewChat: (() -> Unit)?) {
    val p = LocalPalette.current
    val turn by animateFloatAsState(if (stage) 180f else 0f, tween(Motion.QUICK), label = "turn")
    Row(Modifier.fillMaxWidth().height(48.dp).padding(end = gutter() - 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Row(
            Modifier.weight(1f).fillMaxHeight().clickable(role = Role.Button, onClick = onStage).padding(start = gutter()),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Eyebrow("Conversation", dot = false)
            Spacer(Modifier.width(6.dp))
            Icon(Icons.Outlined.KeyboardArrowDown, if (stage) "Hide Ren" else SHOW_REN, Modifier.size(18.dp).rotate(turn), tint = p.ink2)
        }
        if (onNewChat != null) Keycap("New chat", onNewChat)
    }
}

/** Why something failed, as a coral dot and a plain sentence on glass. */
@Composable
private fun ErrorNote(error: String, modifier: Modifier = Modifier) {
    val p = LocalPalette.current
    val shape = RoundedCornerShape(20.dp)
    Column(
        modifier.fillMaxWidth().clip(shape).background(p.raised).border(1.dp, p.line, shape).padding(horizontal = 18.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        DotLine(error, p.danger)
    }
}

/** A status dot set on the first line of a sentence that may wrap. */
@Composable
private fun DotLine(text: String, color: Color, modifier: Modifier = Modifier) {
    val p = LocalPalette.current
    Row(modifier) {
        // The dot sits on the middle of the first line (the body style's line is 19sp high).
        Box(Modifier.height(19.dp), contentAlignment = Alignment.Center) { SignalDot(color) }
        Spacer(Modifier.width(12.dp))
        Text(text, style = Type.body, color = p.ink)
    }
}

public const val STAGE_TAG: String = "stage"

@Composable
private fun BoxScope.StageGreeting(visible: Boolean, state: RenState, voice: Boolean) {
    AnimatedVisibility(
        visible = visible,
        enter = fadeIn(tween(Motion.SLOW)) + slideInVertically(tween(Motion.SLOW, easing = Motion.Emphasized)) { it / 4 },
        exit = fadeOut(tween(Motion.QUICK)),
        // Clears the stage hint under it.
        modifier = Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(start = gutter(), end = gutter(), bottom = 60.dp),
    ) { Greeting(state, voice) }
}

/** The greeting in the poster cut: the hero line of the page. */
private val GREETING = Type.greeting

/** The date and time as an eyebrow, the greeting set large in the poster cut, and one quiet line on what comes next. */
@Composable
private fun Greeting(state: RenState, voice: Boolean) {
    val p = LocalPalette.current
    val context = LocalContext.current
    val now by produceState(System.currentTimeMillis()) {
        while (true) {
            delay(30_000)
            value = System.currentTimeMillis()
        }
    }
    val hour = Calendar.getInstance().apply { timeInMillis = now }.get(Calendar.HOUR_OF_DAY)
    // The line's two words, by the hour.
    val (lead, lift) = when (hour) {
        in 5..11 -> "Good" to "morning"
        in 12..16 -> "Good" to "afternoon"
        in 17..21 -> "Good" to "evening"
        else -> "Up" to "late"
    }
    val date = DateFormat.format("EEE d MMM", Date(now)).toString()
    val time = DateFormat.getTimeFormat(context).format(Date(now))
    val (note, tone) = when {
        state.approvals.isNotEmpty() -> "${state.approvals.size} waiting on you" to p.amb
        voice -> "Tap the mic or pick a key below." to null
        else -> "Type below or pick a key." to null
    }
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
        Eyebrow("$date · $time", dot = false)
        Spacer(Modifier.height(10.dp))
        Text(
            buildAnnotatedString {
                append("$lead ")
                append(lift)
                appendVoltStop()
            },
            style = GREETING, color = p.ink, textAlign = TextAlign.Center, inlineContent = voltStopContent(),
        )
        Spacer(Modifier.height(12.dp))
        Row(verticalAlignment = Alignment.CenterVertically) {
            // Something that needs the user is a status: a dot in its colour and the words in ink.
            if (tone != null) {
                SignalDot(tone, live = tone == p.amb)
                Spacer(Modifier.width(10.dp))
            }
            Text(note, style = Type.bodyLg, color = if (tone != null) p.ink else p.ink2, textAlign = TextAlign.Center)
        }
    }
}

/** Something that needs the user: a live signal dot and a sentence on a card, and the [key] pill. */
@Composable
private fun Banner(text: String, key: String, onClick: () -> Unit) {
    val p = LocalPalette.current
    val shape = RoundedCornerShape(20.dp)
    Row(
        Modifier.padding(horizontal = gutter(), vertical = 8.dp).fillMaxWidth()
            .clip(shape).background(p.raised).border(1.dp, p.amb.copy(alpha = 0.28f), shape)
            .clickable(onClick = onClick)
            .padding(start = 20.dp, end = 10.dp, top = 10.dp, bottom = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        SignalDot(p.amb, live = true)
        Spacer(Modifier.width(14.dp))
        Text(text, style = Type.title, color = p.ink, modifier = Modifier.weight(1f))
        Spacer(Modifier.width(14.dp))
        Keycap(key, onClick, tone = KeyTone.Accent)
    }
}

public const val COMPOSER_TAG: String = "composer"
public const val ATTACHMENTS_TAG: String = "attachments"

public const val WORK_TAG: String = "work"

/** The composer's model pill, which opens Provider, Model and Reasoning Effort. */
public const val MODEL_TAG: String = "model"

/**
 * Work mode, Claude Code's way of working on the phone: Ren works in a folder on the user's own computer through
 * Desktop Commander on Ren's hub. [onDone] gets the folder to start in, "" to stop, or null to leave it as it is.
 */
@Composable
private fun WorkDialog(folder: String?, onDone: (String?) -> Unit) {
    val p = LocalPalette.current
    var typed by rememberSaveable { mutableStateOf(folder ?: "~") }
    val start = { if (typed.isNotBlank()) onDone(typed.trim()) }
    AlertDialog(
        onDismissRequest = { onDone(null) },
        containerColor = p.card,
        title = { Text("Work on your computer", style = Type.headline, color = p.ink) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    "Ren reads, edits and runs things in this folder on your computer, like a coding agent in a terminal.",
                    style = Type.body,
                    color = p.ink2,
                )
                RecessedField(
                    typed,
                    { typed = it },
                    placeholder = "~/Projects/my-app",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Done),
                    keyboardActions = KeyboardActions(onDone = { start() }),
                )
            }
        },
        confirmButton = { TextButton(onClick = start) { Text(if (folder == null) "Start" else "Change", style = Type.button, color = p.accent) } },
        dismissButton = {
            if (folder != null) {
                TextButton(onClick = { onDone("") }) { Text("Stop work mode", style = Type.button, color = p.ink2) }
            } else {
                TextButton(onClick = { onDone(null) }) { Text("Cancel", style = Type.button, color = p.ink2) }
            }
        },
    )
}

/** A quick request: a soft outline pill in Inter, its touch area kept at 48dp; volt while [on]. */
@Composable
private fun QuickPill(text: String, onClick: () -> Unit, on: Boolean = false) {
    val p = LocalPalette.current
    val haptics = LocalHapticFeedback.current
    val source = remember { MutableInteractionSource() }
    val pressed by source.collectIsPressedAsState()
    val pill = RoundedCornerShape(50)
    Box(
        Modifier.minimumInteractiveComponentSize()
            .clickable(interactionSource = source, indication = null, role = Role.Button) {
                haptics.performHapticFeedback(HapticFeedbackType.VirtualKey)
                onClick()
            },
        contentAlignment = Alignment.Center,
    ) {
        Box(
            Modifier.height(38.dp).clip(pill).background(if (pressed) p.cardHi else Color.Transparent)
                .border(1.dp, if (on) p.accent else if (pressed) p.ink.copy(alpha = 0.28f) else p.lineHi, pill).padding(horizontal = 16.dp),
            contentAlignment = Alignment.Center,
        ) { Text(text, style = Type.labelLg, color = p.ink, maxLines = 1) }
    }
}

/**
 * The composer: a rounded field card on a hairline that takes a volt ring, border and caret while focused.
 * [fieldModifier] goes on the text field itself.
 */
@Composable
private fun ComposerField(
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String,
    onSend: () -> Unit,
    modifier: Modifier = Modifier,
    fieldModifier: Modifier = Modifier,
) {
    val p = LocalPalette.current
    val source = remember { MutableInteractionSource() }
    val focused by source.collectIsFocusedAsState()
    val shape = RoundedCornerShape(26.dp)
    BasicTextField(
        value = value,
        onValueChange = onValueChange,
        modifier = modifier.then(fieldModifier),
        singleLine = false,
        maxLines = 5,
        textStyle = Type.bodyLg.copy(color = p.ink),
        cursorBrush = SolidColor(p.accent),
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
        keyboardActions = KeyboardActions(onSend = { onSend() }),
        interactionSource = source,
        decorationBox = { inner ->
            Box(
                Modifier.fillMaxWidth().heightIn(min = 52.dp).ring(p.accent.copy(alpha = 0.16f), shape, focused, gap = 2.dp)
                    .clip(shape).background(p.field)
                    .border(1.dp, if (focused) p.accent.copy(alpha = 0.55f) else p.lineHi, shape)
                    .padding(horizontal = 20.dp, vertical = 14.dp),
                contentAlignment = Alignment.CenterStart,
            ) {
                if (value.isEmpty()) Text(placeholder, style = Type.bodyLg, color = p.ink2, maxLines = 1, overflow = TextOverflow.Ellipsis)
                inner()
            }
        },
    )
}

/**
 * Hands what the field would paste to [onPaste] instead, so a paste (the toolbar's Paste or Ctrl+V) becomes a card.
 * The field reads the clipboard through [LocalClipboard] only when it pastes, so an empty clip pastes as usual.
 */
@Composable
private fun PasteAsAttachment(onPaste: (String) -> Unit, content: @Composable () -> Unit) {
    val clipboard = LocalClipboard.current
    val latest by rememberUpdatedState(onPaste)
    val pasting = remember(clipboard) {
        object : Clipboard {
            override suspend fun getClipEntry(): ClipEntry? {
                val entry = clipboard.getClipEntry() ?: return null
                val text = entry.clipData.takeIf { it.itemCount > 0 }?.getItemAt(0)?.text?.toString()
                if (text.isNullOrBlank()) return entry
                latest(text)
                return null
            }

            override suspend fun setClipEntry(clipEntry: ClipEntry?) = clipboard.setClipEntry(clipEntry)

            override val nativeClipboard: NativeClipboard get() = clipboard.nativeClipboard
        }
    }
    CompositionLocalProvider(LocalClipboard provides pasting, content = content)
}

/** ren desktop's attachment card: a paste's volt tile or the kind's icon, the title, its meta line, and remove. */
@Composable
private fun AttachmentCard(item: PromptAttachment, onRemove: () -> Unit) {
    val p = LocalPalette.current
    val shape = RoundedCornerShape(14.dp)
    val tile = RoundedCornerShape(10.dp)
    Row(
        Modifier.widthIn(max = 272.dp).clip(shape).background(p.card).border(1.dp, p.lineHi, shape).padding(start = 6.dp, top = 6.dp, bottom = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val pasted = item.kind == PromptAttachments.PASTED
        Box(
            Modifier.size(32.dp).clip(tile).then(
                if (pasted) Modifier.background(Brush.linearGradient(listOf(Color(0xFF8D98FE), Color(0xFF5543FF), Color(0xFF3429A7))))
                else Modifier.background(p.cardHi).border(1.dp, p.line, tile),
            ),
            contentAlignment = Alignment.Center,
        ) {
            val icon = when (item.kind) {
                PromptAttachments.PASTED -> Icons.Outlined.FormatQuote
                "tab" -> Icons.Outlined.Public
                "conversation" -> Icons.Outlined.ChatBubbleOutline
                "event" -> Icons.Outlined.CalendarToday
                else -> Icons.Outlined.Description
            }
            Icon(icon, null, Modifier.size(16.dp), tint = if (pasted) Color.White else p.ink2)
        }
        Column(Modifier.weight(1f, fill = false).padding(start = 10.dp)) {
            Text(item.title, style = Type.labelLg.copy(fontWeight = FontWeight.SemiBold), color = p.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(item.meta, style = Type.labelSm, color = p.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Box(
            Modifier.minimumInteractiveComponentSize().clickable(role = Role.Button, onClickLabel = "Remove ${item.title}", onClick = onRemove),
            contentAlignment = Alignment.Center,
        ) { Icon(Icons.Outlined.Close, "Remove ${item.title}", Modifier.size(16.dp), tint = p.muted) }
    }
}

/**
 * The dock: the model pill ([model], which [onModel] opens), Work, the quick requests when [quick], the composer's
 * attachment cards (a paste, what Ask Ren opened), then the composer with its talk or send key. A paste becomes a card,
 * as in ren desktop's composer.
 */
@Composable
private fun Dock(
    quick: Boolean,
    voice: Boolean,
    listening: Boolean,
    focusRequests: Int,
    attachments: List<PromptAttachment>,
    onPaste: (String) -> Unit,
    onRemove: (String) -> Unit,
    onSend: (String) -> Unit,
    onListen: () -> Unit,
    work: String?,
    onWork: () -> Unit,
    model: String,
    onModel: () -> Unit,
) {
    val p = LocalPalette.current
    val gutter = gutter()
    var text by rememberSaveable { mutableStateOf("") }
    val focus = remember { FocusRequester() }
    val ime = LocalSoftwareKeyboardController.current
    LaunchedEffect(focusRequests) {
        if (focusRequests > 0) {
            focus.requestFocus()
            ime?.show()
        }
    }
    val sendable = text.isNotBlank() || attachments.isNotEmpty()
    val send = {
        if (sendable) {
            onSend(text.trim())
            text = ""
        }
    }
    Column(Modifier.fillMaxWidth().background(p.bg).padding(top = 4.dp)) {
        // [work] is the work folder, empty while work mode is off, and null where there is no work mode.
        val working = !work.isNullOrEmpty()
        ChipRail(Modifier.padding(top = 6.dp), start = gutter) {
            item(key = MODEL_TAG) { QuickPill(model, onModel) }
            if (work != null) item(key = WORK_TAG) { QuickPill(if (working) "Work · $work" else "Work", onWork, on = working) }
            if (quick) items(Quick.entries, key = { it.name }) { q -> QuickPill(q.label, { onSend(q.prompt) }) }
        }
        if (attachments.isNotEmpty()) {
            ChipRail(Modifier.padding(top = 10.dp).testTag(ATTACHMENTS_TAG), start = gutter) {
                items(attachments, key = { it.id }) { item -> AttachmentCard(item, onRemove = { onRemove(item.id) }) }
            }
        }
        Row(Modifier.fillMaxWidth().padding(start = gutter, end = gutter - 4.dp, top = 10.dp, bottom = 14.dp), verticalAlignment = Alignment.Bottom) {
            PasteAsAttachment(onPaste) { ComposerField(
                text, { text = it },
                placeholder = "Ask Ren anything",
                onSend = { send() },
                modifier = Modifier.weight(1f),
                fieldModifier = Modifier.focusRequester(focus).testTag(COMPOSER_TAG),
            ) }
            Spacer(Modifier.width(10.dp))
            // A field-high slot: the talk key's ring spills past it without changing the row's height.
            Box(Modifier.size(width = 56.dp, height = 52.dp), contentAlignment = Alignment.Center) {
                val unbounded = Modifier.wrapContentSize(unbounded = true)
                when {
                    sendable -> SendKey(send, unbounded)
                    voice -> TalkKey(if (listening) TalkState.Listening else TalkState.Idle, onListen, "Speak to Ren", unbounded)
                    else -> Box(
                        unbounded.alpha(0.4f).clearAndSetSemantics {
                            contentDescription = "Send"
                            disabled()
                        },
                    ) { SendKey({}) }
                }
            }
        }
    }
}
