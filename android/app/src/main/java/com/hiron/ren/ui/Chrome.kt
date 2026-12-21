package com.hiron.ren.ui

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.Path
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.hiron.ren.R
import com.hiron.ren.core.Activity
import com.hiron.ren.core.RenState

/** The name the user sees and hears. */
private const val BRAND = "Oubli"

/**
 * The bar across the top of the agent panel and the pages over the browser: one quiet row with the close key at the
 * start ([icon] and [label] when it goes back instead), [center] in the middle (Oubli's state on the panel) and [end] at
 * the end, on the page's own background.
 */
@Composable
public fun TopBar(
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector = Icons.Outlined.Close,
    label: String = "Close",
    center: @Composable () -> Unit = {},
    end: @Composable () -> Unit = {},
) {
    val p = LocalPalette.current
    Box(modifier.fillMaxWidth().background(p.bg).statusBarsPadding().height(56.dp).padding(horizontal = 4.dp)) {
        Box(Modifier.align(Alignment.CenterStart)) { IconKey(icon, label, onClose, tone = KeyTone.Bare) }
        Box(Modifier.align(Alignment.Center)) { center() }
        Box(Modifier.align(Alignment.CenterEnd)) { end() }
    }
}

/** What Oubli is doing, as one mono word: secondary ink while it rests, its state's colour while it works. */
@Composable
public fun StateWord(state: RenState) {
    val p = LocalPalette.current
    val status = status(state, p)
    Odometer(status.text.uppercase(), Type.eyebrow, if (status.live) status.color else p.ink2, overflow = TextOverflow.Ellipsis)
}

/** A page's title: the one big line at the top of Settings and Activity. */
@Composable
public fun PageTitle(text: String, modifier: Modifier = Modifier) {
    Text(
        text, style = Type.display, color = LocalPalette.current.ink,
        modifier = modifier.padding(top = 8.dp, bottom = 24.dp).semantics { heading() },
    )
}

/**
 * The logo: the OUBLI logotype as outlines, ink with the I in orange, the one mark. [size] sets its scale: the
 * letters stand [LOGOTYPE_HEIGHT_EM] of it tall. Read as "Oubli".
 */
@Composable
internal fun OubliWordmark(modifier: Modifier = Modifier, size: Float = 28f) {
    val p = LocalPalette.current
    val box = Modifier.size(width = (size * LOGOTYPE_WIDTH_EM).dp, height = (size * LOGOTYPE_HEIGHT_EM).dp)
    Box(modifier.clearAndSetSemantics { text = AnnotatedString(BRAND); heading() }) {
        Icon(painterResource(R.drawable.oubli_logotype), contentDescription = null, tint = p.ink, modifier = box)
        Icon(painterResource(R.drawable.oubli_logotype_dot), contentDescription = null, tint = p.mark, modifier = box)
    }
}

/** The logotype's box in ems (docs/design/oubli-logotype.json: 5282 by 704 font units, wide and low). */
private const val LOGOTYPE_HEIGHT_EM = 0.32f
private const val LOGOTYPE_WIDTH_EM = LOGOTYPE_HEIGHT_EM * 5282f / 704f

/**
 * The monogram: the logotype's O and its I side by side (the launcher icon's two strokes), the O in [o] and the I in
 * orange. [height] is the I's height.
 */
@Composable
internal fun OubliMonogram(o: Color, modifier: Modifier = Modifier, height: Dp = 16.dp) {
    val bar = LocalPalette.current.mark
    Canvas(modifier.size(width = height * (18.9f / 10.4f), height = height).clearAndSetSemantics {}) {
        val u = size.height / 10.4f
        val stroke = Stroke(1.5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
        val ring = Path().apply {
            moveTo(7.3f * u, 0f)
            cubicTo(12.1f * u, 0f, 14.6f * u, 1.6f * u, 14.6f * u, 5.2f * u)
            cubicTo(14.6f * u, 8.8f * u, 12.1f * u, 10.4f * u, 7.3f * u, 10.4f * u)
            cubicTo(2.5f * u, 10.4f * u, 0f, 8.8f * u, 0f, 5.2f * u)
            cubicTo(0f, 1.6f * u, 2.5f * u, 0f, 7.3f * u, 0f)
            close()
        }
        drawPath(ring, o, style = stroke)
        drawLine(bar, Offset(18.9f * u, 0f), Offset(18.9f * u, size.height), stroke.width, StrokeCap.Round)
    }
}

/** A status pill: a dot and words that settle softly when they change. */
@Composable
public fun Capsule(text: String, color: Color, modifier: Modifier = Modifier) {
    val p = LocalPalette.current
    val pill = RoundedCornerShape(50)
    Row(
        modifier.height(32.dp).clip(pill).background(p.tile).padding(start = 12.dp, end = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        SignalDot(color)
        Spacer(Modifier.width(8.dp))
        Odometer(text, Type.caption, p.ink)
    }
}

private data class Status(val text: String, val color: Color, val live: Boolean = false)

private fun status(state: RenState, p: Palette): Status = when (state.activity) {
    Activity.Idle -> Status("Ready", p.ok)
    Activity.Listening -> Status("Listening", p.danger, live = true)
    Activity.Thinking -> Status("Thinking", p.mark, live = true)
    Activity.Searching -> Status("Searching", p.mark, live = true)
    Activity.Working -> Status("Working", p.mark, live = true)
    Activity.Texting -> Status("Texting", p.mark, live = true)
    Activity.Emailing -> Status("Emailing", p.mark, live = true)
    Activity.Waiting -> Status("Needs your OK", p.amb, live = true)
    Activity.Done -> Status("Done", p.ok)
    Activity.Failed -> Status("Didn't finish", p.danger)
}
