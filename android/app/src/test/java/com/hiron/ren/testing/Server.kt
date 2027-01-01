package com.hiron.ren.testing

import android.content.Context
import androidx.core.content.edit

/** Takes the app's pass to Oubli's server away, so a test that shows the agent panel never has the live server build an agent. */
fun Context.withoutPass(): Unit = getSharedPreferences("ren", Context.MODE_PRIVATE).edit(commit = true) { putString("gemini_token", "") }
