import { useSyncExternalStore } from "react"
import { parseAttachmentBlock, type PromptAttachment } from "@/lib/prompt-attachments"

/* The chat as the app sends it (ui/ChatView.kt, `ChatPage.payload`), and what the page tells the app back. */
export type ToolState = "running" | "done" | "failed"

/** A search tool's kind (core/Search.kt `SearchKind.wire`), or "tool" for every other tool. */
export type StepKind = "web" | "news" | "images" | "videos" | "places" | "context" | "answers" | "tool"

/** A result that opens a page or a map: its badge reads [name]. */
export type Link = { title: string; url: string; name: string }

/** An image result; [n] is its number in the step, which the app opens full size. */
export type Picture = { n: number; title: string; thumbnail: string }

export type Video = { title: string; url: string; thumbnail: string | null; duration: string | null }

/** One tool call; [links], [pictures] and [videos] hold what a search found; [input] (JSON) and [output] are the call's own. */
export type Step = {
  id: string
  name?: string | undefined
  kind: StepKind
  label: string
  detail: string | null
  input: string | null
  output: string | null
  state: ToolState
  links: Link[]
  pictures: Picture[]
  videos: Video[]
}

/** One of a provider's own server-side tool calls (strands_xai `serverToolCalls`). */
export type ServerToolCall = { id: string; name: string; arguments: string }

/** A Strands citation that points at the web: its `title` and `location.web.url`. */
export type WebCitation = { title: string | null; url: string }

/** A model call's Strands citations and server-side tool calls, for AI Elements' Chain of Thought. */
export type ChainPart = { type: "chain"; id: string; serverToolCalls: ServerToolCall[]; citations: WebCitation[] }

export type TextPart = { type: "text"; id: string; text: string }

export type Part = TextPart | ({ type: "tool" } & Step) | ChainPart

export type Reasoning = { text: string; streaming: boolean; seconds: number | null }

export type Message =
  | { from: "user"; id: string; text: string }
  | { from: "app"; id: string; text: string }
  | { from: "assistant"; id: string; reasoning: Reasoning | null; parts: Part[] }

export type ChatModel = {
  messages: Message[]
  /** The user's message is in and nothing of the reply has arrived yet. */
  working: boolean
  error: string | null
}

/** What the page asks of the app. Links open through the WebView's own navigation. */
export type Intent = { type: "ready" } | { type: "image"; step: string; n: number }

declare global {
  interface Window {
    renChat?: { show: (model: ChatModel) => void }
    /** The app's web message listener (WebViewCompat.addWebMessageListener). */
    RenChat?: { postMessage: (message: string) => void }
  }
}

const EMPTY: ChatModel = { messages: [], working: false, error: null }
let current = EMPTY
const listeners = new Set<() => void>()

window.renChat = {
  show(model) {
    current = model
    listeners.forEach((changed) => changed())
  },
}

export function useChat(): ChatModel {
  return useSyncExternalStore(
    (changed) => {
      listeners.add(changed)
      return () => listeners.delete(changed)
    },
    () => current
  )
}

export function tell(intent: Intent) {
  window.RenChat?.postMessage(JSON.stringify(intent))
}

/** Every attachment block Oubli's `attachmentBlock` writes, wherever it sits in a message (a closing tag inside one is escaped). */
const BLOCKS = /<attachment(?:\s+[a-z]+="[^"]*")*>\n[\s\S]*?\n<\/attachment>/g

/**
 * A user message as the composer sent it (core/PromptAttachments.kt): what the user typed, then one block per pasted
 * or opened attachment. The bubble shows the typed text and the attachments as Oubli's cards.
 */
export function splitAttachments(text: string): { text: string; attachments: PromptAttachment[] } {
  const attachments: PromptAttachment[] = []
  const typed = text.replace(BLOCKS, (block) => {
    const attachment = parseAttachmentBlock(block)
    if (attachment === null) return block
    attachments.push(attachment)
    return ""
  })
  return { text: typed.trim(), attachments }
}
