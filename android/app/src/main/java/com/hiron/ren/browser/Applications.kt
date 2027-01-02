package com.hiron.ren.browser

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.widget.Toast
import androidx.core.content.IntentCompat
import com.hiron.ren.BuildConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.io.IOException

/** An app OpenCode built for the Oubli account: a web app at its https [location], or an Android app whose APK ren serves; or a spreadsheet the account pinned, at its page's address. */
public data class RenApplication(val id: String, val name: String, val android: Boolean, val location: String, val icon: String)

/**
 * The Oubli account's Applications (Oubli's `GET /context/applications`, which the Context Agent's `register_application`
 * fills): Home lists them; a web app opens in a tab, an Android app's APK downloads and Android's installer opens on it.
 */
public class Applications(private val context: Context, private val http: OkHttpClient, private val token: () -> String) {
    private val _list = MutableStateFlow<List<RenApplication>>(emptyList())
    public val list: StateFlow<List<RenApplication>> = _list.asStateFlow()

    /** The signed-in Oubli account's id, as the pages report it; blank when signed out. */
    public var userId: String = ""
        set(value) {
            if (value != field) _list.value = emptyList()
            field = value
        }

    private fun request(path: String) = Request.Builder()
        .url("$API/context/applications$path?user_id=${Uri.encode(userId)}")
        .header("X-Ren-Token", token())
        .build()

    public suspend fun refresh() {
        if (userId.isBlank()) return
        val user = userId
        val listed = withContext(Dispatchers.IO) {
            runCatching {
                http.newCall(request("")).execute().use { response ->
                    if (!response.isSuccessful) return@runCatching null
                    parse(response.body?.string().orEmpty())
                }
            }.getOrNull()
        }
        if (listed != null && user == userId) _list.value = listed
    }

    /** Downloads [app]'s APK into a [PackageInstaller.Session] and commits it; the error's message when it can't. */
    public suspend fun install(app: RenApplication): String? = withContext(Dispatchers.IO) {
        val installer = context.packageManager.packageInstaller
        var sessionId: Int? = null
        try {
            http.newCall(request("/${app.id}/apk")).execute().use { response ->
                val body = response.body
                if (!response.isSuccessful || body == null) throw IOException("Oubli answered ${response.code} for ${app.name}")
                val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
                    setAppLabel(app.name)
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
                    }
                }
                val id = installer.createSession(params)
                sessionId = id
                val total = body.contentLength().takeIf { it > 0L } ?: -1L
                installer.openSession(id).use { session ->
                    session.openWrite("base.apk", 0L, total).use { out ->
                        val _ = body.byteStream().copyTo(out)
                        session.fsync(out)
                    }
                    val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                        (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0)
                    val receiver = Intent(context, ApkInstallReceiver::class.java)
                        .setPackage(context.packageName)
                        .putExtra(EXTRA_APP_NAME, app.name)
                    val pending = PendingIntent.getBroadcast(context, id, receiver, flags)
                    session.commit(pending.intentSender)
                }
            }
            null
        } catch (error: CancellationException) {
            sessionId?.let { val _ = runCatching { installer.abandonSession(it) } }
            throw error
        } catch (error: Exception) {
            sessionId?.let { val _ = runCatching { installer.abandonSession(it) } }
            error.message ?: "${app.name} didn't install"
        }
    }

    public companion object {
        /** Oubli desktop's backend on the workspace VM, which the app's pages call too (`VITE_API_BASE_URL`). */
        public val API: String = "https://${BuildConfig.WORKSPACE_HOST}"
        internal const val EXTRA_APP_NAME = "com.hiron.ren.extra.APP_NAME"

        /** The app's id when [url] is its APK on ren (`/context/applications/<id>/apk`), which Install on a Squad run links to. */
        public fun apkId(url: Uri): String? = url.pathSegments.takeIf {
            "${url.scheme}://${url.authority}" == API && it.size == 4 && it[0] == "context" && it[1] == "applications" && it[3] == "apk"
        }?.get(2)

        public fun parse(json: String): List<RenApplication> {
            val items = JSONObject(json).optJSONArray("applications") ?: return emptyList()
            return (0 until items.length()).mapNotNull { index ->
                val item = items.optJSONObject(index) ?: return@mapNotNull null
                val kind = item.optString("kind")
                if (kind != "web" && kind != "android") return@mapNotNull null
                RenApplication(item.optString("id"), item.optString("name"), kind == "android", Addresses.page(item.optString("location")), item.optString("icon"))
                    .takeIf { it.id.isNotBlank() && it.name.isNotBlank() }
            }
        }
    }
}

/** Receives [PackageInstaller] session commit callbacks: launches Android's confirmation on first install, silent on updates. */
public class ApkInstallReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        val appName = intent.getStringExtra(Applications.EXTRA_APP_NAME) ?: "app"
        when (status) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                val confirm = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_INTENT, Intent::class.java) ?: return
                context.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
            PackageInstaller.STATUS_SUCCESS -> {
                Toast.makeText(context, "Installed $appName", Toast.LENGTH_SHORT).show()
            }
            else -> {
                val detail = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE).orEmpty()
                Toast.makeText(context, "Couldn't install $appName${if (detail.isNotBlank()) ": $detail" else ""}", Toast.LENGTH_LONG).show()
            }
        }
    }
}
