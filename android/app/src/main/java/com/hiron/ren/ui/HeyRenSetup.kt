package com.hiron.ren.ui

import android.Manifest
import android.app.role.RoleManager
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import com.hiron.ren.core.RenRuntime

/** "Hey Oubli" in Settings › Agents and in the phone's setup: the switch, which asks for the microphone the first time. */
@Composable
internal fun HeyRenRows(runtime: RenRuntime, refresh: Int) {
    val context = LocalContext.current
    var on by remember(refresh) { mutableStateOf(runtime.settings.heyRen) }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { allowed ->
        runtime.heyRen(allowed)
        on = allowed
    }
    val assistant = remember(refresh) { context.getSystemService(RoleManager::class.java)?.isRoleHeld(RoleManager.ROLE_ASSISTANT) == true }
    val detail = if (assistant) "Say “Hey Oubli” to talk to Oubli. A locked phone asks for your fingerprint first." else "Make Oubli your default assistant first."
    Toggle("Hey Oubli", on, detail) { value ->
        if (value && ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            ask.launch(Manifest.permission.RECORD_AUDIO)
        } else {
            runtime.heyRen(value)
            on = value
        }
    }
}
