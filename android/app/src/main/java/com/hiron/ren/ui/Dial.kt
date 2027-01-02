package com.hiron.ren.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.max
import kotlin.math.roundToInt

private val NEEDLE = 3.dp

/**
 * A dial over its [stops], by id and name: Material's own slider, drawn as a ruler whose marks fill up to the needle, as on
 * Oubli desktop. [onChange] hears the stop it is let go at. [needle] is the view's one orange mark, or ink.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun Dial(label: String, stops: List<Pair<String, String>>, value: String, modifier: Modifier = Modifier, needle: Color = LocalPalette.current.ink, onChange: (String) -> Unit) {
    val p = LocalPalette.current
    val haptics = LocalHapticFeedback.current
    var at by remember(stops, value) { mutableIntStateOf(stops.indexOfFirst { it.first == value }) }
    val last = stops.lastIndex
    val name = stops.getOrNull(at)?.second ?: "Model's own"
    Column(modifier) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text(label, style = Type.caption, color = p.ink2)
            Odometer(name, Type.heading.copy(fontSize = 20.sp), p.ink)
        }
        if (last > 0) {
            val turned by animateFloatAsState(max(at, 0) / last.toFloat(), tween(Motion.SLOW, easing = Motion.Standard), label = "needle")
            Slider(
                value = max(at, 0).toFloat(),
                onValueChange = {
                    if (it.roundToInt() != at) haptics.performHapticFeedback(HapticFeedbackType.SegmentTick)
                    at = it.roundToInt()
                },
                modifier = Modifier.semantics {
                    contentDescription = label
                    stateDescription = name
                },
                onValueChangeFinished = {
                    val stop = stops[max(at, 0)].first
                    if (stop != value) onChange(stop)
                },
                valueRange = 0f..last.toFloat(),
                steps = last - 1,
                thumb = { Spacer(Modifier.size(NEEDLE, 32.dp)) },
                track = {
                    Canvas(Modifier.fillMaxWidth().height(32.dp)) {
                        ruler(last * max(2, (40f / last).roundToInt()), 12.dp.toPx(), turned, p.ink)
                        ruler(last, 20.dp.toPx(), turned, p.ink)
                        if (at >= 0) {
                            val wide = NEEDLE.toPx()
                            drawRoundRect(needle, Offset(size.width * turned - wide / 2, 0f), Size(wide, size.height), CornerRadius(wide / 2))
                        }
                    }
                },
            )
            Names(stops.map { it.second }, at)
        }
    }
}

/** [count] evenly spaced hairlines from edge to edge, standing on the ruler's foot; the ones the needle passed stand out. */
private fun DrawScope.ruler(count: Int, tall: Float, turned: Float, color: Color) {
    for (mark in 0..count) {
        val x = size.width * mark / count
        drawLine(color.copy(alpha = if (x <= size.width * turned) 1f else 0.25f), Offset(x, size.height - tall), Offset(x, size.height), 1.dp.toPx())
    }
}

/** Each stop's name under its mark, or only the first and the last where they don't all fit. The slider says them itself. */
@Composable
private fun Names(names: List<String>, at: Int) {
    val p = LocalPalette.current
    Layout(
        content = {
            names.forEachIndexed { index, name -> Text(name, style = Type.caption.copy(fontSize = 11.sp, lineHeight = 14.sp), color = if (index == at) p.ink else p.muted, maxLines = 1) }
        },
        modifier = Modifier.fillMaxWidth().clearAndSetSemantics {},
    ) { measurables, constraints ->
        val shown = measurables.map { it.measure(Constraints()) }
        // Centred under its mark, and the outer two inside the ruler's ends.
        val starts = shown.mapIndexed { index, text -> (constraints.maxWidth * index / shown.lastIndex - text.width / 2).coerceIn(0, max(0, constraints.maxWidth - text.width)) }
        val roomy = (1..shown.lastIndex).all { starts[it - 1] + shown[it - 1].width + 6.dp.roundToPx() <= starts[it] }
        layout(constraints.maxWidth, shown.maxOf { it.height }) {
            shown.forEachIndexed { index, text -> if (roomy || index == 0 || index == shown.lastIndex) text.place(starts[index], 0) }
        }
    }
}
