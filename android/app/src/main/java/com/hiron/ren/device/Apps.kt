package com.hiron.ren.device

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.BatteryManager
import com.hiron.ren.service.Notifications
import org.json.JSONArray
import org.json.JSONObject
import java.time.ZoneId

/** The name the phone shows for the app [pkg], or [pkg] itself once the app is gone. */
internal fun Context.appLabel(pkg: String): String = try {
    packageManager.getApplicationLabel(packageManager.getApplicationInfo(pkg, 0)).toString()
} catch (_: PackageManager.NameNotFoundException) {
    pkg
}

/** Launching apps, handing drafts to the mail app, and the phone's own status. */
public class Apps(private val context: Context, private val isVisible: () -> Boolean) {

    private data class App(val label: String, val pkg: String)

    public fun list(query: String?): JSONObject {
        val apps = launcherApps().filter { query == null || it.label.contains(query, ignoreCase = true) || it.pkg.contains(query, ignoreCase = true) }
        return JSONObject().put("apps", JSONArray(apps.map { JSONObject().put("name", it.label).put("package", it.pkg) }))
    }

    public fun open(app: String): JSONObject {
        val all = launcherApps()
        val name = app.trim()
        val match = all.firstOrNull { it.pkg == name }
            ?: all.firstOrNull { it.label.equals(name, ignoreCase = true) }
            ?: all.firstOrNull { it.label.startsWith(name, ignoreCase = true) }
            ?: all.firstOrNull { it.label.contains(name, ignoreCase = true) }
            ?: error("No installed app matches \"$app\". Use apps_list to see what's installed.")
        val intent = context.packageManager.getLaunchIntentForPackage(match.pkg)?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            ?: error("${match.label} can't be launched.")
        val how = launch(intent, "Open ${match.label}", "Oubli is ready to open ${match.label}.")
        return JSONObject().put("app", match.label).put("package", match.pkg).put("opened", how)
    }

    /** Writes a draft in the mail app, as https://developer.android.com/guide/components/intents-common#Email has it. */
    public fun emailDraft(to: String?, subject: String?, body: String?): JSONObject {
        val intent = Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:"))
            .putExtra(Intent.EXTRA_EMAIL, to?.split(',')?.map(String::trim)?.toTypedArray())
            .putExtra(Intent.EXTRA_SUBJECT, subject)
            .putExtra(Intent.EXTRA_TEXT, body)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        check(intent.resolveActivity(context.packageManager) != null) { "No email app is installed." }
        val how = launch(intent, "Email draft: ${subject ?: "(no subject)"}", "To ${to ?: "(no recipient)"}. Tap to review and send.")
        return JSONObject().put("draft", true).put("delivered", how)
            .put("note", "The draft is in the user's mail app; it is sent only when they press Send there.")
    }

    public fun status(): JSONObject {
        val battery = context.getSystemService(BatteryManager::class.java)
        val cm = context.getSystemService(ConnectivityManager::class.java)
        val caps = cm?.getNetworkCapabilities(cm.activeNetwork)
        val network = when {
            caps == null -> "offline"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "cellular"
            else -> "other"
        }
        return JSONObject()
            .put("time", Times.format(System.currentTimeMillis()))
            .put("timezone", ZoneId.systemDefault().id)
            .put("battery_percent", battery?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY) ?: JSONObject.NULL)
            .put("charging", battery?.isCharging ?: JSONObject.NULL)
            .put("network", network)
            .put("notification_access", RenNotificationListener.connected)
            .put("app_operator", ScreenOperator.connected)
    }

    /**
     * Starts [intent] with Oubli's screen in front, or with its accessibility service on, which Android binds with the
     * right to start activities: two of the cases where Android lets an app
     * (https://developer.android.com/guide/components/activities/background-starts). Otherwise posts a notification that
     * starts it when the user taps it. Returns "opened" or "notification".
     */
    private fun launch(intent: Intent, title: String, text: String): String {
        if (isVisible() || ScreenOperator.connected) {
            context.startActivity(intent)
            return "opened"
        }
        Notifications.action(context, title, text, intent)
        return "notification"
    }

    private fun launcherApps(): List<App> {
        val pm = context.packageManager
        val main = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        return pm.queryIntentActivities(main, 0)
            .map { App(it.loadLabel(pm).toString(), it.activityInfo.packageName) }
            .filter { it.pkg != context.packageName }
            .distinctBy { it.pkg }
            .sortedBy { it.label.lowercase() }
    }
}
