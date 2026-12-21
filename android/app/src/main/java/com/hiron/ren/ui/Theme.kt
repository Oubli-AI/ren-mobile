package com.hiron.ren.ui

import android.provider.Settings as AndroidSettings
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.ProvidableCompositionLocal
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.hiron.ren.R

/**
 * Oubli's design tokens, as Oubli desktop implements them (its `DESIGN.md`, `tailwind.config.ts` and `src/index.css`):
 * ink on warm paper, bone on smoked obsidian, and one electric orange mark per view ([Palette.mark]). Ink does the
 * work: the main action is an ink fill. Surfaces are flat behind 1dp hairlines; only layers that float cast a shadow.
 */
public data class Palette(
    /** Paper: the page and content background (`surface-0` / `surface-900`). */
    val bg: Color,
    /** Chrome: the browser frame behind the toolbar, the tab strip and the bottom bar (`--ron-chrome`). */
    val chrome: Color,
    /** Layers that float: sheets, menus, dialogs (`card` / `popover`). */
    val raised: Color,
    /** Secondary buttons and icon keys (`.btn-secondary`). */
    val key: Color,
    /** A secondary button while it is pressed. */
    val keyHi: Color,
    /** Recessed fills: wells, pills, Oubli's bubbles, a segmented control's track (`surface-100` / `surface-800`). */
    val tile: Color,
    /** The active segment on a [tile] track. */
    val high: Color,
    /** Ink: primary text and the ink button's fill. */
    val ink: Color,
    /** Secondary text. */
    val ink2: Color,
    /** Muted text: placeholders, timestamps, tag labels. */
    val muted: Color,
    /** Hairlines between tiers. */
    val rule: Color,
    /** The main action's fill, selection and links: ink on paper, bone on obsidian (`.oubli-cta`). */
    val accent: Color,
    /** Text and icons on [accent]. */
    val accentInk: Color,
    /** [accent] while pressed. */
    val accentHi: Color,
    /** An ink wash: the accent badge, the user's bubble, a selected well. */
    val accentSoft: Color,
    /** Info: Oubli working (`info`). */
    val info: Color,
    /** The one electric orange mark of a view: the caret, the meridian, the logo's I (`ember-600` on paper, `-400` on obsidian). */
    val mark: Color,
    /** Success: done, connected, granted. */
    val ok: Color,
    /** Signal: warnings and waiting on your OK. Gold, apart from the orange mark. */
    val amb: Color,
    /** Danger: errors, destructive actions, a live microphone. */
    val danger: Color,
    /** Cards (`.card`). */
    val card: Color,
    /** A card while it is pressed. */
    val cardHi: Color,
    /** Inputs (`.input`). */
    val field: Color,
    /** Card and field borders (`surface-200` / `surface-800`). */
    val line: Color,
    /** A pressed or hovered card's border (`surface-300` / `surface-700`). */
    val lineHi: Color,
    /** The ink hairline (`--oubli-hairline`): frames and chips over any surface. */
    val edge: Color,
    /** A faint ink wash: icon wells, info strips. */
    val edgeSoft: Color,
    /** Step dots and an unselected radio ring. */
    val dot: Color,
    /** A toggle's track when off. */
    val track: Color,
    /** Chrome over content, slightly see-through (`.chrome-glass`). */
    val glass: Color,
    val dark: Boolean,
)

public val LightPalette: Palette = Palette(
    bg = Color(0xFFFAF9F7), chrome = Color(0xFFEFECE7), raised = Color(0xFFFAF9F7), key = Color(0xFFEAE7E1),
    keyHi = Color(0xFFDCD8D0), tile = Color(0xFFEAE7E1), high = Color(0xFFFAF9F7), ink = Color(0xFF111114), ink2 = Color(0xFF4C4A47),
    muted = Color(0xFF76736E), rule = Color(0xFFDCD8D0),
    accent = Color(0xFF111114), accentInk = Color(0xFFFAF9F7), accentHi = Color(0xFF2E313B), accentSoft = Color(0x14111114),
    info = Color(0xFFF05206), mark = Color(0xFFF05206), ok = Color(0xFF1EB96B), amb = Color(0xFFD99B08), danger = Color(0xFFE6323C),
    card = Color(0xFFF4F2EE), cardHi = Color(0xFFEAE7E1), field = Color(0xFFF4F2EE), line = Color(0xFFDCD8D0),
    lineHi = Color(0xFFC4BEB4), edge = Color(0x17111114), edgeSoft = Color(0x0A111114), dot = Color(0x2E111114),
    track = Color(0xFFDCD8D0), glass = Color(0xE0EFECE7),
    dark = false,
)

/** Dark is smoked obsidian with warm bone ink; the orange mark is the only colour. */
public val DarkPalette: Palette = Palette(
    bg = Color(0xFF101115), chrome = Color(0xFF090A0D), raised = Color(0xFF16181E), key = Color(0xFF1E2028),
    keyHi = Color(0xFF2E313B), tile = Color(0xFF1E2028), high = Color(0xFF2E313B), ink = Color(0xFFF5F3EF), ink2 = Color(0xFFB6B4AF),
    muted = Color(0xFF81807C), rule = Color(0xFF232630),
    accent = Color(0xFFF5F3EF), accentInk = Color(0xFF101115), accentHi = Color(0xFFFFFFFF), accentSoft = Color(0x1FF5F3EF),
    info = Color(0xFFFF832B), mark = Color(0xFFFF832B), ok = Color(0xFF26D07C), amb = Color(0xFFF5B71B), danger = Color(0xFFF5555D),
    card = Color(0xFF16181E), cardHi = Color(0xFF1E2028), field = Color(0xFF16181E), line = Color(0xFF232630),
    lineHi = Color(0xFF2E313B), edge = Color(0x14F5F3EF), edgeSoft = Color(0x0AF5F3EF), dot = Color(0x2EF5F3EF),
    track = Color(0xFF2E313B), glass = Color(0xE6090A0D),
    dark = true,
)

public val LocalPalette: ProvidableCompositionLocal<Palette> = staticCompositionLocalOf { LightPalette }

/** Clash Display: headings, light and tight. Never bold. */
public val Display: FontFamily = FontFamily(Font(R.font.clash_display_400, FontWeight.Normal), Font(R.font.clash_display_500, FontWeight.Medium))
/** The hero cut of the display face (`.oubli-display`). */
public val Poster: FontFamily = Display
/** Panchang 300: the O U B L I wordmark and nothing else (Oubli desktop's docs/brand.md § Logo). */
public val Logo: FontFamily = FontFamily(Font(R.font.panchang_300, FontWeight.Light))
/** Switzer: every piece of interface text. */
public val Sans: FontFamily = FontFamily(Font(R.font.switzer_400, FontWeight.Normal), Font(R.font.switzer_500, FontWeight.Medium), Font(R.font.switzer_600, FontWeight.SemiBold))
/** Fragment Mono: code, numbers in data and tag labels. */
public val Mono: FontFamily = FontFamily(Font(R.font.fragment_mono_400, FontWeight.Normal))

private fun sans(weight: FontWeight, size: Float, line: Float, tracking: Float = -0.006f) = TextStyle(
    fontFamily = Sans, fontWeight = weight, fontSize = size.sp, lineHeight = line.sp, letterSpacing = tracking.em,
)

/**
 * The type scale: six styles and the eyebrow. One display line per view, in sentence case; headings in Clash Display;
 * everything else Switzer, 15sp for reading and labels, 13sp for what sits under them; mono for code and figures.
 */
public object Type {
    /** The one hero line of a view. */
    public val display: TextStyle = TextStyle(fontFamily = Poster, fontWeight = FontWeight.Normal, fontSize = 42.sp, lineHeight = 41.sp, letterSpacing = (-0.04).em)
    /** Section and sheet titles. */
    public val heading: TextStyle = TextStyle(fontFamily = Display, fontWeight = FontWeight.Medium, fontSize = 22.sp, lineHeight = 27.sp, letterSpacing = (-0.025).em)
    /** Text to read. */
    public val body: TextStyle = sans(FontWeight.Normal, 15f, 22f)
    /** Row titles, keys and buttons. */
    public val label: TextStyle = sans(FontWeight.Medium, 15f, 20f, -0.01f)
    /** What sits under a label: details, chips, hints. */
    public val caption: TextStyle = sans(FontWeight.Medium, 13f, 18f)
    /** Code, figures and data. */
    public val mono: TextStyle = TextStyle(fontFamily = Mono, fontWeight = FontWeight.Normal, fontSize = 12.sp, lineHeight = 16.sp, fontFeatureSettings = "tnum")
    /** Tag labels: mono capitals, small and widely tracked. */
    public val eyebrow: TextStyle = TextStyle(fontFamily = Mono, fontWeight = FontWeight.Normal, fontSize = 10.sp, lineHeight = 12.sp, letterSpacing = 0.16.em)
}

/** The corner radii: controls and cards, then panels and sheets; chips, fields and keys are full pills. */
public object Radius {
    public val card: Dp = 12.dp
    public val panel: Dp = 20.dp
}

/** Durations (ms) and easings shared by every animated component: quick, and nothing pulses for decoration. */
public object Motion {
    public const val QUICK: Int = 150
    public const val BASE: Int = 220
    public const val SLOW: Int = 400
    /** Per-item entrance delay. */
    public const val STAGGER: Int = 50
    /** `ease-out-expo`. */
    public val Emphasized: CubicBezierEasing = CubicBezierEasing(0.19f, 1f, 0.22f, 1f)
    /** `ease-smooth`. */
    public val Standard: CubicBezierEasing = CubicBezierEasing(0.16f, 1f, 0.3f, 1f)
}

/** True when the system has animations off; entrances then land at once. */
@Composable
public fun rememberReduceMotion(): Boolean {
    val context = LocalContext.current
    return remember(context) {
        AndroidSettings.Global.getFloat(context.contentResolver, AndroidSettings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
    }
}

/**
 * Oubli desktop's themes (`ThemeName` in its `lib/theme.ts`): Light, Dark, Glass and System. System and Glass follow the
 * phone's dark mode.
 */
public enum class ThemeChoice(public val wire: String, public val label: String) {
    Light("light", "Light"),
    Dark("dark", "Dark"),
    Glass("glass", "Glass"),
    System("system", "System"),
    ;

    public companion object {
        public fun of(wire: String?): ThemeChoice = entries.firstOrNull { it.wire == wire } ?: System
    }
}

/**
 * Glass, as Oubli desktop's "GLASS THEME" in `src/index.css` paints it over a real material: colourless veils (white in
 * Light, black in Dark) over the phone's wallpaper and what is behind Oubli, which the window blurs (`Theme.Ren.Glass`),
 * with the same ink and the orange mark. Chrome takes `--ron-glass-chrome`, pages and cards `--ron-glass-content`, sheets and
 * menus `--ron-glass-popover`, wells and secondary keys `--ron-glass-fill`, active controls `--ron-glass-control`,
 * rules `--ron-glass-hairline`.
 */
public fun glassPalette(dark: Boolean): Palette {
    val base = if (dark) DarkPalette else LightPalette
    val chrome = if (dark) Color(0f, 0f, 0f, 0.16f) else Color(1f, 1f, 1f, 0.08f)
    val content = if (dark) Color(0f, 0f, 0f, 0.24f) else Color(1f, 1f, 1f, 0.2f)
    val popover = if (dark) Color(18 / 255f, 18 / 255f, 18 / 255f, 0.8f) else Color(252 / 255f, 252 / 255f, 252 / 255f, 0.78f)
    val fill = if (dark) Color(1f, 1f, 1f, 0.06f) else Color(0f, 0f, 0f, 0.045f)
    val hairline = if (dark) Color(1f, 1f, 1f, 0.09f) else Color(0f, 0f, 0f, 0.08f)
    val control = if (dark) Color(1f, 1f, 1f, 0.09f) else Color(1f, 1f, 1f, 0.5f)
    return base.copy(
        bg = content, chrome = chrome, raised = popover, key = fill, keyHi = control, tile = fill, high = control,
        rule = hairline, card = content, cardHi = control, field = fill, line = hairline, lineHi = hairline,
        track = fill, glass = chrome,
    )
}

/** Oubli's theme: Light or Dark, following the system unless [dark] says otherwise, and Glass's veils when [glass]. */
@Composable
public fun RenTheme(dark: Boolean = isSystemInDarkTheme(), glass: Boolean = false, content: @Composable () -> Unit) {
    val p = when {
        glass -> glassPalette(dark)
        dark -> DarkPalette
        else -> LightPalette
    }
    val scheme = (if (dark) darkColorScheme() else lightColorScheme()).copy(
        primary = p.accent, onPrimary = p.accentInk, primaryContainer = p.accentSoft, onPrimaryContainer = p.ink,
        secondary = p.ink, onSecondary = p.accentInk, tertiary = p.ok, onTertiary = p.accentInk,
        background = p.bg, onBackground = p.ink, surface = p.raised, onSurface = p.ink, surfaceVariant = p.tile,
        onSurfaceVariant = p.ink2, error = p.danger, onError = Color.White, outline = p.lineHi, outlineVariant = p.rule,
        surfaceContainerLowest = p.bg, surfaceContainerLow = p.card, surfaceContainer = p.raised,
        surfaceContainerHigh = p.tile, surfaceContainerHighest = p.high, scrim = Color(0x80101115),
    )
    val type = Typography(
        headlineSmall = Type.heading,
        titleLarge = Type.heading,
        titleMedium = Type.label,
        titleSmall = Type.caption,
        bodyLarge = Type.body,
        bodyMedium = Type.body,
        bodySmall = Type.caption.copy(fontWeight = FontWeight.Normal),
        labelLarge = Type.label,
        labelMedium = Type.caption,
        labelSmall = Type.caption,
    )
    CompositionLocalProvider(LocalPalette provides p) {
        MaterialTheme(colorScheme = scheme, typography = type, content = content)
    }
}
