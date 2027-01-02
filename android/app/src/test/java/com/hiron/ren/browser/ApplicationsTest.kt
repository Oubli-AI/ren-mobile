package com.hiron.ren.browser

import android.app.Application
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.runBlocking
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** The Oubli account's Applications: the apps ren lists, and the APK address a page's Install links to. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class ApplicationsTest {
    @Test
    fun theListKeepsWebAndAndroidAppsThatHaveAnIdAndAName() {
        val list = Applications.parse(
            """{"applications":[
                {"id":"app-1","name":"Tide Times","kind":"web","location":"https://tide.example.app/","icon":"https://tide.example.app/icon.png"},
                {"id":"app-2","name":"Streaks","kind":"android","location":"/config/workspace/streaks/app-debug.apk"},
                {"id":"app-3","name":"Elsewhere","kind":"ios","location":"x"},
                {"id":"","name":"Nameless","kind":"web","location":"https://example.com/"}
            ]}""",
        )
        assertEquals(listOf("app-1" to false, "app-2" to true), list.map { it.id to it.android })
    }

    @Test
    fun aPinnedSpreadsheetIsListedAtItsPageOnThePhone() {
        val list = Applications.parse("""{"applications":[{"id":"app-4","name":"Budget","kind":"web","location":"ron://documents/3b1e"}]}""")
        assertEquals(listOf("ren://documents#3b1e"), list.map { it.location })
        assertEquals("https://appassets.androidplatform.net/assets/ren/web/destinations/index.html?tab=documents#3b1e", Browser.internal(list.first().location))
    }

    @Test
    fun onlyAnAppsApkOnRenNamesAnAppToInstall() {
        val apps = "${Applications.API}/context/applications"
        assertEquals("app-1a2b3c4d5e", Applications.apkId(Uri.parse("$apps/app-1a2b3c4d5e/apk?user_id=u1")))
        assertNull(Applications.apkId(Uri.parse("$apps/app-1a2b3c4d5e?user_id=u1")))
        assertNull(Applications.apkId(Uri.parse("$apps?user_id=u1")))
        assertNull(Applications.apkId(Uri.parse("https://example.com/context/applications/app-1a2b3c4d5e/apk")))
    }

    @Test
    fun installCommitsPackageInstallerSessionWithUserActionNotRequired() = runBlocking {
        val app = ApplicationProvider.getApplicationContext<Application>()
        val http = OkHttpClient.Builder().addInterceptor(
            Interceptor { chain ->
                Response.Builder()
                    .request(chain.request())
                    .protocol(Protocol.HTTP_1_1)
                    .code(200)
                    .message("OK")
                    .body("apk-bytes".toResponseBody("application/vnd.android.package-archive".toMediaType()))
                    .build()
            },
        ).build()
        val apps = Applications(app, http) { "tok" }.apply { userId = "u1" }
        val error = apps.install(RenApplication("app-2", "Streaks", true, "", ""))
        assertNull(error)
        val sessions = app.packageManager.packageInstaller.allSessions
        assertEquals(1, sessions.size)
        assertEquals("Streaks", sessions.first().appLabel)
        assertTrue(sessions.first().sessionId > 0)
    }

    @Test
    fun failedDownloadDoesNotCreateInstallerSession() = runBlocking {
        val app = ApplicationProvider.getApplicationContext<Application>()
        val http = OkHttpClient.Builder().addInterceptor(
            Interceptor { chain ->
                Response.Builder()
                    .request(chain.request())
                    .protocol(Protocol.HTTP_1_1)
                    .code(500)
                    .message("Error")
                    .body("".toResponseBody("text/plain".toMediaType()))
                    .build()
            },
        ).build()
        val apps = Applications(app, http) { "tok" }.apply { userId = "u1" }
        val error = apps.install(RenApplication("app-2", "Streaks", true, "", ""))
        assertEquals("Oubli answered 500 for Streaks", error)
        assertTrue(app.packageManager.packageInstaller.allSessions.isEmpty())
    }

    @Test
    fun receiverLaunchesConfirmationOnPendingUserAction() {
        val app = ApplicationProvider.getApplicationContext<Application>()
        val confirm = Intent("com.android.packageinstaller.action.CONFIRM_INSTALL")
        val callback = Intent(app, ApkInstallReceiver::class.java)
            .putExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_PENDING_USER_ACTION)
            .putExtra(Applications.EXTRA_APP_NAME, "Streaks")
            .putExtra(Intent.EXTRA_INTENT, confirm)
        ApkInstallReceiver().onReceive(app, callback)
        val started = shadowOf(app).nextStartedActivity
        assertEquals(confirm.action, started.action)
        assertTrue((started.flags and Intent.FLAG_ACTIVITY_NEW_TASK) != 0)
    }
}
