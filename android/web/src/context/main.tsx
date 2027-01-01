/*
 * Oubli desktop's Context widget on the phone: its orb and panel (InterestsWidget) and what feeds its Context Agent
 * (ContextBridge), unmodified, on a page the app lays over the browser. As on the desktop the agent learns from the
 * pages and searches the user visits, here the phone's browser (`visit`, `search`), and from the phone itself: chats
 * with Oubli there (`chat`), every notification another app posts (`notification`, the Context Agent's [notification]
 * turn), and the apps the user used, their calls and texts and what Oubli did there (`phone`, its [phone] turn). What the
 * user adds to Oubli's context from the browser (`context-add`) is saved as Oubli desktop's context menu saves it.
 *
 * It shows only for a signed-in Oubli account that finished the interview, on either device: the same account, context,
 * interview and interest graph as Oubli desktop's. The page tells the app what to make room for (`layout`): nothing, the
 * orb, the orb with its notices (and their stack's `height`), or the open panel, which the dream's review takes too:
 * Oubli desktop's DreamReview over the whole screen, each page as it reads now and as the dream would write it.
 */
import { AppMessage, reportAccount } from "../host"
import { applyTheme } from "../theme"
import "../page.css"
import "@/index.css"
import "../phone.css"
import "./context.css"
import { StrictMode, useEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import { ContextBridge } from "@/components/interests/ContextBridge"
import { InterestsWidget } from "@/components/interests/InterestsWidget"
import { AgentUiProvider, useAgentUi } from "@/context/AgentUiContext"
import { runNotifications } from "@/lib/context-api"
import { useAuthStore } from "@/stores/authStore"
import { useContextAgentStore } from "@/stores/contextAgentStore"
import { useInterestsStore } from "@/stores/interestsStore"
import { useOnboardingStore } from "@/stores/onboardingStore"
import { useAccountProfileReady, useAccountProfileSync } from "@/stores/accountProfileStore"
import { DreamReview } from "@/components/interests/DreamReview"

applyTheme()

reportAccount()

window.RenHost?.addEventListener("message", ({ data }) => {
  const message = AppMessage.parse(JSON.parse(data))
  const store = useContextAgentStore.getState()
  if (message.type === "visit") store.observeVisit(message.url, message.title)
  else if (message.type === "search") store.observeSearch(message.query)
  else if (message.type === "chat") store.observeChat(message.channel, message.user, message.assistant)
  else if (message.type === "notification") void store.alertNotification(message.notification)
  else if (message.type === "phone") void store.reportPhone(message.activity)
  else if (message.type === "context-add") {
    // As ContextBridge's onContextAdd: the widget opens on its Context tab, where the item lands.
    const { payload } = message
    useInterestsStore.getState().setExpanded(true)
    store.setTab("context")
    if (payload.kind === "screenshot") {
      void fetch(payload.text).then((response) => response.blob()).then((blob) => store.uploadContext({
        kind: "screenshot", blob, name: `screenshot-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.png`,
        title: payload.title ? `Screenshot: ${payload.title}` : "Screenshot", source: payload.url,
      }))
    } else {
      void store.addContext({ kind: payload.kind, title: payload.title, url: payload.url, text: payload.text })
    }
  }
  else if (message.type === "close") {
    useInterestsStore.getState().setExpanded(false)
    store.setReviewingDream(false)
  }
  else if (message.type === "sign-out") void useAuthStore.getState().logout()
})

/**
 * What the widget opens in Oubli (Ask Oubli on saved context, a suggested agent) goes to the app's agent panel: the
 * attachments as cards in its composer, a prompt sent with them. Oubli desktop's own panel reads the same queues.
 */
function AskRenBridge() {
  const { agentPanelQueuedPrompts, agentPanelQueuedAttachments, consumeAgentPanelPrompt, consumeAgentPanelAttachments } = useAgentUi()
  useEffect(() => {
    if (!agentPanelQueuedPrompts.length && !agentPanelQueuedAttachments.length) return
    window.RenHost?.postMessage(JSON.stringify({ type: "ask", text: consumeAgentPanelPrompt() ?? "", attachments: consumeAgentPanelAttachments() }))
  }, [agentPanelQueuedPrompts, agentPanelQueuedAttachments, consumeAgentPanelPrompt, consumeAgentPanelAttachments])
  return null
}

function Widget() {
  const signedIn = useAuthStore((state) => state.isAuthenticated && state.user !== null)
  const surveyComplete = useOnboardingStore((state) => state.isComplete)
  const expanded = useInterestsStore((state) => state.isExpanded)
  const notice = useContextAgentStore((state) => runNotifications(state.runs).length > 0 || state.dream !== null)
  const dream = useContextAgentStore((state) => state.dream)
  const reviewing = useContextAgentStore((state) => state.dream !== null && state.reviewingDream)
  // The interview and interest graph follow the account, so an interview taken on the desktop counts here.
  useAccountProfileSync()
  const profileReady = useAccountProfileReady()
  const ready = signedIn && surveyComplete && profileReady
  const layout = !ready ? "none" : expanded || reviewing ? "panel" : notice ? "notice" : "orb"
  const [height, setHeight] = useState(0)
  useEffect(() => {
    const stack = document.querySelector("[data-testid='context-notices']")
    if (layout !== "notice" || stack === null) return
    const observer = new ResizeObserver(() => setHeight(Math.ceil(stack.getBoundingClientRect().height)))
    observer.observe(stack)
    return () => observer.disconnect()
  }, [layout])
  useEffect(() => window.RenHost?.postMessage(JSON.stringify({ type: "layout", layout, height })), [layout, height])
  if (!ready) return null
  // Oubli desktop's BrowserLayout gives the widget the agent UI's context: a finished run's Review opens the panel.
  return (
    <AgentUiProvider>
      <ContextBridge />
      <AskRenBridge />
      <InterestsWidget />
      {reviewing && dream && (
        <div className="fixed inset-3 z-50 flex flex-col rounded-xl border border-surface-200 bg-surface-0 p-3 text-ink shadow-float dark:border-surface-800 dark:bg-surface-900 dark:text-ink-inverse">
          <p className="text-[13px] font-semibold">Check what Oubli wants to remember</p>
          <DreamReview key={dream.version} dream={dream} />
        </div>
      )}
    </AgentUiProvider>
  )
}

const root = document.getElementById("root")
if (root === null) throw new Error("The page has no root element.")

createRoot(root).render(
  <StrictMode>
    <Widget />
  </StrictMode>,
)
