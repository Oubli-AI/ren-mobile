package com.hiron.ren.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.clickable
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.shape.RoundedCornerShape
import android.app.role.RoleManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings as AndroidSettings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Chat
import androidx.compose.material.icons.outlined.BatteryChargingFull
import androidx.compose.material.icons.outlined.Call
import androidx.compose.material.icons.outlined.Place
import androidx.compose.material.icons.outlined.Image
import androidx.compose.material.icons.automirrored.outlined.DirectionsWalk
import android.Manifest
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material.icons.outlined.Language
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.PhoneInTalk
import androidx.compose.material.icons.outlined.QueryStats
import androidx.compose.material.icons.outlined.RecordVoiceOver
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.TouchApp
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hiron.ren.BuildConfig
import com.hiron.ren.browser.BrowserDns
import com.hiron.ren.browser.DnsMode
import com.hiron.ren.browser.SearchEngine
import com.hiron.ren.core.PermAction
import com.hiron.ren.core.PermissionGroups
import com.hiron.ren.core.RenRuntime
import com.hiron.ren.device.AppUsage
import com.hiron.ren.device.CallForwarding
import com.hiron.ren.device.RenNotificationListener
import com.hiron.ren.device.ScreenOperator
import com.hiron.ren.mcp.HubLink
import com.hiron.ren.mcp.HubState
import com.hiron.ren.service.Notifications
import kotlinx.coroutines.launch
import mozilla.components.concept.engine.permission.SitePermissions
import org.json.JSONObject

/** The inset of a row inside a settings card, and of the hairlines between rows. */
private val RowInset = 18.dp

/** Settings' pages: each row of the index opens one, holding exactly that part of Settings. */
private enum class SettingsPage(val title: String) {
    Account("Oubli account"),
    Browser("Browser & privacy"),
    Agents("Agents"),
    Permissions("Permissions"),
    Vault("Vault"),
    Connections("Connections"),
    Calls("Call answering"),
    Access("What Oubli can use"),
    Remote("Remote tools"),
    About("About"),
}

/**
 * Settings: one big title, the Oubli account, then a row per part of Settings with what it is set to now. A row opens
 * its own page; Back returns to the list.
 */
@Composable
public fun SettingsScreen(runtime: RenRuntime, onClose: () -> Unit, modifier: Modifier = Modifier, onOpen: (String) -> Unit = {}) {
    val p = LocalPalette.current
    val context = LocalContext.current
    var refresh by remember { mutableIntStateOf(0) }
    LifecycleResumeEffect(Unit) {
        refresh++
        onPauseOrDispose { }
    }
    var page by rememberSaveable { mutableStateOf<SettingsPage?>(null) }
    BackHandler(page != null) { page = null }
    val scroll = rememberScrollState()
    LaunchedEffect(page) { scroll.scrollTo(0) }
    Column(modifier.fillMaxSize().background(p.bg)) {
        if (page == null) TopBar(onClose) else TopBar({ page = null }, icon = Icons.AutoMirrored.Outlined.ArrowBack, label = "Back to Settings")
        Column(
            Modifier.weight(1f).fillMaxWidth().verticalScroll(scroll).padding(horizontal = gutter()).padding(bottom = 48.dp),
        ) {
            when (val shown = page) {
                null -> {
                    PageTitle("Settings")
                    AccountCard(runtime, onOpen, onClick = { page = SettingsPage.Account })
                    Spacer(Modifier.height(16.dp))
                    SettingsPage.entries.drop(1).forEach { entry ->
                        PageRow(entry.title, summary(entry, runtime)) { page = entry }
                    }
                }
                else -> {
                    PageTitle(shown.title)
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        when (shown) {
                            SettingsPage.Account -> Account(runtime, onOpen)
                            SettingsPage.Browser -> BrowserAndPrivacy(runtime, refresh)
                            SettingsPage.Agents -> Agents(runtime, refresh)
                            SettingsPage.Permissions -> AgentPermissions(runtime, refresh)
                            SettingsPage.Vault -> VaultSettings(runtime.vault)
                            SettingsPage.Connections -> ConnectionsSettings(runtime.connections, runtime.browser, refresh)
                            SettingsPage.Calls -> CallAnswering(runtime, refresh)
                            SettingsPage.Access -> Permissions(context, refresh) { refresh++ }
                            SettingsPage.Remote -> RemoteTools(runtime)
                            SettingsPage.About -> About()
                        }
                    }
                }
            }
        }
    }
}

/** What a page of Settings is set to now, under its name in the list. */
private fun summary(page: SettingsPage, runtime: RenRuntime): String {
    val s = runtime.settings
    return when (page) {
        SettingsPage.Account -> ""
        SettingsPage.Browser -> "${s.theme.label} · ${s.dnsMode.label} · Shields ${if (s.shieldsEnabled) "on" else "off"}"
        SettingsPage.Agents -> s.provider.label
        SettingsPage.Permissions -> "What Oubli asks you first"
        SettingsPage.Vault -> "Logins, cards, bank accounts, tokens"
        SettingsPage.Connections -> "Vercel, Netlify, GitHub, GitLab, Supabase, Bitbucket"
        SettingsPage.Calls -> "Oubli's number and call forwarding"
        SettingsPage.Access -> "What Oubli can use on this phone"
        SettingsPage.Remote -> "The phone on Oubli's hub"
        SettingsPage.About -> "Version ${BuildConfig.VERSION_NAME}"
    }
}

/** A row of the list: the page's name over what it is set to, and a chevron. */
@Composable
private fun PageRow(title: String, summary: String, onClick: () -> Unit) {
    val p = LocalPalette.current
    Row(
        Modifier.fillMaxWidth().heightIn(min = 64.dp).clickable(role = Role.Button, onClick = onClick).padding(vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(title, style = Type.label, color = p.ink)
            Text(summary, style = Type.caption, color = p.ink2, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Spacer(Modifier.width(16.dp))
        Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null, tint = p.muted, modifier = Modifier.size(20.dp))
    }
}

/** The Oubli account at the top of Settings: the mark, who is signed in, and the one thing to do next. */
@Composable
private fun AccountCard(runtime: RenRuntime, onOpen: (String) -> Unit, onClick: () -> Unit) {
    val p = LocalPalette.current
    val account by runtime.contextWidget.account.collectAsStateWithLifecycle()
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(Radius.card)).background(p.card).clickable(role = Role.Button, onClick = onClick).padding(16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(44.dp).clip(CircleShape).background(DarkPalette.bg), contentAlignment = Alignment.Center) {
            OubliMonogram(DarkPalette.ink, height = 13.dp)
        }
        Spacer(Modifier.width(16.dp))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("Oubli account", style = Type.label, color = p.ink)
            Text(if (account.signedIn) account.email else "Signed out", style = Type.caption, color = p.ink2, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        when {
            !account.signedIn -> TextKey("Sign in", { onOpen(SIGN_IN) })
            !account.surveyComplete -> TextKey("Interview", { onOpen(INTERVIEW) })
        }
    }
}

/** Secure DNS, search engine, theme, Shields, page appearance, saved site permissions and clear browsing data. */
@Composable
private fun BrowserAndPrivacy(runtime: RenRuntime, refresh: Int) {
    val p = LocalPalette.current
    val context = LocalContext.current
    val s = runtime.settings
    val scope = rememberCoroutineScope()
    var dnsMode by remember(refresh) { mutableStateOf(s.dnsMode) }
    var customDohUrl by remember(refresh) { mutableStateOf(s.customDohUrl) }
    var shieldsEnabled by remember(refresh) { mutableStateOf(s.shieldsEnabled) }
    var stripTracking by remember(refresh) { mutableStateOf(s.stripTrackingParams) }
    var httpsFirst by remember(refresh) { mutableStateOf(s.httpsFirst) }
    var darkWebPages by remember(refresh) { mutableStateOf(s.darkWebPages) }
    var backgroundMedia by remember(refresh) { mutableStateOf(s.backgroundMedia) }
    var searchEngine by remember(refresh) { mutableStateOf(s.searchEngine) }
    var savedPermissions by remember { mutableStateOf<List<SitePermissions>>(emptyList()) }
    var permissionsVersion by remember { mutableIntStateOf(0) }
    var clearingData by rememberSaveable { mutableStateOf(false) }

    LaunchedEffect(refresh, permissionsVersion) {
        savedPermissions = runtime.sitePermissions.allSaved()
    }

    val resolverEndpoint = remember(dnsMode, customDohUrl, shieldsEnabled, refresh) {
        runtime.browserDns.activeEndpoint ?: "System DNS"
    }

    RenCard(padding = PaddingValues(0.dp)) {
        Column(Modifier.padding(horizontal = RowInset, vertical = 18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text("Secure DNS (DoH)", style = Type.caption, color = p.ink2)
            Choices(DnsMode.entries.map { it to it.label }, dnsMode) { mode ->
                dnsMode = mode
                s.dnsMode = mode
                runtime.applyBrowserPreferences()
            }
            if (dnsMode == DnsMode.Custom) {
                RecessedField(
                    value = customDohUrl,
                    onValueChange = { next ->
                        customDohUrl = next
                        s.customDohUrl = next.trim()
                        runtime.applyBrowserPreferences()
                    },
                    placeholder = "https://dns.example.com/dns-query",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                )
                val trimmedCustom = customDohUrl.trim()
                when {
                    trimmedCustom.isEmpty() -> StatusTag("Enter an https:// DoH endpoint", Tone.Amber)
                    BrowserDns.isValidDohUrl(trimmedCustom) -> StatusTag("Valid DoH endpoint", Tone.Green)
                    else -> StatusTag("Must be a valid https:// URL", Tone.Red)
                }
            }
            Readout("Resolver", resolverEndpoint, mono = true)
        }
        Column(Modifier.padding(horizontal = RowInset, vertical = 18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Search engine", style = Type.caption, color = p.ink2)
            Choices(SearchEngine.entries.map { it to it.label }, searchEngine) { engine ->
                searchEngine = engine
                s.searchEngine = engine
            }
        }
        Column(Modifier.padding(horizontal = RowInset, vertical = 18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Theme", style = Type.caption, color = p.ink2)
            Choices(ThemeChoice.entries.map { it to it.label }, s.theme) { theme ->
                s.theme = theme
                runtime.themeChanged()
                context.findActivity()?.recreate()
            }
        }
        Toggle("Block ads and trackers", shieldsEnabled, detail = "Blocks third-party ad, analytics and fingerprinting hosts.") {
            shieldsEnabled = it
            s.shieldsEnabled = it
            runtime.applyBrowserPreferences()
        }
        Toggle("Strip tracking parameters", stripTracking, detail = "Removes utm_*, fbclid, gclid and click IDs from links.") {
            stripTracking = it
            s.stripTrackingParams = it
        }
        Toggle("HTTPS-First mode", httpsFirst, detail = "Upgrades web addresses to HTTPS when supported.") {
            httpsFirst = it
            s.httpsFirst = it
        }
        Toggle("Dark web pages", darkWebPages, detail = "Applies dark mode to web pages that support algorithmic darkening.") {
            darkWebPages = it
            s.darkWebPages = it
            runtime.applyBrowserPreferences()
        }
        Toggle("Background audio", backgroundMedia, detail = "Keeps media playing in open tabs while Oubli is in the background.") {
            backgroundMedia = it
            s.backgroundMedia = it
        }
        Column(Modifier.padding(horizontal = RowInset, vertical = 18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("Saved site permissions", style = Type.caption, color = p.ink2)
            if (savedPermissions.isEmpty()) {
                Text("No saved site permissions", style = Type.caption, color = p.muted)
            } else {
                savedPermissions.forEach { entry ->
                    Row(
                        Modifier.fillMaxWidth().padding(vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(Modifier.weight(1f).padding(end = 12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(entry.origin, style = Type.mono, color = p.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            val summary = describeSitePermissions(entry)
                            if (summary.isNotEmpty()) {
                                Text(summary, style = Type.caption, color = p.ink2)
                            }
                        }
                        Keycap(
                            text = "Revoke",
                            onClick = {
                                scope.launch {
                                    runtime.sitePermissions.revokeOrigin(entry.origin)
                                    permissionsVersion++
                                }
                            },
                        )
                    }
                }
            }
        }
        Row(Modifier.padding(horizontal = RowInset, vertical = 18.dp)) {
            Keycap("Clear browsing data…", { clearingData = true })
        }
    }

    if (clearingData) {
        ClearBrowsingDataSheet(
            browser = runtime.browser,
            onDismiss = { clearingData = false },
            onCleared = { permissionsVersion++ },
        )
    }
}

private fun describeSitePermissions(entry: SitePermissions): String {
    val parts = buildList {
        permissionStatusLabel("Camera", entry.camera)?.let(::add)
        permissionStatusLabel("Microphone", entry.microphone)?.let(::add)
        permissionStatusLabel("Location", entry.location)?.let(::add)
        permissionStatusLabel("Protected media", entry.mediaKeySystemAccess)?.let(::add)
    }
    return parts.joinToString(" · ")
}

private fun permissionStatusLabel(name: String, status: SitePermissions.Status): String? = when (status) {
    SitePermissions.Status.ALLOWED -> "$name: Allowed"
    SitePermissions.Status.BLOCKED -> "$name: Blocked"
    SitePermissions.Status.NO_DECISION -> null
}

/** Screen gutters: 20dp, and 16dp on phones under 360dp wide. */
@Composable
private fun gutter(): Dp = if (with(LocalDensity.current) { LocalWindowInfo.current.containerSize.width.toDp() } < 360.dp) 16.dp else 20.dp

/** Who runs the agents, the text model and its reasoning, the talk key and "Hey Oubli". */
@Composable
private fun Agents(runtime: RenRuntime, refresh: Int) {
    val s = runtime.settings
    var provider by remember(refresh) { mutableStateOf(s.provider) }
    var voiceModel by remember(refresh) { mutableStateOf(s.voiceModel) }
    RenCard(padding = PaddingValues(0.dp)) {
        AgentChoice(runtime, refresh, Modifier.padding(horizontal = RowInset, vertical = 20.dp)) { provider = it }
        Toggle("Talk key", voiceModel, detail = "Shows the mic key, so you can talk to Oubli out loud.") {
            voiceModel = it
            s.voiceModel = it
        }
    }
    RenCard(padding = PaddingValues(0.dp)) { HeyRenRows(runtime, refresh) }
    if (provider.strands != null) {
        InfoStrip("${provider.label} runs Oubli's text agent in Strands, talks on Gemini Live 1, and reaches the phone's tools through Settings › Remote tools.")
    }
}

/**
 * What the agents may do without asking: each kind of action is a `perm_*` dynamic variable every new session
 * starts with, "granted" when on and "prompt" when off.
 */
@Composable
private fun AgentPermissions(runtime: RenRuntime, refresh: Int) {
    val s = runtime.settings
    RenCard(padding = PaddingValues(0.dp)) {
        PermAction.entries.forEach { action ->
            var on by remember(refresh) { mutableStateOf(s.granted(action)) }
            Toggle(action.label, on, detail = if (on) "Always allowed" else "Asks you first") {
                on = it
                s.grant(action, it)
            }
        }
    }
    InfoStrip("On: Oubli does it without asking. Off: it asks you first. Changes apply from the next conversation.")
}

/** The link to Oubli's hub: where it stands, and whether Oubli desktop is on the hub too. */
@Composable
private fun RemoteTools(runtime: RenRuntime) {
    val state by runtime.hub.state.collectAsStateWithLifecycle()
    var desktop by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(state) {
        desktop = if (state != HubState.Attached) null else runCatching {
            if (JSONObject(runtime.hub.call(HubLink.PEERS)).optBoolean("desktop")) "Connected" else "Not connected"
        }.getOrElse { it.message ?: "Couldn't ask the hub" }
    }
    RenCard(padding = PaddingValues(0.dp)) {
        Readout("Oubli's hub", Notifications.hubStatus(state), Modifier.padding(horizontal = RowInset, vertical = 14.dp))
        Readout("Hub", runtime.settings.hubUrl.substringAfter("://"), Modifier.padding(horizontal = RowInset, vertical = 14.dp), mono = true)
        desktop?.let {
            Readout("Oubli desktop", it, Modifier.padding(horizontal = RowInset, vertical = 14.dp))
        }
    }
    InfoStrip("Whenever Oubli is open, this phone joins Oubli's hub and stays on it in the background, so Oubli's agents and Oubli desktop can use this phone's tools and its browser, and Oubli can use Oubli desktop's.")
}

/**
 * The Oubli account, the same one as Oubli desktop's: signing in and Oubli's interview happen on Discover (Oubli desktop's own
 * pages), and once both are done the Context widget appears over the browser.
 */
@Composable
private fun Account(runtime: RenRuntime, onOpen: (String) -> Unit) {
    val account by runtime.contextWidget.account.collectAsStateWithLifecycle()
    RenCard(padding = PaddingValues(0.dp)) {
        if (account.signedIn) {
            Readout("Signed in", account.email, Modifier.padding(horizontal = RowInset, vertical = 14.dp))
            Readout("Context widget", if (account.surveyComplete) "On" else "After the interview", Modifier.padding(horizontal = RowInset, vertical = 14.dp))
        } else {
            Readout("Signed in", "No", Modifier.padding(horizontal = RowInset, vertical = 14.dp))
        }
        Row(Modifier.padding(horizontal = RowInset, vertical = 18.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            when {
                !account.signedIn -> Keycap("Sign in to ren", { onOpen(SIGN_IN) }, tone = KeyTone.Accent)
                !account.surveyComplete -> Keycap("Start the interview", { onOpen(INTERVIEW) }, tone = KeyTone.Accent)
            }
            if (account.signedIn) Keycap("Sign out", { runtime.contextWidget.signOut() })
        }
    }
    InfoStrip("Your Oubli account is the one you use in Oubli desktop. Signed in, Oubli's Context Agent learns from the pages you open here, the apps you use and what Oubli does on your phone, alongside what it learns on your computer.")
}

private const val SIGN_IN = "ren://discover#signin"
private const val INTERVIEW = "ren://discover#onboarding"

/** The colophon: the Oubli wordmark, which build it is, who made it and where to get help. */
@Composable
private fun About() {
    val p = LocalPalette.current
    RenCard(padding = PaddingValues(0.dp)) {
        Column(Modifier.fillMaxWidth().padding(top = 32.dp, bottom = 26.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            OubliWordmark(size = 40f)
            Spacer(Modifier.height(12.dp))
            Text("Version ${BuildConfig.VERSION_NAME} · build ${BuildConfig.VERSION_CODE}", style = Type.mono, color = p.ink2)
        }
        Readout("Made by", "Oubli AI · oubliai.com", Modifier.padding(horizontal = RowInset, vertical = 14.dp))
        Readout("Support", "tim@oubliai.com", Modifier.padding(horizontal = RowInset, vertical = 14.dp))
    }
}

@Composable
private fun CallAnswering(runtime: RenRuntime, refresh: Int) {
    val p = LocalPalette.current
    val context = LocalContext.current
    val s = runtime.settings
    var number by remember(refresh) { mutableStateOf(s.answeringNumber) }
    var error by remember { mutableStateOf<String?>(null) }
    RenCard(padding = PaddingValues(0.dp)) {
        Column(Modifier.padding(horizontal = RowInset, vertical = 20.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            RecessedField(
                number, { number = it; s.answeringNumber = it }, label = "Oubli's answering number", placeholder = "+17605550100",
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
            )
            Text(
                "Anyone can call this number to reach Oubli. To send your own calls to Oubli, set up call forwarding on your " +
                    "phone: choose when calls forward and enter this number. If your carrier keeps call forwarding in its " +
                    "own app or website, enter it there.",
                style = Type.caption, color = p.ink2,
            )
        }
        Column(Modifier.padding(start = RowInset, end = RowInset, top = 4.dp, bottom = 18.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Keycap("Copy", { copyToClipboard(context, "Oubli's answering number", number.trim()) }, Modifier.weight(1f))
                Keycap("Share", { shareLink(context, number.trim()) }, Modifier.weight(1f))
            }
            Keycap(
                "Set up forwarding",
                { error = CallForwarding.openPhoneSettings(context) },
                Modifier.fillMaxWidth(),
                tone = KeyTone.Accent,
            )
            error?.let { InfoStrip(it, icon = Icons.Outlined.WarningAmber, tone = Tone.Red) }
        }
    }
}

private const val SEARCH_ENGINE_ROLE = "android.app.role.SEARCH_ENGINE"

internal data class Access(val icon: ImageVector, val title: String, val why: String)

@Composable
private fun Permissions(context: Context, refresh: Int, onChanged: () -> Unit) {
    val request = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { onChanged() }
    val missing = remember(refresh) { missingPermissions(context) }
    RenCard(padding = PaddingValues(0.dp)) {
        RuntimeAccessRows(context, refresh, onChanged)
        ScreenAccessRows(context, refresh)
        DefaultRoleRows(context, refresh, onChanged)
        Row(Modifier.padding(horizontal = RowInset, vertical = 18.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (missing.isNotEmpty()) Keycap("Allow all", { request.launch(missing.toTypedArray()) }, Modifier.weight(1f), tone = KeyTone.Accent)
            Keycap("Open Oubli's app info", {
                context.openSettingsPage(Intent(AndroidSettings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null)))
            }, Modifier.weight(1f))
        }
    }
}

/** The Android permissions behind [RuntimeAccessRows] that aren't granted yet, for one "Allow all" prompt. */
internal fun missingPermissions(context: Context): List<String> =
    PermissionGroups.ALL.flatMap { it.permissions }.filter { ContextCompat.checkSelfPermission(context, it) != PackageManager.PERMISSION_GRANTED }

/** Oubli's texts, contacts, calendar, phone, microphone and notifications, then app usage and call screening, each with whether it is on. */
@Composable
internal fun RuntimeAccessRows(context: Context, refresh: Int, onChanged: () -> Unit) {
    val icons = mapOf(
        "Texts" to Icons.AutoMirrored.Outlined.Chat, "Contacts" to Icons.Outlined.Person, "Calendar" to Icons.Outlined.Event,
        "Phone" to Icons.Outlined.Call, "Microphone" to Icons.Outlined.Mic, "Notifications" to Icons.Outlined.Notifications,
        "Location" to Icons.Outlined.Place, "Photos and videos" to Icons.Outlined.Image, "Physical activity" to Icons.AutoMirrored.Outlined.DirectionsWalk,
    )
    val request = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { onChanged() }
    val role = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { onChanged() }
    PermissionGroups.ALL.forEach { g ->
        val granted = remember(refresh) { g.permissions.all { ContextCompat.checkSelfPermission(context, it) == PackageManager.PERMISSION_GRANTED } }
        PermissionRow(Access(icons[g.name] ?: Icons.Outlined.Notifications, g.name, g.why), granted) { request.launch(g.permissions.toTypedArray()) }
    }
    // Android grants location all the time only on its own, after location while in use, from its settings page
    // (https://developer.android.com/develop/sensors-and-location/location/permissions/background).
    val foreground = remember(refresh) { ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED }
    val always = remember(refresh) { ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_BACKGROUND_LOCATION) == PackageManager.PERMISSION_GRANTED }
    if (foreground) {
        PermissionRow(Access(Icons.Outlined.Place, "Location all the time", "Where you are with Oubli closed, for your Oubli context: Allow all the time"), always) {
            request.launch(arrayOf(Manifest.permission.ACCESS_BACKGROUND_LOCATION))
        }
    }
    val usage = remember(refresh) { AppUsage(context).allowed() }
    PermissionRow(Access(Icons.Outlined.QueryStats, "App usage", "Which apps you use, for your ren context"), usage) {
        context.openSettingsPage(Intent(AndroidSettings.ACTION_USAGE_ACCESS_SETTINGS))
    }
    val roles = context.getSystemService(RoleManager::class.java)
    val screening = remember(refresh) { roles?.isRoleHeld(RoleManager.ROLE_CALL_SCREENING) == true }
    PermissionRow(Access(Icons.Outlined.PhoneInTalk, "Call screening", "See who's calling"), screening) {
        roles?.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING)?.let { role.launch(it) }
    }
}

/** Oubli as the phone's browser, search engine (where Android has that role) and assistant, each with whether it is. */
@Composable
internal fun DefaultRoleRows(context: Context, refresh: Int, onChanged: () -> Unit) {
    val role = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { onChanged() }
    val roles = context.getSystemService(RoleManager::class.java)
    val browser = remember(refresh) { context.holdsBrowserRole() }
    PermissionRow(Access(Icons.Outlined.Language, "Default browser", "Open links from every app in Oubli"), browser) {
        context.browserRoleIntent()?.let { role.launch(it) }
    }
    // Android's search engine role (RoleManager.ROLE_SEARCH_ENGINE, Android SDK 37.2), only on phones that have it.
    val searchRole = SEARCH_ENGINE_ROLE.takeIf { roles?.isRoleAvailable(it) == true }
    if (roles != null && searchRole != null) {
        val search = remember(refresh) { roles.isRoleHeld(searchRole) }
        PermissionRow(Access(Icons.Outlined.Search, "Default search engine", "Search from every app with Oubli"), search) {
            role.launch(roles.createRequestRoleIntent(searchRole))
        }
    }
    val assistant = remember(refresh) { roles?.isRoleHeld(RoleManager.ROLE_ASSISTANT) == true }
    PermissionRow(Access(Icons.Outlined.RecordVoiceOver, "Default assistant", "Long-press Home or Power to talk to Oubli"), assistant) {
        context.openSettingsPage(Intent(AndroidSettings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS))
    }
}

/**
 * What Oubli needs to read the screen and the notifications, in the order Android lets them be turned on. For an app
 * installed from a downloaded file (Android 13 and later), Android greys out Oubli's switches and shows "Restricted setting"
 * when one is tapped; only after that does Oubli's app info offer ⋮ › Allow restricted settings (Android's
 * EnhancedConfirmationManager). So the App operator comes first, then restricted settings, which also unlock texts and
 * app usage, then Notification access.
 */
@Composable
internal fun ScreenAccessRows(context: Context, refresh: Int) {
    val listener = remember(refresh) { notificationAccess(context) || RenNotificationListener.connected }
    val connected by ScreenOperator.state.collectAsStateWithLifecycle()
    val operator = connected || remember(refresh) { accessibilityAccess(context) }
    val restrictedBlocked = remember(refresh, operator, listener) { restrictedSettingsBlocking(context, operator, listener) }
    PermissionRow(Access(Icons.Outlined.TouchApp, "App operator", "Let Oubli read the screen and tap and type in other apps: Accessibility › Installed apps › Oubli app operator. If Android says Restricted setting, tap OK and do the next step"), operator) {
        context.openSettingsPage(Intent(AndroidSettings.ACTION_ACCESSIBILITY_SETTINGS))
    }
    if (restrictedBlocked) {
        PermissionRow(Access(Icons.Outlined.Lock, "Restricted settings", "After Android says Restricted setting: Oubli's app info › ⋮ › Allow restricted settings, then turn the App operator on"), false) {
            context.openSettingsPage(Intent(AndroidSettings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null)))
        }
    }
    PermissionRow(Access(Icons.Outlined.NotificationsActive, "Notification access", "Read and reply to messages in any app"), listener) {
        context.openNotificationAccess()
    }
    // Android's own "let app always run in background?" dialog (battery Unrestricted), so the battery saver doesn't stop
    // Oubli, which takes the App operator down with it.
    val unrestricted = remember(refresh) { context.getSystemService(PowerManager::class.java)?.isIgnoringBatteryOptimizations(context.packageName) == true }
    PermissionRow(Access(Icons.Outlined.BatteryChargingFull, "Keep Oubli running", "So the battery saver doesn't stop Oubli and turn the App operator off"), unrestricted) {
        context.openSettingsPage(Intent(AndroidSettings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.fromParts("package", context.packageName, null)))
    }
}

/** [ScreenAccessRows] as a sheet, opened from the agent panel while Oubli can't see the screen. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun ScreenAccessSheet(onDismiss: () -> Unit) {
    val p = LocalPalette.current
    val context = LocalContext.current
    var refresh by remember { mutableIntStateOf(0) }
    LifecycleResumeEffect(Unit) {
        refresh++
        onPauseOrDispose { }
    }
    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = p.raised, contentColor = p.ink) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 16.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Eyebrow("Let Oubli see your screen")
            Text("Android keeps these off until you turn them on, top to bottom. Each one opens its own Android page.", style = Type.caption, color = p.ink2)
            RenCard(padding = PaddingValues(0.dp)) { ScreenAccessRows(context, refresh) }
        }
    }
}

private fun notificationAccess(context: Context): Boolean {
    val flat = AndroidSettings.Secure.getString(context.contentResolver, "enabled_notification_listeners").orEmpty()
    val me = ComponentName(context, RenNotificationListener::class.java)
    return flat.split(':').any { ComponentName.unflattenFromString(it) == me }
}

internal fun accessibilityAccess(context: Context): Boolean {
    val flat = AndroidSettings.Secure.getString(context.contentResolver, AndroidSettings.Secure.ENABLED_ACCESSIBILITY_SERVICES).orEmpty()
    val me = ComponentName(context, ScreenOperator::class.java)
    return flat.split(':').any { ComponentName.unflattenFromString(it) == me }
}

internal fun restrictedSettingsBlocking(context: Context, operator: Boolean, listener: Boolean): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || operator || listener) return false
    val source = runCatching { context.packageManager.getInstallSourceInfo(context.packageName) }.getOrNull()
    if (source?.initiatingPackageName == "com.android.shell") return false
    if (source?.packageSource == PackageInstaller.PACKAGE_SOURCE_STORE) return false
    return true
}

/** One thing Oubli can use: a quiet glyph, what it is and why, then "On" with a sage dot or an Allow key; a hairline under it. */
@Composable
internal fun PermissionRow(access: Access, granted: Boolean, onGrant: () -> Unit) {
    val p = LocalPalette.current
    Row(
        Modifier.fillMaxWidth().heightIn(min = 68.dp).padding(horizontal = RowInset, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(access.icon, contentDescription = null, tint = if (granted) p.ink else p.ink2, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(16.dp))
        Column(Modifier.weight(1f).padding(end = 12.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(access.title, style = Type.body, color = p.ink)
            Text(access.why, style = Type.caption, color = p.ink2)
        }
        if (granted) StatusTag("On", Tone.Green) else Keycap("Allow", onGrant)
    }
}

/** A choice of a few options as pills of one width in aligned rows. */
@Composable
internal fun <T> Choices(options: List<Pair<T, String>>, selected: T, onSelect: (T) -> Unit) = PillGrid(options, selected, onSelect)

/** A setting row: a Switzer label, an optional grey [detail] under it and a slim switch; the whole row toggles. */
@Composable
internal fun Toggle(label: String, value: Boolean, detail: String? = null, onChange: (Boolean) -> Unit) {
    val p = LocalPalette.current
    Row(
        Modifier.fillMaxWidth().heightIn(min = 60.dp).toggleable(value, role = Role.Switch, onValueChange = onChange)
            .padding(horizontal = RowInset, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f).padding(end = 16.dp), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(label, style = Type.body, color = p.ink)
            detail?.let { Text(it, style = Type.caption, color = p.ink2) }
        }
        RenToggle(value, null)
    }
}
