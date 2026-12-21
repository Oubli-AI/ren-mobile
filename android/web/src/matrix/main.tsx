/*
 * Oubli's face while the user talks to the ElevenLabs voice agent (assets/ren/web/matrix/ in the app): ElevenLabs UI's
 * Matrix, unmodified in src/elevenlabs, driven only through its own props. The app sends what it shows
 * (voice/AgentMatrix.kt, `MatrixShow.payload`) once the page says it's ready: one of the Matrix's presets, a digit, a
 * still pattern, or its VU meter with the agent's audio as levels.
 */
import { applyTheme } from "../theme"
import "../page.css"
import "@/index.css"
import "./matrix.css"
import { StrictMode, useSyncExternalStore } from "react"
import { createRoot } from "react-dom/client"
import { Matrix, chevronLeft, chevronRight, digits, loader, pulse, snake, wave, type Frame } from "@/components/ui/matrix"

type Preset = "vu" | "loader" | "pulse" | "wave" | "snake" | "chevron_left" | "chevron_right" | "digit" | "pattern"

/** What the Matrix shows, as the app sends it. */
interface Show {
  preset: Preset
  digit: number | null
  pattern: Frame | null
  levels: number[]
  brightness: number | null
  fps: number | null
  loop: boolean | null
}

declare global {
  interface Window {
    renMatrix?: { show: (show: Show) => void }
    /** The app's web message listener (WebViewCompat.addWebMessageListener). */
    RenMatrix?: { postMessage: (message: string) => void }
  }
}

let current: Show | null = null
const listeners = new Set<() => void>()
window.renMatrix = {
  show(show) {
    current = show
    listeners.forEach((changed) => changed())
  },
}

function subscribe(changed: () => void) {
  listeners.add(changed)
  return () => {
    listeners.delete(changed)
  }
}

/** The Matrix's own animations, which it plays at `fps` (12 unless the agent names one). */
const ANIMATIONS: Partial<Record<Preset, Frame[]>> = { loader, pulse, wave, snake }

/** The still frame a preset names, if it is one. */
function still(show: Show): Frame | undefined {
  switch (show.preset) {
    case "chevron_left":
      return chevronLeft
    case "chevron_right":
      return chevronRight
    case "digit":
      return show.digit === null ? undefined : digits[show.digit]
    case "pattern":
      return show.pattern ?? undefined
    default:
      return undefined
  }
}

function RenMatrix() {
  const show = useSyncExternalStore(subscribe, () => current)
  if (show === null) return null
  const frames = ANIMATIONS[show.preset]
  const pattern = still(show)
  return (
    <main className="ren-matrix">
      <Matrix
        // The presets are 7 by 7 and `vu` draws 7 rows; a digit is 7 by 5.
        rows={7}
        cols={show.preset === "digit" ? 5 : 7}
        size={16}
        gap={6}
        mode={show.preset === "vu" ? "vu" : "default"}
        levels={show.levels}
        {...(frames === undefined ? {} : { frames })}
        {...(pattern === undefined ? {} : { pattern })}
        {...(show.fps === null ? {} : { fps: show.fps })}
        {...(show.loop === null ? {} : { loop: show.loop })}
        {...(show.brightness === null ? {} : { brightness: show.brightness })}
        ariaLabel="Oubli"
        className="text-volt-600 dark:text-volt-400"
      />
    </main>
  )
}

applyTheme()

const root = document.getElementById("root")
if (root === null) throw new Error("The matrix page has no root element.")

createRoot(root).render(
  <StrictMode>
    <RenMatrix />
  </StrictMode>,
)
window.RenMatrix?.postMessage(JSON.stringify({ type: "ready" }))
