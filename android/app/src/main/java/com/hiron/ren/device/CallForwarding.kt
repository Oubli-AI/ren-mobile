package com.hiron.ren.device

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.telecom.TelecomManager

/**
 * Call forwarding to Oubli's answering line. Android gives ordinary apps no way to set or read the carrier's forwarding,
 * so the user sets it on the phone's own call settings page (or in the carrier's app), with Oubli's number.
 */
public object CallForwarding {
    /** Opens the phone's call settings page ([TelecomManager.ACTION_SHOW_CALL_SETTINGS]); null on success, otherwise why not. */
    public fun openPhoneSettings(context: Context): String? = try {
        context.startActivity(Intent(TelecomManager.ACTION_SHOW_CALL_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        null
    } catch (e: ActivityNotFoundException) {
        "This phone has no call settings page to open."
    }
}
