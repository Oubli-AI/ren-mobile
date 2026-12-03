package com.hiron.ren.ui

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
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
private const val BRAND = "Ren"

/**
 * The bar across the top of the agent panel and the pages over the browser: one quiet row with the close key at the
 * start ([icon] and [label] when it goes back instead), [center] in the middle (Ren's state on the panel) and [end] at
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

/** What Ren is doing, as one mono word: secondary ink while it rests, its state's colour while it works. */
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
 * The logo: the ren. logotype as outlines, ink with a volt full stop. It is sized like text: [size] is the font size
 * whose x-height the letters match, as in ren desktop's `RenWordmark`. Read as "Ren".
 */
@Composable
internal fun RenWordmark(modifier: Modifier = Modifier, size: Float = 28f) {
    val p = LocalPalette.current
    val box = Modifier.size(width = (size * LOGOTYPE_WIDTH_EM).dp, height = (size * LOGOTYPE_HEIGHT_EM).dp)
    Box(modifier.clearAndSetSemantics { text = AnnotatedString(BRAND); heading() }) {
        Icon(painterResource(R.drawable.ren_logotype), contentDescription = null, tint = p.ink, modifier = box)
        Icon(painterResource(R.drawable.ren_logotype_dot), contentDescription = null, tint = p.accent, modifier = box)
    }
}

/** The logotype's advance box in ems (docs/design/ren-logotype.json: 1506.7 by 554 font units). */
private const val LOGOTYPE_WIDTH_EM = 1.5067f
private const val LOGOTYPE_HEIGHT_EM = 0.554f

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
    Activity.Thinking -> Status("Thinking", p.accent, live = true)
    Activity.Searching -> Status("Searching", p.accent, live = true)
    Activity.Working -> Status("Working", p.accent, live = true)
    Activity.Texting -> Status("Texting", p.accent, live = true)
    Activity.Emailing -> Status("Emailing", p.accent, live = true)
    Activity.Waiting -> Status("Needs your OK", p.amb, live = true)
    Activity.Done -> Status("Done", p.ok)
    Activity.Failed -> Status("Didn't finish", p.danger)
}
