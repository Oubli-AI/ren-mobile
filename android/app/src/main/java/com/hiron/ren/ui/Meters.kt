package com.hiron.ren.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

public enum class TalkState { Idle, Listening }

/**
 * The voice key of the dock and the overlay: an ink disc with a mic. [TalkState.Listening] turns it danger red with a
 * stop mark inside a thin ring, so a live microphone is never in doubt.
 */
@Composable
public fun TalkKey(state: TalkState, onClick: () -> Unit, description: String, modifier: Modifier = Modifier) {
    val p = LocalPalette.current
    val haptics = LocalHapticFeedback.current
    val source = remember { MutableInteractionSource() }
    val pressed by source.collectIsPressedAsState()
    val listening = state == TalkState.Listening
    val fill = if (listening) p.danger else if (pressed) p.accentHi else p.accent
    Box(
        modifier.size(64.dp)
            .clickable(interactionSource = source, indication = null, role = Role.Button) {
                haptics.performHapticFeedback(HapticFeedbackType.VirtualKey)
                onClick()
            }
            .semantics { contentDescription = description },
        contentAlignment = Alignment.Center,
    ) {
        Box(
            Modifier.size(52.dp).ring(p.danger.copy(alpha = 0.4f), CircleShape, listening, gap = 3.dp, width = 2.dp).clip(CircleShape).background(fill),
            contentAlignment = Alignment.Center,
        ) {
            if (listening) {
                Box(Modifier.size(16.dp).clip(RoundedCornerShape(4.dp)).background(Color.White))
            } else {
                Icon(Icons.Outlined.Mic, contentDescription = null, tint = p.accentInk, modifier = Modifier.size(24.dp))
            }
        }
    }
}
