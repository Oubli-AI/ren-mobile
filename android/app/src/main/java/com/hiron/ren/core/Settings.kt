package com.hiron.ren.core

import android.content.Context
import com.hiron.ren.BuildConfig
import com.hiron.ren.browser.ContentBlocker
import com.hiron.ren.browser.DnsMode
import com.hiron.ren.browser.SearchEngine
import com.hiron.ren.browser.SearchLevel
import com.hiron.ren.ui.ThemeChoice
import com.hiron.ren.voice.Provider
import org.json.JSONObject
import java.util.UUID

/** This phone's settings, and the permissions the user granted the agents ("Always allow"). */
public class Settings(context: Context) {
    private val prefs = context.getSharedPreferences("ren", Context.MODE_PRIVATE)

    /** Who this phone's user is to the agents (`user_id`): made once, then kept. */
    public val userId: String
        get() = prefs.getString("user_id", null) ?: UUID.randomUUID().toString().also { prefs.edit().putString("user_id", it).apply() }

    /** Oubli's Telnyx answering line, where call forwarding points. */
    public var answeringNumber: String
        get() = prefs.getString("answering_number", null) ?: BuildConfig.DEFAULT_ANSWERING_NUMBER
        set(value) = prefs.edit().putString("answering_number", value.trim()).apply()

    /** The Brave Search plan's key, for the agents' search tools (web, news, images, videos, places, page text). */
    /** The open tabs, as [com.hiron.ren.browser.BrowserStore] writes them. */
    public var browserTabs: String?
        get() = prefs.getString("browser_tabs", null)
        set(value) = prefs.edit().putString("browser_tabs", value).apply()

    /** The favorite links, as [com.hiron.ren.browser.Favorites] writes them. */
    public var favorites: String?
        get() = prefs.getString("favorites", null)
        set(value) = prefs.edit().putString("favorites", value).apply()

    /** When the phone's activity last went to Oubli's Context Agent (epoch ms); 0 until the account is ready for it. */
    public var phoneReportedAt: Long
        get() = prefs.getLong("phone_reported_at", 0L)
        set(value) = prefs.edit().putLong("phone_reported_at", value).apply()

    /**
     * The Oubli account signed in on the phone, as the app's pages last reported it; empty when signed out. The phone
     * tells the server whose phone it is with it (`activity_since`), with the app closed too.
     */
    public var oubliUserId: String
        get() = prefs.getString("oubli_user_id", "").orEmpty()
        set(value) = prefs.edit().putString("oubli_user_id", value).apply()

    /** Whether Oubli has asked once to be let off battery optimization (MainActivity). */
    public var askedBattery: Boolean
        get() = prefs.getBoolean("asked_battery", false)
        set(value) = prefs.edit().putBoolean("asked_battery", value).apply()

    /** When Android last connected Oubli's app operator (epoch ms); 0 until it has. */
    public var operatorConnectedAt: Long
        get() = prefs.getLong("operator_connected_at", 0L)
        set(value) = prefs.edit().putLong("operator_connected_at", value).apply()

    /** How hard a search from the address bar works. */
    public var searchLevel: SearchLevel
        get() = SearchLevel.of(prefs.getString("search_level", null)) ?: SearchLevel.Default
        set(value) = prefs.edit().putString("search_level", value.wire).apply()

    /** Which search engine answers phrases typed in the address bar. */
    internal var searchEngine: SearchEngine
        get() = SearchEngine.of(prefs.getString("search_engine", null)) ?: SearchEngine.Default
        set(value) = prefs.edit().putString("search_engine", value.wire).apply()

    /** How hostnames are resolved for OkHttp and WebView traffic. */
    internal var dnsMode: DnsMode
        get() = DnsMode.of(prefs.getString("dns_mode", null)) ?: DnsMode.Default
        set(value) = prefs.edit().putString("dns_mode", value.wire).apply()

    /** Custom `https://` DNS-over-HTTPS endpoint used when [dnsMode] is [DnsMode.Custom]. */
    internal var customDohUrl: String
        get() = prefs.getString("custom_doh_url", "").orEmpty()
        set(value) = prefs.edit().putString("custom_doh_url", value.trim()).apply()

    /** Whether third-party ad, tracker and telemetry blocking is on across tabs. */
    internal var shieldsEnabled: Boolean
        get() = prefs.getBoolean("shields_enabled", true)
        set(value) = prefs.edit().putBoolean("shields_enabled", value).apply()

    /** Whether known tracking query parameters are stripped on navigation. */
    internal var stripTrackingParams: Boolean
        get() = prefs.getBoolean("strip_tracking_params", true)
        set(value) = prefs.edit().putBoolean("strip_tracking_params", value).apply()

    /** Normalized lowercase hostnames where Shields blocking is turned off by the user. */
    internal var shieldsDisabledHosts: Set<String>
        get() = prefs.getStringSet("shields_disabled_hosts", null)
            ?.mapNotNull { host -> host.trim().lowercase().trimEnd('.').takeIf(String::isNotEmpty) }
            ?.toSet()
            ?: emptySet()
        set(value) {
            val normalized: Set<String> = value
                .mapNotNull { host -> host.trim().lowercase().trimEnd('.').takeIf(String::isNotEmpty) }
                .toSet()
            prefs.edit().putStringSet("shields_disabled_hosts", HashSet(normalized)).apply()
        }

    internal fun isShieldsEnabledFor(host: String): Boolean =
        shieldsEnabled && !ContentBlocker.isHostAllowlisted(host, shieldsDisabledHosts)

    internal fun setSiteShields(host: String, enabled: Boolean) {
        val normalized = host.trim().lowercase().trimEnd('.')
        if (normalized.isEmpty()) return
        shieldsDisabledHosts = if (enabled) shieldsDisabledHosts - normalized else shieldsDisabledHosts + normalized
    }

    /** Whether bare and cleartext `http://` navigations upgrade to `https://` first. */
    internal var httpsFirst: Boolean
        get() = prefs.getBoolean("https_first", true)
        set(value) = prefs.edit().putBoolean("https_first", value).apply()

    /** The theme chosen in Settings › Browser: Light, Dark, Glass or System (Oubli desktop's four). */
    public var theme: ThemeChoice
        get() = ThemeChoice.of(prefs.getString("theme", null))
        set(value) = prefs.edit().putString("theme", value.wire).apply()

    /** Whether WebView applies algorithmic darkening to web pages. */
    internal var darkWebPages: Boolean
        get() = prefs.getBoolean("dark_web_pages", false)
        set(value) = prefs.edit().putBoolean("dark_web_pages", value).apply()

    /** Whether web pages keep playing audio and media when Oubli moves to the background. */
    internal var backgroundMedia: Boolean
        get() = prefs.getBoolean("background_media", false)
        set(value) = prefs.edit().putBoolean("background_media", value).apply()

    /** Visited web pages in the browser's persistent history, as [com.hiron.ren.browser.BrowserHistory] writes them. */
    internal var browserHistory: String?
        get() = prefs.getString("browser_history", null)
        set(value) = prefs.edit().putString("browser_history", value).apply()

    public var braveSearchKey: String
        get() = prefs.getString("brave_search_key", null) ?: BuildConfig.DEFAULT_BRAVE_SEARCH_KEY
        set(value) = prefs.edit().putString("brave_search_key", value.trim()).apply()

    /** The Brave Answers plan's key, for the `answers` tool. */
    public var braveAnswersKey: String
        get() = prefs.getString("brave_answers_key", null) ?: BuildConfig.DEFAULT_BRAVE_ANSWERS_KEY
        set(value) = prefs.edit().putString("brave_answers_key", value.trim()).apply()

    /** Whether the one-time permission request has been shown. */
    /** The first run's page (ren://welcome) is through; the phone's own setup comes next. */
    public var welcomed: Boolean
        get() = prefs.getBoolean("welcomed", false)
        set(value) = prefs.edit().putBoolean("welcomed", value).apply()

    public var onboarded: Boolean
        get() = prefs.getBoolean("onboarded", false)
        set(value) = prefs.edit().putBoolean("onboarded", value).apply()

    /** Talk to Oubli out loud (the voice agent). Off: Home shows the keyboard and send key only. */
    public var voiceModel: Boolean
        get() = prefs.getBoolean("voice_model", true)
        set(value) = prefs.edit().putBoolean("voice_model", value).apply()

    /** "Hey Oubli" opens Oubli hands-free (Settings › Agents and the phone's setup). */
    public var heyRen: Boolean
        get() = prefs.getBoolean("hey_ren", false)
        set(value) = prefs.edit().putBoolean("hey_ren", value).apply()

    /**
     * Who runs Oubli's agents: Mistral (the default, on Mistral 5 Flash, owner 2026-12-17), Gemini, NVIDIA NIM, DeepSeek,
     * Telnyx or xAI on the workspace VM, or the ElevenLabs agents.
     */
    public var provider: Provider
        get() = runCatching { Provider.valueOf(prefs.getString("provider", null).orEmpty()) }.getOrDefault(Provider.Mistral)
        set(value) = prefs.edit().putString("provider", value.name).apply()

    /** The [provider]'s text model, which also runs the voice agent's helpers; null is the provider's default. */
    public fun textModel(provider: Provider): String? = prefs.getString("text_model_${provider.name}", null)

    public fun setTextModel(provider: Provider, model: String?) {
        prefs.edit().putString("text_model_${provider.name}", model).putString("effort_${provider.name}", AUTO).apply()
    }

    /** The reasoning level for the [provider]'s text model, one the model lists, or [AUTO] for the provider's own. */
    public fun effort(provider: Provider): String = prefs.getString("effort_${provider.name}", null) ?: AUTO

    public fun setEffort(provider: Provider, effort: String): Unit = prefs.edit().putString("effort_${provider.name}", effort).apply()

    /**
     * Work mode: the folder on the user's own computer that the Strands agents work in, through Desktop Commander on
     * Oubli's hub (its `local_*` tools, `deploy/local/computer.py`); null is off.
     */
    public var workFolder: String?
        get() = prefs.getString("work_folder", null)
        set(value) = prefs.edit().putString("work_folder", value?.trim()?.ifEmpty { null }).apply()

    /** The voice Oubli speaks in with the Strands agents, chosen in Vibe; null is the agents' own. */
    public var renVoice: RenVoice?
        get() = prefs.getString("ren_voice", null)?.let { runCatching { RenVoice.of(JSONObject(it)) }.getOrNull() }
        set(value) = prefs.edit().putString("ren_voice", value?.json()?.toString()).apply()

    /** The bearer token for the workspace VM: the Strands agents, Oubli's hub and Oubli's search. */
    public var geminiToken: String
        get() = prefs.getString("gemini_token", null) ?: BuildConfig.DEFAULT_GEMINI_TOKEN
        set(value) = prefs.edit().putString("gemini_token", value.trim()).apply()

    /** Oubli's hub on the workspace VM, as a WebSocket base. */
    public var hubUrl: String
        get() = prefs.getString("hub_url", null) ?: DEFAULT_HUB_URL
        set(value) = prefs.edit().putString("hub_url", value.trim()).apply()

    public fun granted(action: PermAction): Boolean = prefs.getString(action.variable, PROMPT) == GRANTED

    public fun grant(action: PermAction, granted: Boolean): Unit = prefs.edit().putString(action.variable, if (granted) GRANTED else PROMPT).apply()

    /** Every `perm_*` dynamic variable, "granted" or "prompt". */
    public fun permissionVariables(): Map<String, String> = PermAction.entries.associate { it.variable to if (granted(it)) GRANTED else PROMPT }

    public companion object {
        public const val GRANTED: String = "granted"
        public const val PROMPT: String = "prompt"
        public const val AUTO: String = "auto"

        /** Oubli's hub on the owner's workspace VM. */
        public val DEFAULT_HUB_URL: String = "wss://${BuildConfig.WORKSPACE_HOST}/hub"
    }
}

/**
 * A voice from Vibe's studio (Oubli's `core/studio.py`): one of Gemini's or ElevenLabs' voices, built in or designed.
 * Gemini Live speaks only Google's studio voices, so a designed Gemini voice (`voice_…`) or an ElevenLabs voice reads
 * Oubli's typed replies aloud instead.
 */
public data class RenVoice(val provider: String, val id: String, val name: String) {
    /** Gemini Live can talk in it. */
    public val live: Boolean get() = provider == "gemini" && !id.startsWith("voice_")

    public fun json(): JSONObject = JSONObject().put("provider", provider).put("id", id).put("name", name)

    public companion object {
        public fun of(json: JSONObject): RenVoice? {
            val provider = json.optString("provider")
            val id = json.optString("id")
            return if ((provider == "gemini" || provider == "elevenlabs") && id.isNotEmpty()) RenVoice(provider, id, json.optString("name", id)) else null
        }
    }
}
