package com.hiron.ren.ui

import android.Manifest
import android.app.role.RoleManager
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.hiron.ren.core.RenRuntime
import java.io.IOException
import java.util.concurrent.atomic.AtomicBoolean
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.isActive
import kotlinx.coroutines.withContext

/**
 * How many times "Teach Ren your voice" asks for "Hey Ren": speaker verification averages a few takes of the phrase
 * (Google's GE2E paper, arXiv 1710.10467, enrolls each speaker with 4.5 to 7.3 utterances on average).
 */
private const val TAKES = 5

/** What the user reads aloud after the takes, so Ren hears their voice beyond the two words. */
private const val PASSAGE = "Ren, find a quiet place for dinner tonight, then remind me to call home on the way back."

/** "Hey Ren" in Settings › Agents and in the phone's setup: the switch, and Teach Ren your voice again once it knows it. */
@Composable
internal fun HeyRenRows(runtime: RenRuntime, refresh: Int) {
    val context = LocalContext.current
    val heyRen = runtime.heyRen
    var on by remember(refresh) { mutableStateOf(runtime.settings.heyRen && heyRen.taught) }
    var teaching by remember { mutableStateOf(false) }
    val assistant = remember(refresh) { context.getSystemService(RoleManager::class.java)?.isRoleHeld(RoleManager.ROLE_ASSISTANT) == true }
    val detail = if (assistant) "Say “Hey Ren” to talk to Ren, even with the screen off." else "Make Ren your default assistant first."
    Toggle("Hey Ren", on, detail) { value ->
        if (value && !(heyRen.ready && heyRen.taught)) {
            teaching = true
        } else {
            runtime.heyRen(value)
            on = value
        }
    }
    if (on) {
        Row(
            Modifier.fillMaxWidth().heightIn(min = 60.dp).padding(horizontal = 18.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Teach Ren your voice again", style = Type.body, color = LocalPalette.current.ink, modifier = Modifier.weight(1f))
            Keycap("Retrain", { teaching = true })
        }
    }
    if (teaching) {
        TeachVoiceSheet(runtime) { taught ->
            teaching = false
            if (taught) runtime.heyRen(true)
            on = runtime.settings.heyRen && heyRen.taught
        }
    }
}

private sealed interface Teach {
    data object Mic : Teach
    data class Getting(val progress: Float) : Teach
    data class Failed(val why: String) : Teach
    data class Phrase(val said: Int) : Teach
    data class Passage(val heard: Int) : Teach
    data object Done : Teach
}

/**
 * Teach Ren your voice: the models download once, then the user says "Hey Ren" [TAKES] times and reads [PASSAGE];
 * every stretch of speech becomes a speaker embedding, and together they are the voice Ren answers to. Listening for
 * "Hey Ren" pauses while this is open. [onClose] says whether Ren learned the voice.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun TeachVoiceSheet(runtime: RenRuntime, onClose: (Boolean) -> Unit) {
    val p = LocalPalette.current
    val context = LocalContext.current
    val heyRen = runtime.heyRen
    var allowed by remember { mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { allowed = it }
    var step by remember { mutableStateOf<Teach>(Teach.Mic) }
    var attempt by remember { mutableIntStateOf(0) }
    val finished = remember { AtomicBoolean(false) }

    LaunchedEffect(Unit) { if (!allowed) ask.launch(Manifest.permission.RECORD_AUDIO) }
    LaunchedEffect(allowed, attempt) {
        if (!allowed) return@LaunchedEffect
        runtime.pauseHeyRen(true)
        try {
            withContext(Dispatchers.IO) {
                if (!heyRen.ready) {
                    step = Teach.Getting(0f)
                    heyRen.download(runtime.http) { step = Teach.Getting(it) }
                }
                val voice = mutableListOf<FloatArray>()
                heyRen.ear().use { ear ->
                    step = Teach.Phrase(0)
                    val hear = { speech: FloatArray, phrase: Boolean ->
                        when (val now = step) {
                            is Teach.Phrase -> if (phrase) {
                                voice += ear.embedding(speech)
                                step = if (now.said + 1 == TAKES) Teach.Passage(0) else Teach.Phrase(now.said + 1)
                            }
                            is Teach.Passage -> {
                                voice += ear.embedding(speech)
                                step = Teach.Passage(now.heard + 1)
                            }
                            else -> Unit
                        }
                    }
                    ear.listen(active = { isActive && !finished.get() }, onSpeech = { hear(it, false) }) { hear(it, true) }
                }
                if (finished.get()) {
                    heyRen.keep(voice)
                    step = Teach.Done
                }
            }
        } catch (e: IOException) {
            step = Teach.Failed("Couldn't get Ren ready to hear you. Check the connection and try again.")
        } finally {
            runtime.pauseHeyRen(false)
        }
    }

    ModalBottomSheet(
        onDismissRequest = { onClose(step == Teach.Done) },
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = p.raised,
        contentColor = p.ink,
    ) {
        Column(
            Modifier.fillMaxWidth().navigationBarsPadding().padding(start = 20.dp, end = 20.dp, top = 4.dp, bottom = 20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Eyebrow("Teach Ren your voice")
            when (val now = step) {
                Teach.Mic -> {
                    Headline("Ren needs your mic")
                    Text("To learn your voice, and then to hear “Hey Ren”. What it hears stays on this phone.", style = Type.body, color = p.ink2)
                    PrimaryKey("Allow mic", { ask.launch(Manifest.permission.RECORD_AUDIO) }, trailingArrow = false)
                }
                is Teach.Getting -> {
                    Headline("Getting Ren ready to hear you")
                    LinearProgressIndicator(
                        progress = { now.progress },
                        modifier = Modifier.fillMaxWidth().height(4.dp).clip(RoundedCornerShape(2.dp)),
                        color = p.accent,
                        trackColor = p.tile,
                        drawStopIndicator = {},
                    )
                    Text("A one-time download of Ren's listening models. Your voice never leaves this phone.", style = Type.caption, color = p.ink2)
                }
                is Teach.Failed -> {
                    Headline("That didn't work")
                    Text(now.why, style = Type.body, color = p.ink2)
                    PrimaryKey("Try again", { attempt++ }, trailingArrow = false)
                }
                is Teach.Phrase -> {
                    Headline("Say “Hey Ren”")
                    Takes(now.said)
                    Text(
                        if (now.said == 0) "The way you'd say it across the room. Ren listens for it $TAKES times." else "Again. ${TAKES - now.said} to go.",
                        style = Type.body,
                        color = p.ink2,
                    )
                }
                is Teach.Passage -> {
                    Headline("Now read this out loud")
                    RenCard { Text("“$PASSAGE”", style = Type.heading, color = p.ink) }
                    PrimaryKey("Done", { finished.set(true) }, enabled = now.heard > 0, trailingArrow = false)
                }
                Teach.Done -> {
                    Headline("Ren knows your voice")
                    Text("Say “Hey Ren” any time, even with the screen off.", style = Type.body, color = p.ink2)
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

/** One dot per take, filling with volt as Ren hears each "Hey Ren". */
@Composable
private fun Takes(said: Int) {
    val p = LocalPalette.current
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(vertical = 6.dp)) {
        repeat(TAKES) { i ->
            val fill by animateColorAsState(if (i < said) p.accent else p.tile, label = "take")
            Box(Modifier.size(14.dp).clip(CircleShape).background(fill))
        }
    }
    Spacer(Modifier.height(2.dp))
}
