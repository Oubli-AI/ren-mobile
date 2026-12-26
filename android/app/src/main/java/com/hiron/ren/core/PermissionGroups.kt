package com.hiron.ren.core

import android.Manifest
import android.os.Build
import com.hiron.ren.device.PhoneActivity

/** One group in Settings › What Oubli can use: its name and the Android permissions behind it. */
public data class PermissionGroup(val name: String, val why: String, val permissions: List<String>)

public object PermissionGroups {
    /** The runtime permissions Oubli asks for, in the order Settings lists them. */
    public val ALL: List<PermissionGroup> = buildList {
        add(PermissionGroup("Texts", "Send and read SMS", listOf(Manifest.permission.SEND_SMS, Manifest.permission.READ_SMS)))
        add(PermissionGroup("Contacts", "Find and save people", listOf(Manifest.permission.READ_CONTACTS, Manifest.permission.WRITE_CONTACTS)))
        add(PermissionGroup("Calendar", "Read and add events", listOf(Manifest.permission.READ_CALENDAR, Manifest.permission.WRITE_CALENDAR)))
        add(PermissionGroup("Phone", "Place calls and read recent calls", listOf(Manifest.permission.CALL_PHONE, Manifest.permission.READ_CALL_LOG)))
        add(PermissionGroup("Microphone", "Talk to Oubli out loud", listOf(Manifest.permission.RECORD_AUDIO)))
        add(PermissionGroup("Location", "Where you are", listOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)))
        add(PermissionGroup("Photos and videos", "The photos and videos you take, for your Oubli context", listOf(PhoneActivity.PHOTOS, PhoneActivity.VIDEOS).distinct()))
        add(PermissionGroup("Physical activity", "Your steps, for your Oubli context", listOf(Manifest.permission.ACTIVITY_RECOGNITION)))
        if (Build.VERSION.SDK_INT >= 33) {
            add(PermissionGroup("Notifications", "Show approvals and reminders", listOf(Manifest.permission.POST_NOTIFICATIONS)))
        }
    }
}
