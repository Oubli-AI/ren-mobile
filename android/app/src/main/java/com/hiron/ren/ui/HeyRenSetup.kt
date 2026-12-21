package com.hiron.ren.ui

import android.Manifest
import android.app.role.RoleManager
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.hiron.ren.core.RenRuntime
import java.io.IOException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** "Hey Oubli" in Settings › Agents and in the phone's setup: the switch, which gets its listening model the first time. */
@Composable
internal fun HeyRenRows(runtime: RenRuntime, refresh: Int) {
    val context = LocalContext.current
    val heyRen = runtime.heyRen
    var on by remember(refresh) { mutableStateOf(runtime.settings.heyRen && heyRen.ready) }
    var getting by remember { mutableStateOf(false) }
    val assistant = remember(refresh) { context.getSystemService(RoleManager::class.java)?.isRoleHeld(RoleManager.ROLE_ASSISTANT) == true }
    val detail = if (assistant) "Say “Hey Oubli” to talk to Oubli. A locked phone asks for your fingerprint first." else "Make Oubli your default assistant first."
    Toggle("Hey Oubli", on, detail) { value ->
        if (value && !heyRen.ready) {
            getting = true
        } else {
            runtime.heyRen(value)
            on = value
        }
    }
    if (getting) {
        GetHeyRenSheet(runtime) { ready ->
            getting = false
            if (ready) runtime.heyRen(true)
            on = runtime.settings.heyRen && heyRen.ready
        }
    }
}

private sealed interface Getting {
    data object Mic : Getting
    data class Progress(val progress: Float) : Getting
    data class Failed(val why: String) : Getting
    data object Done : Getting
}

/** Allows the microphone and downloads the listening model once. [onClose] says whether "Hey Oubli" can listen. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun GetHeyRenSheet(runtime: RenRuntime, onClose: (Boolean) -> Unit) {
    val p = LocalPalette.current
    val context = LocalContext.current
    val heyRen = runtime.heyRen
    var allowed by remember { mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { allowed = it }
    var step by remember { mutableStateOf<Getting>(Getting.Mic) }
    var attempt by remember { mutableIntStateOf(0) }

    LaunchedEffect(Unit) { if (!allowed) ask.launch(Manifest.permission.RECORD_AUDIO) }
    LaunchedEffect(allowed, attempt) {
        if (!allowed) return@LaunchedEffect
        step = Getting.Progress(0f)
        step = try {
            withContext(Dispatchers.IO) { heyRen.download(runtime.http) { step = Getting.Progress(it) } }
            Getting.Done
        } catch (e: IOException) {
            Getting.Failed("Couldn't get Oubli ready to hear you. Check the connection and try again.")
        }
    }

    ModalBottomSheet(
        onDismissRequest = { onClose(step == Getting.Done) },
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = p.raised,
        contentColor = p.ink,
    ) {
        Column(
            Modifier.fillMaxWidth().navigationBarsPadding().padding(start = 20.dp, end = 20.dp, top = 4.dp, bottom = 20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Eyebrow("Hey Oubli")
            when (val now = step) {
                Getting.Mic -> {
                    Headline("Oubli needs your mic")
                    Text("To hear “Hey Oubli”. What it hears stays on this phone.", style = Type.body, color = p.ink2)
                    PrimaryKey("Allow mic", { ask.launch(Manifest.permission.RECORD_AUDIO) }, trailingArrow = false)
                }
                is Getting.Progress -> {
                    Headline("Getting Oubli ready to hear you")
                    LinearProgressIndicator(
                        progress = { now.progress },
                        modifier = Modifier.fillMaxWidth().height(4.dp).clip(RoundedCornerShape(2.dp)),
                        color = p.accent,
                        trackColor = p.tile,
                        drawStopIndicator = {},
                    )
                    Text("A one-time download of Oubli's listening model. What it hears never leaves this phone.", style = Type.caption, color = p.ink2)
                }
                is Getting.Failed -> {
                    Headline("That didn't work")
                    Text(now.why, style = Type.body, color = p.ink2)
                    PrimaryKey("Try again", { attempt++ }, trailingArrow = false)
                }
                Getting.Done -> {
                    Headline("Oubli is listening")
                    Text("Say “Hey Oubli” any time, even with the screen off.", style = Type.body, color = p.ink2)
                    PrimaryKey("Done", { onClose(true) }, trailingArrow = false)
                }
            }
        }
    }
}

@Composable
private fun Headline(text: String) {
    Text(text, style = Type.heading.copy(fontSize = Type.display.fontSize * 0.7f, lineHeight = Type.display.lineHeight * 0.75f), color = LocalPalette.current.ink)
}
