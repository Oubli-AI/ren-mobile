# Oubli mobile: Oubli Editorial

Oubli mobile follows Oubli desktop's design system as its Electron code implements it. The truth is Oubli desktop's
`DESIGN.md`, `tailwind.config.ts`, `src/index.css` and `docs/brand.md` (`Oubli-AI/ren`); this page records how the
phone carries it. The Compose tokens are in `android/app/src/main/java/com/hiron/ren/ui/Theme.kt`; the resources that
can't use Compose (the window, notifications, widgets) hold the same values in `res/values/colors.xml`; the bundled
pages use Oubli desktop's own Tailwind config (`android/web/src/ren/tailwind.config.ts`).

## The rules

1. **One orange mark per view.** The wordmark's I, a caret, the page's loading line, the active edge, a status dot,
   the stop that ends a heading. Never a button fill, a wash or a glow. In Compose it is `Palette.mark`.
2. **Ink does the work.** The main action is flat ink on paper, bone on obsidian (`Palette.accent` with
   `Palette.accentInk` on it). Links are ink, underlined.
3. **Flat sheets.** No shadows, gradients or glass ornament; a hairline or a fill separates.
4. **Type carries it.** Clash Display at 400 and 500, never bold; Switzer for everything read; Fragment Mono only for
   small labels and figures; Panchang only for the wordmark.

## Colour

| Role | Light | Dark | `Palette` |
|---|---|---|---|
| The mark (orange) | `#F05206` | `#FF832B` | `mark`, `info` |
| Main action fill | `#111114` | `#F5F3EF` | `accent` |
| Main action, pressed | `#2E313B` | `#FFFFFF` | `accentHi` |
| Text on the main action | `#FAF9F7` | `#101115` | `accentInk` |
| Ink | `#111114` | `#F5F3EF` | `ink` |
| Ink, secondary | `#4C4A47` | `#B6B4AF` | `ink2` |
| Ink, muted | `#76736E` | `#81807C` | `muted` |
| Paper | `#FAF9F7` | `#101115` | `bg` |
| Browser chrome | `#EFECE7` | `#090A0D` | `chrome` |
| Cards and fields | `#F4F2EE` | `#16181E` | `card`, `field` |
| Secondary keys | `#EAE7E1`, pressed `#DCD8D0` | `#1E2028`, pressed `#2E313B` | `key`, `keyHi` |
| Hairlines | `#DCD8D0`, strong `#C4BEB4` | `#232630`, strong `#2E313B` | `line`, `lineHi` |
| Success, signal, danger | `#1EB96B`, `#D99B08`, `#E6323C` | `#26D07C`, `#F5B71B`, `#F5555D` | `ok`, `amb`, `danger` |

Light and Dark follow the phone; Glass is Oubli desktop's third theme (Settings › Browser › Theme).

## Type

- **Clash Display** (400, 500) for display: one heading per view, in sentence case, 42sp for the hero line.
- **Switzer** (400, 500, 600) for all interface text: 15sp body and labels, 13sp secondary lines.
- **Fragment Mono** (400) for code, figures and tag labels (capitals, tracked wide, the one uppercase style).
- **Panchang** (300) for the wordmark only.

The files are in `res/font/` (sources, hashes and licences in `android/FONTS.txt`); the bundled pages load the same
files through `/res/font/` (`android/web/src/page.css`).

## Shape and motion

- Corners: 10dp controls, 12dp cards, 20dp panels and sheets; chips and the main action are pills.
- Nothing pulses for decoration. Agent activity is shimmering text ("Oubli is working"), not a spinner.
- Motion is quick: 150, 220 and 400 ms on `ease-out-expo` and `ease-smooth`; with animations off in the system,
  entrances land at once. On the pages, what is handed over lifts off and what arrives settles (`.oubli-forget`,
  `.oubli-settle` in Oubli desktop's `index.css`).

## Brand

- The logo is the name: **OUBLI** in Panchang 300, tracked wide, the I in orange. Its outlines are
  `oubli-logotype.json`, copied from Oubli desktop's `src/components/brand/logotype.ts`. The monogram is the O beside
  the orange I. `android/tools/build_icon.py` generates the launcher icon (the monogram on an obsidian tile), the
  themed icon, the notification icon, the widgets' mark and the wordmark drawables from it; in Compose they are
  `OubliWordmark` and `OubliMonogram` (`ui/Chrome.kt`).
- An eyebrow is a tag label after a short hairline.
- The opening is Oubli desktop's own (`OpeningSequence`, "The Forgetting"), mounted from `web/src/destinations`.
- There is no robot (owner, 2026-12-03).
