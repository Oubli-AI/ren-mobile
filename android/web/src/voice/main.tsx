/*
 * Oubli's voice screen in the app (assets/ren/web/voice.html): Oubli desktop's own VoiceScreen, the design's screen,
 * unmodified in src/ren. The app sends what the session is doing (ui/VoiceScreenView.kt) once the page says it's ready,
 * and the voice's loudness as it changes; the page sends back every tap.
 */
import "../page.css"
import "@/index.css"
import "./voice.css"
import { StrictMode, useSyncExternalStore } from "react"
import { createRoot } from "react-dom/client"
import { VoiceScreen, type VoiceLine, type VoiceSaid } from "@/components/agent-panel/VoiceScreen"
import type { PanelLook, PanelMic } from "@/components/agent-panel/voice-screen/js/panel.js"

/** What the screen shows, as the app sends it. */
interface Shown {
  look: PanelLook
  word: string
  mic: PanelMic
  end: { label: string; disabled: boolean }
  said: VoiceSaid | null
  lines: VoiceLine[]
  card: { id: string; action: string; details: string; always: boolean } | null
  aside: string | null
  offer: string | null
  typing: boolean
  more: { id: string; label: string }[]
}

declare global {
  interface Window {
    renVoice?: { show: (shown: Shown) => void; level: (level: number) => void }
    /** The app's web message listener (WebViewCompat.addWebMessageListener). */
    RenVoice?: { postMessage: (message: string) => void }
  }
}

let current: Shown | null = null
let loudness = 0
const listeners = new Set<() => void>()
window.renVoice = {
  show(shown) {
    current = shown
    listeners.forEach((changed) => changed())
  },
  level(level) {
    loudness = level
  },
}

function subscribe(changed: () => void) {
  listeners.add(changed)
  return () => {
    listeners.delete(changed)
  }
}

function tell(type: string, fields: Record<string, string | boolean> = {}) {
  window.RenVoice?.postMessage(JSON.stringify({ ...fields, type }))
}

const none = { label: "", disabled: true, onClick: () => {} }

function RenVoice() {
  const shown = useSyncExternalStore(subscribe, () => current)
  if (shown === null) return null
  const card = shown.card
  return (
    <VoiceScreen
      look={shown.look}
      word={shown.word}
      mic={shown.mic}
      onMic={() => tell("mic")}
      end={{ ...shown.end, onClick: () => tell("end") }}
      said={shown.said}
      lines={shown.lines}
      level={() => loudness}
      card={card && {
        id: card.id,
        action: card.action,
        details: card.details,
        done: { yes: "Approved", no: "Not approved" },
        decide: (yes) => tell("answer", { id: card.id, yes, always: false }),
        always: card.always ? () => tell("answer", { id: card.id, yes: true, always: true }) : undefined,
      }}
      aside={shown.aside ?? undefined}
      offer={shown.offer === null ? null : { label: shown.offer, onClick: () => tell("offer") }}
      tools={{ screen: none, camera: none, page: none, voice: none }}
      onSend={shown.typing ? (text) => {
        tell("send", { text })
        return true
      } : undefined}
      more={shown.more.length > 0 && (
        <div className="ren-voice-more">
          {shown.more.map((it) => <button key={it.id} type="button" onClick={() => tell("more", { id: it.id })}>{it.label}</button>)}
        </div>
      )}
    />
  )
}

const root = document.getElementById("root")
if (root === null) throw new Error("The voice page has no root element.")

createRoot(root).render(
  <StrictMode>
    <RenVoice />
  </StrictMode>,
)
tell("ready")
