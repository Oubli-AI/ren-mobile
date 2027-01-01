/*
 * Oubli's voice screen in the app (assets/ren/web/voice.html): Oubli desktop's own VoiceScreen, the design's screen,
 * unmodified in src/ren. The app sends what the session is doing (ui/VoiceScreenView.kt) once the page says it's ready,
 * and the voice's loudness as it changes; the page sends back every tap. A view the agent shows on God's Eye View opens
 * in the globe's drawer, as it does in the chat.
 */
import "../page.css"
import "@/index.css"
import "./voice.css"
import { StrictMode, useEffect, useSyncExternalStore } from "react"
import { createRoot } from "react-dom/client"
import { GlobeDrawer } from "@/components/agent-panel/GlobeDrawer"
import { VoiceScreen, type VoiceLine, type VoiceSaid } from "@/components/agent-panel/VoiceScreen"
import { globeViewFromToolPart } from "@/lib/globe"
import { useGlobeDrawerStore } from "@/stores/globeDrawerStore"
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
  /** The last God's Eye View call the agent made, with its result (voice/StrandsAgent.kt). */
  globe: { id: string; name: string; input: unknown; status: string; content: unknown } | null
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

const none = { label: "", disabled: true, onClick: () => {} }

function RenVoice() {
  const shown = useSyncExternalStore(subscribe, () => current)
  const globe = shown?.globe ?? null
  useEffect(() => {
    if (globe === null) return
    const view = globeViewFromToolPart({ kind: "tool", key: globe.id, id: globe.id, name: globe.name, path: [], input: globe.input,
      progress: [], status: globe.status, output: globe.content, finished: true })
    if (view?.shown) useGlobeDrawerStore.getState().show(view)
  }, [globe?.id])
  if (shown === null) return null
  const card = shown.card
  return (
    <VoiceScreen
      look={shown.look}
      word={shown.word}
      mic={shown.mic}
      onMic={() => window.RenVoice?.postMessage(JSON.stringify({ type: "mic" }))}
      end={{ ...shown.end, onClick: () => window.RenVoice?.postMessage(JSON.stringify({ type: "end" })) }}
      said={shown.said}
      lines={shown.lines}
      level={() => loudness}
      card={card && {
        id: card.id,
        action: card.action,
        details: card.details,
        done: { yes: "Approved", no: "Not approved" },
        decide: (yes) => window.RenVoice?.postMessage(JSON.stringify({ type: "answer", id: card.id, yes, always: false })),
        always: card.always ? () => window.RenVoice?.postMessage(JSON.stringify({ type: "answer", id: card.id, yes: true, always: true })) : undefined,
      }}
      aside={shown.aside ?? undefined}
      offer={shown.offer === null ? null : { label: shown.offer, onClick: () => window.RenVoice?.postMessage(JSON.stringify({ type: "offer" })) }}
      tools={{ screen: none, camera: none, page: none, voice: none }}
      onSend={shown.typing ? (text) => {
        window.RenVoice?.postMessage(JSON.stringify({ type: "send", text }))
        return true
      } : undefined}
      more={shown.more.length > 0 && (
        <div className="ren-voice-more">
          {shown.more.map((it) => <button key={it.id} type="button" onClick={() => window.RenVoice?.postMessage(JSON.stringify({ type: "more", id: it.id }))}>{it.label}</button>)}
        </div>
      )}
    />
  )
}

const root = document.getElementById("root")
if (root === null) throw new Error("The voice page has no root element.")

// Where the globe's MCP App runs, as the other pages have it from the app (host.ts).
Object.assign(window, { electron: { mcpApps: { sandboxOrigin: () => Promise.resolve("https://sandbox.androidplatform.net") } } })

createRoot(root).render(
  <StrictMode>
    <RenVoice />
    <GlobeDrawer placement="bottom" />
  </StrictMode>,
)
window.RenVoice?.postMessage(JSON.stringify({ type: "ready" }))
