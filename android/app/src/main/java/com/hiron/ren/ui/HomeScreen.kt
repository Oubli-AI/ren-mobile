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
import androidx.compose.foundation.layout.BoxWithConstraints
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
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import java.util.Calendar
import java.util.Date

/** One-tap requests on the dock, the widget and the launcher shortcuts: the things people ask Oubli for most. */
public enum class Quick(public val label: String, public val tag: String, public val detail: String, public val prompt: String) {
    CatchUp("Catch me up", "ALL", "What's waiting", "Catch me up: unread texts, missed calls, messages callers left, and anything waiting on me."),
    MyDay("My day", "CAL", "Today's calendar", "What's on my calendar today?"),
    Texts("Texts", "SMS", "Unread, replies", "Read my unread texts and suggest replies."),
    Calls("Calls", "TEL", "Missed calls", "Did anyone call or leave a message? Tell me what they wanted."),
    ;

    public companion object {
        public fun of(key: String?): Quick? = entries.firstOrNull { it.name.equals(key, ignoreCase = true) }
    }
}

/** The page's side margins: 20dp, and 16dp on phones under 360dp wide. */
@Composable
private fun gutter(): Dp {
    val wide = with(LocalDensity.current) { LocalWindowInfo.current.containerSize.width.toDp() }
    return if (wide > 0.dp && wide < 360.dp) 16.dp else 20.dp
}

/**
 * The agent panel's page: the greeting, big and alone, until there is a conversation, which then takes the page. The
 * composer stays at the bottom of both, with the quick requests as four cards over it while the page is empty.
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
    // Whether Android has Oubli's App operator connected, and why it went off when Android's record says.
    val context = LocalContext.current
    val operator by ScreenOperator.state.collectAsStateWithLifecycle()
    val blind = !operator
    val offReason = remember(blind) { if (blind) ScreenOperator.offReason(context) else null }
    var setup by rememberSaveable { mutableStateOf(false) }
    if (setup) ScreenAccessSheet(onDismiss = { setup = false })
    // The ElevenLabs voice agent shows as its Matrix while the user talks to it; the strip recomposes only as it comes and goes.
    val matrix by remember(runtime) { runtime.matrix.map { it != null }.distinctUntilChanged() }.collectAsStateWithLifecycle(false)
    Column(Modifier.fillMaxSize().background(p.bg)) {
        AnimatedVisibility(state.approvals.isNotEmpty()) {
            val count = state.approvals.size
            Banner(if (count == 1) "Oubli is waiting on 1 action" else "Oubli is waiting on $count actions", "Review", onReviewApprovals)
        }
        AnimatedVisibility(blind && state.approvals.isEmpty()) {
            Banner(offReason ?: "Oubli can't see your screen", "Set up") { setup = true }
        }
        if (matrix) AgentMatrixView(runtime.matrix, Modifier.fillMaxWidth().height(MATRIX_HEIGHT))
        if (chatting) {
            ChatView(state, Modifier.weight(1f).fillMaxWidth())
        } else {
            // The greeting shows only where it fits whole: with the keyboard up the page gives its room to the composer.
            BoxWithConstraints(Modifier.weight(1f).fillMaxWidth().padding(horizontal = gutter())) {
                val room = maxHeight
                Column {
                    if (!matrix && room >= GREETING_ROOM) Greeting(voice, Modifier.padding(top = 24.dp))
                    state.lastError?.let { ErrorNote(it, Modifier.padding(top = 24.dp)) }
                }
            }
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

/** The voice agent's Matrix strip: the 7 by 7 Matrix (148 px) with room around it. */
private val MATRIX_HEIGHT = 176.dp

/** The height the greeting needs: its top margin, two display lines and the line under them. */
private val GREETING_ROOM = 160.dp

/** Why something failed, as a coral dot and a plain sentence on a flat card. */
@Composable
private fun ErrorNote(error: String, modifier: Modifier = Modifier) {
    val p = LocalPalette.current
    Box(modifier.fillMaxWidth().clip(RoundedCornerShape(Radius.card)).background(p.card).padding(16.dp)) {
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

/** The greeting: the page's one big line, left aligned with the orange stop, and one quiet line under it. */
@Composable
private fun Greeting(voice: Boolean, modifier: Modifier = Modifier) {
    val p = LocalPalette.current
    val now by produceState(System.currentTimeMillis()) {
        while (true) {
            delay(30_000)
            value = System.currentTimeMillis()
        }
    }
    val hour = Calendar.getInstance().apply { timeInMillis = now }.get(Calendar.HOUR_OF_DAY)
    val (lead, lift) = when (hour) {
        in 5..11 -> "Good" to "morning"
        in 12..16 -> "Good" to "afternoon"
        in 17..21 -> "Good" to "evening"
        else -> "Up" to "late"
    }
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            buildAnnotatedString {
                append("$lead\n")
                append(lift)
                appendStop()
            },
            style = Type.display.copy(fontSize = 44.sp, lineHeight = 44.sp), color = p.ink, inlineContent = stopContent(),
        )
        Text(if (voice) "Type, talk, or pick one below." else "Type, or pick one below.", style = Type.body, color = p.ink2)
    }
}

/** Something that needs the user: a live signal dot and a sentence on a card, and the [key] pill. */
@Composable
private fun Banner(text: String, key: String, onClick: () -> Unit) {
    val p = LocalPalette.current
    Row(
        Modifier.padding(horizontal = gutter(), vertical = 8.dp).fillMaxWidth()
            .clip(RoundedCornerShape(Radius.card)).background(p.card)
            .clickable(onClick = onClick)
            .padding(start = 16.dp, end = 8.dp, top = 8.dp, bottom = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        SignalDot(p.amb, live = true)
        Spacer(Modifier.width(16.dp))
        Text(text, style = Type.label, color = p.ink, modifier = Modifier.weight(1f))
        Spacer(Modifier.width(16.dp))
        Keycap(key, onClick, tone = KeyTone.Accent)
    }
}

public const val COMPOSER_TAG: String = "composer"
public const val ATTACHMENTS_TAG: String = "attachments"

public const val WORK_TAG: String = "work"

/** The composer's model pill, which opens Provider, Model and Reasoning Effort. */
public const val MODEL_TAG: String = "model"

/**
 * Work mode, Claude Code's way of working on the phone: Oubli works in a folder on the user's own computer through
 * Desktop Commander on Oubli's hub. [onDone] gets the folder to start in, "" to stop, or null to leave it as it is.
 */
@Composable
private fun WorkDialog(folder: String?, onDone: (String?) -> Unit) {
    val p = LocalPalette.current
    var typed by rememberSaveable { mutableStateOf(folder ?: "~") }
    val start = { if (typed.isNotBlank()) onDone(typed.trim()) }
    AlertDialog(
        onDismissRequest = { onDone(null) },
        containerColor = p.card,
        title = { Text("Work on your computer", style = Type.heading, color = p.ink) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    "Oubli reads, edits and runs things in this folder on your computer, like a coding agent in a terminal.",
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
        confirmButton = { TextButton(onClick = start) { Text(if (folder == null) "Start" else "Change", style = Type.label, color = p.accent) } },
        dismissButton = {
            if (folder != null) {
                TextButton(onClick = { onDone("") }) { Text("Stop work mode", style = Type.label, color = p.ink2) }
            } else {
                TextButton(onClick = { onDone(null) }) { Text("Cancel", style = Type.label, color = p.ink2) }
            }
        },
    )
}

/** A pill on the dock: the model and Work, a flat fill with its touch area kept at 48dp; ink while [on]. */
@Composable
private fun QuickPill(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, on: Boolean = false) {
    val p = LocalPalette.current
    val haptics = LocalHapticFeedback.current
    val source = remember { MutableInteractionSource() }
    val pressed by source.collectIsPressedAsState()
    val pill = RoundedCornerShape(50)
    Box(
        modifier.minimumInteractiveComponentSize()
            .clickable(interactionSource = source, indication = null, role = Role.Button) {
                haptics.performHapticFeedback(HapticFeedbackType.VirtualKey)
                onClick()
            },
        contentAlignment = Alignment.Center,
    ) {
        Box(
            Modifier.fillMaxWidth().height(36.dp).clip(pill).background(if (on) p.accent else if (pressed) p.cardHi else p.card).padding(horizontal = 16.dp),
            contentAlignment = Alignment.Center,
        ) { Text(text, style = Type.caption, color = if (on) p.accentInk else p.ink2, maxLines = 1, overflow = TextOverflow.Ellipsis) }
    }
}

/** A quick request as a calm card: its name and what it covers. */
@Composable
private fun QuickCard(quick: Quick, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val p = LocalPalette.current
    val haptics = LocalHapticFeedback.current
    val source = remember { MutableInteractionSource() }
    val pressed by source.collectIsPressedAsState()
    Column(
        modifier.clip(RoundedCornerShape(Radius.card)).background(if (pressed) p.cardHi else p.card)
            .clickable(interactionSource = source, indication = null, role = Role.Button) {
                haptics.performHapticFeedback(HapticFeedbackType.VirtualKey)
                onClick()
            }
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        Text(quick.label, style = Type.label, color = p.ink, maxLines = 1)
        Text(quick.detail, style = Type.caption, color = p.ink2, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/**
 * The composer: a flat pill field that takes an ink edge and an orange caret while focused.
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
        textStyle = Type.body.copy(color = p.ink),
        cursorBrush = SolidColor(p.mark),
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
        keyboardActions = KeyboardActions(onSend = { onSend() }),
        interactionSource = source,
        decorationBox = { inner ->
            Box(
                Modifier.fillMaxWidth().heightIn(min = 52.dp)
                    .clip(shape).background(p.card)
                    .border(1.dp, if (focused) p.accent.copy(alpha = 0.55f) else Color.Transparent, shape)
                    .padding(horizontal = 20.dp, vertical = 14.dp),
                contentAlignment = Alignment.CenterStart,
            ) {
                if (value.isEmpty()) Text(placeholder, style = Type.body, color = p.ink2, maxLines = 1, overflow = TextOverflow.Ellipsis)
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

/** Oubli desktop's attachment card: a paste's ink tile or the kind's icon, the title, its meta line, and remove. */
@Composable
private fun AttachmentCard(item: PromptAttachment, onRemove: () -> Unit) {
    val p = LocalPalette.current
    val shape = RoundedCornerShape(14.dp)
    val tile = RoundedCornerShape(10.dp)
    Row(
        Modifier.widthIn(max = 272.dp).clip(shape).background(p.card).padding(start = 6.dp, top = 6.dp, bottom = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val pasted = item.kind == PromptAttachments.PASTED
        Box(
            Modifier.size(32.dp).clip(tile).then(
                if (pasted) Modifier.background(Brush.linearGradient(listOf(Color(0xFF8D98FE), Color(0xFF5543FF), Color(0xFF3429A7))))
                else Modifier.background(p.cardHi),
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
            Text(item.title, style = Type.caption.copy(fontWeight = FontWeight.SemiBold), color = p.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(item.meta, style = Type.caption, color = p.muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Box(
            Modifier.minimumInteractiveComponentSize().clickable(role = Role.Button, onClickLabel = "Remove ${item.title}", onClick = onRemove),
            contentAlignment = Alignment.Center,
        ) { Icon(Icons.Outlined.Close, "Remove ${item.title}", Modifier.size(16.dp), tint = p.muted) }
    }
}

/**
 * The dock: the quick requests as cards when [quick], the model pill ([model], which [onModel] opens), Work, the composer's
 * attachment cards (a paste, what Ask Oubli opened), then the composer with its talk or send key. A paste becomes a card,
 * as in Oubli desktop's composer.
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
    Column(Modifier.fillMaxWidth().background(p.bg)) {
        if (quick) {
            Column(Modifier.padding(horizontal = gutter).padding(bottom = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Quick.entries.chunked(2).forEach { pair ->
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        pair.forEach { q -> QuickCard(q, { onSend(q.prompt) }, Modifier.weight(1f)) }
                    }
                }
            }
        }
        // [work] is the work folder, empty while work mode is off, and null where there is no work mode.
        val working = !work.isNullOrEmpty()
        // The model and Work share one row, two thirds and one; the model has it all where there is no work mode.
        Row(Modifier.fillMaxWidth().padding(horizontal = gutter), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            QuickPill(model, onModel, Modifier.weight(2f).testTag(MODEL_TAG))
            if (work != null) QuickPill(if (working) "Work · $work" else "Work", onWork, Modifier.weight(1f).testTag(WORK_TAG), on = working)
        }
        if (attachments.isNotEmpty()) {
            ChipRail(Modifier.padding(top = 8.dp).testTag(ATTACHMENTS_TAG), start = gutter) {
                items(attachments, key = { it.id }) { item -> AttachmentCard(item, onRemove = { onRemove(item.id) }) }
            }
        }
        Row(Modifier.fillMaxWidth().padding(start = gutter, end = gutter - 4.dp, top = 8.dp, bottom = 16.dp), verticalAlignment = Alignment.Bottom) {
            PasteAsAttachment(onPaste) { ComposerField(
                text, { text = it },
                placeholder = "Ask Oubli anything",
                onSend = { send() },
                modifier = Modifier.weight(1f),
                fieldModifier = Modifier.focusRequester(focus).testTag(COMPOSER_TAG),
            ) }
            Spacer(Modifier.width(8.dp))
            // A field-high slot: the talk key's ring spills past it without changing the row's height.
            Box(Modifier.size(width = 56.dp, height = 52.dp), contentAlignment = Alignment.Center) {
                val unbounded = Modifier.wrapContentSize(unbounded = true)
                when {
                    sendable -> SendKey(send, unbounded)
                    voice -> TalkKey(if (listening) TalkState.Listening else TalkState.Idle, onListen, "Speak to Oubli", unbounded)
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
