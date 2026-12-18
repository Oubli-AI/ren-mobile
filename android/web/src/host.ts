/*
 * What Electron supplies to ren's pages on the desktop, supplied by the app on the phone.
 *
 * ren desktop reaches its backend on loopback. The phone reaches the same backend on the workspace VM, behind a token
 * the app holds: the page asks for it through the RenHost web message listener (browser/Browser.kt, which answers only
 * the app's bundled pages) and adds it to its requests to that backend as X-Ren-Token, which leaves Authorization to
 * ren's own code (a ren account's session). The same listener carries the
 * favorite links, which the app keeps for its home page and Discover alike.
 */
import { API_BASE_URL } from "@/lib/api-base"
import { APPLICATIONS_CHANGED, type PhoneAction, type PhoneActivity, type PhoneApp, type PhoneCall, type PhoneNotification, type PhoneSms } from "@/lib/context-api"
import type { ContextAddPayload } from "@/pages/types/electron"
import type { PromptAttachment } from "@/lib/prompt-attachments"
import { THEME_OPTIONS, type ThemeName } from "@/lib/theme"
import { useAuthStore } from "@/stores/authStore"
import type { Favorite } from "@/stores/favoritesStore"
import { useOnboardingStore } from "@/stores/onboardingStore"

/** The voice Ren speaks in, chosen in Vibe and kept by the app. */
export interface RenVoice { provider: "gemini" | "elevenlabs"; id: string; name: string }

/** What the app answers: `{"type":"token","token":…}`, `{"type":"favorites","favorites":[…]}` or `{"type":"theme","theme":…}`. */
type Answer =
  | { type: "token"; token: string }
  | { type: "vibe"; user: string; voice: RenVoice | null }
  | { type: "favorites"; favorites: Favorite[] }
  | { type: "theme"; theme: ThemeName }
  | { type: "oauth-redirect"; url: string }
  | { type: "contact"; name: string; tel: string }

/**
 * What the app tells the Context widget's page unasked: a page the phone's browser loaded, a search there, a chat
 * with Ren on the phone, a notification another app posted, what happened on the phone since the last report, and the
 * panel's Back and Settings' Sign out, and what the user added to Ren's context from the browser (a selection, a link, an
 * image, a video, or a screenshot of the page, which comes as a data URL in `text`), as ren desktop's context menu does.
 */
export type AppEvent =
  | { type: "visit"; url: string; title: string }
  | { type: "search"; query: string }
  | { type: "chat"; channel: string; user: string; assistant: string }
  | { type: "notification"; notification: PhoneNotification }
  | { type: "phone"; activity: PhoneActivity }
  | { type: "context-add"; payload: ContextAddPayload }
  | { type: "close" }
  | { type: "sign-out" }

const waiting = new Map<Answer["type"], (answer: Answer) => void>()

function isFavorite(value: unknown): value is Favorite {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "title" in value &&
    typeof value.title === "string" &&
    "url" in value &&
    typeof value.url === "string"
  )
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : null
}

function phoneApp(value: unknown): PhoneApp[] {
  const app = record(value)
  return app !== null && typeof app["name"] === "string" && typeof app["minutes"] === "number"
    ? [{ name: app["name"], minutes: app["minutes"] }]
    : []
}

function phoneAction(value: unknown): PhoneAction[] {
  const action = record(value)
  return action !== null && typeof action["text"] === "string" && typeof action["at"] === "number"
    ? [{ text: action["text"], at: action["at"] }]
    : []
}

function text(value: Record<string, unknown>, key: string): string {
  const field = value[key]
  return typeof field === "string" ? field : ""
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function phoneCall(value: unknown): PhoneCall[] {
  const call = record(value)
  const seconds = call?.["seconds"]
  return call !== null && typeof seconds === "number"
    ? [{ kind: text(call, "kind"), number: text(call, "number"), name: text(call, "name") || null, seconds, at: text(call, "at") }]
    : []
}

function phoneSms(value: unknown): PhoneSms[] {
  const sms = record(value)
  return sms === null ? [] : [{
    from: text(sms, "from"), number: text(sms, "number"), contact: text(sms, "contact") || null, text: text(sms, "text"),
    at: text(sms, "at"), unread: sms["unread"] === true,
  }]
}

function phoneNotification(value: unknown): PhoneNotification | null {
  const note = record(value)
  if (note === null || !text(note, "key")) return null
  return {
    key: text(note, "key"), app: text(note, "app"), package: text(note, "package"), title: text(note, "title"),
    text: text(note, "text"), at: text(note, "at"), can_reply: note["can_reply"] === true, category: text(note, "category") || null,
    messages: list(note["messages"]).flatMap((entry) => {
      const message = record(entry)
      return message === null ? [] : [{ from: text(message, "from"), text: text(message, "text"), at: text(message, "at") }]
    }),
  }
}

function eventOf(data: string): AppEvent | null {
  const message = record(JSON.parse(data))
  if (message === null) return null
  if (message["type"] === "visit" && typeof message["url"] === "string" && typeof message["title"] === "string") {
    return { type: "visit", url: message["url"], title: message["title"] }
  }
  if (message["type"] === "search" && typeof message["query"] === "string") return { type: "search", query: message["query"] }
  if (message["type"] === "chat") {
    return { type: "chat", channel: text(message, "channel"), user: text(message, "user"), assistant: text(message, "assistant") }
  }
  const notification = message["type"] === "notification" ? phoneNotification(message["notification"]) : null
  if (notification !== null) return { type: "notification", notification }
  const activity = record(message["activity"])
  if (
    message["type"] === "phone" &&
    activity !== null &&
    typeof activity["since"] === "number" &&
    typeof activity["until"] === "number" &&
    Array.isArray(activity["apps"]) &&
    Array.isArray(activity["actions"])
  ) {
    const apps: unknown[] = activity["apps"]
    const actions: unknown[] = activity["actions"]
    return {
      type: "phone",
      activity: {
        since: activity["since"],
        until: activity["until"],
        apps: apps.flatMap(phoneApp),
        actions: actions.flatMap(phoneAction),
        calls: list(activity["calls"]).flatMap(phoneCall),
        sms: list(activity["sms"]).flatMap(phoneSms),
      },
    }
  }
  const add = message["type"] === "context-add" ? record(message["payload"]) : null
  if (add !== null) {
    const kind = add["kind"]
    if (kind === "selection" || kind === "link" || kind === "image" || kind === "video" || kind === "screenshot") {
      return { type: "context-add", payload: { kind, title: text(add, "title"), url: text(add, "url"), text: text(add, "text") } }
    }
  }
  if (message["type"] === "close" || message["type"] === "sign-out") return { type: message["type"] }
  return null
}

let listener: ((event: AppEvent) => void) | null = null

/** Hears what the app tells the page unasked. */
export function onApp(handler: (event: AppEvent) => void) {
  listener = handler
}

/** Tells the app something about the page (`type` names what), for the pages that report to it. */
export function tell(type: string, fields: Record<string, string | number | boolean>) {
  host?.postMessage(JSON.stringify({ ...fields, type }))
}

function answerOf(data: string): Answer | null {
  const message: unknown = JSON.parse(data)
  if (typeof message !== "object" || message === null || !("type" in message)) return null
  if (message.type === "token" && "token" in message && typeof message.token === "string") return { type: "token", token: message.token }
  if (message.type === "favorites" && "favorites" in message && Array.isArray(message.favorites)) {
    const favorites: unknown[] = message.favorites
    return { type: "favorites", favorites: favorites.filter(isFavorite) }
  }
  if (message.type === "vibe" && "user" in message && typeof message.user === "string") {
    const voice = "voice" in message ? record(message.voice) : null
    const provider = voice?.["provider"]
    return {
      type: "vibe",
      user: message.user,
      voice: voice !== null && (provider === "gemini" || provider === "elevenlabs") ? { provider, id: text(voice, "id"), name: text(voice, "name") } : null,
    }
  }
  if (message.type === "oauth-redirect" && "url" in message && typeof message.url === "string") return { type: "oauth-redirect", url: message.url }
  if (message.type === "contact" && "name" in message && typeof message.name === "string" && "tel" in message && typeof message.tel === "string") {
    return { type: "contact", name: message.name, tel: message.tel }
  }
  if (message.type === "theme" && "theme" in message) {
    const theme = THEME_OPTIONS.find((it) => it.id === message.theme)
    if (theme !== undefined) return { type: "theme", theme: theme.id }
  }
  return null
}

let oauthCallback: ((url: string) => void) | null = null

/** Hears the provider's redirect from the app's loopback listener, for ren's social sign-in (`src/oauth.ts`). */
export function onOAuthCallback(handler: (url: string) => void) {
  oauthCallback = handler
}

function oauthCallbackOf(data: string): string | null {
  const message = record(JSON.parse(data))
  return message !== null && message["type"] === "oauth-callback" && typeof message["url"] === "string" ? message["url"] : null
}

/** The phone's address for one of ren's: `ron://search?…` is `ren://search?…`. */
export function phoneAddress(url: string): string {
  return url.startsWith("ron://") ? `ren://${url.slice("ron://".length)}` : url
}

/**
 * The ElevenLabs agents' `browser_*` client tools in ren's pages, which Electron answers on the desktop
 * (`window.electron.agentBrowser`): the app answers them with the phone's own browser tools (`browser-tool`), the ones
 * its native ElevenLabs agents and the hub use.
 */
const browserCalls = new Map<string, { resolve: (text: string) => void; reject: (error: Error) => void }>()

function browserAnswer(data: string): boolean {
  const message = record(JSON.parse(data))
  if (message === null || message["type"] !== "browser-tool") return false
  const id = text(message, "id")
  const call = browserCalls.get(id)
  browserCalls.delete(id)
  if (typeof message["error"] === "string") call?.reject(new Error(message["error"]))
  else call?.resolve(text(message, "text"))
  return true
}

const host = window.RenHost
if (host !== undefined) {
  Object.assign(window, {
    electron: {
      agentBrowser: {
        run: (name: string, parameters: unknown) => new Promise<string>((resolve, reject) => {
          const id = crypto.randomUUID()
          const given = record(parameters) ?? {}
          const url = given["url"]
          browserCalls.set(id, { resolve, reject })
          host.postMessage(JSON.stringify({ type: "browser-tool", id, name, parameters: typeof url === "string" ? { ...given, url: phoneAddress(url) } : given }))
        }),
      },
      // A voice conversation in the page holds the phone's microphone and keeps the tab running, as Electron keeps
      // the computer awake for it.
      voiceAwake: (on: boolean) => host.postMessage(JSON.stringify({ type: "voice-awake", on })),
      mcpApps: {
        sandboxOrigin: () => Promise.resolve("https://sandbox.androidplatform.net"),
      },
    },
  })
  // The Contact Picker API's `select` (https://developer.mozilla.org/en-US/docs/Web/API/ContactsManager/select), which
  // Android's WebView has no picker for (Chromium's `ContactsPicker` opens one only where Chrome set its delegate): the
  // app opens the phone's own picker and answers with the person picked.
  Object.defineProperty(navigator, "contacts", {
    value: {
      select: async () => {
        const answer = await ask("contact")
        return answer?.type === "contact" && answer.name ? [{ name: [answer.name], tel: [answer.tel] }] : []
      },
    },
  })
  host.onmessage = (event) => {
    if (typeof event.data !== "string") {
      screenFrame(event.data)
      return
    }
    if (screenMessage(event.data) || browserAnswer(event.data)) return
    const callback = oauthCallbackOf(event.data)
    if (callback !== null) {
      oauthCallback?.(callback)
      return
    }
    const happened = eventOf(event.data)
    if (happened !== null) {
      listener?.(happened)
      return
    }
    const answer = answerOf(event.data)
    if (answer === null) return
    waiting.get(answer.type)?.(answer)
    waiting.delete(answer.type)
  }
}

/**
 * `getDisplayMedia` for ren's code on the phone, where Android's WebView has none: ren's screen recording (the Context
 * widget), Teach Ren and the voice agent's screen share. The app asks Android for the screen (`screen-start`), sends
 * each frame as a JPEG, and the page draws them on a canvas whose stream it returns. Stopping the track, or the page
 * going, tells the app to stop (`screen-stop`); the user stopping it from Android ends the track as a share ends.
 */
interface ScreenShare {
  canvas: HTMLCanvasElement
  fps: number
  stream: MediaStream | null
  resolve: (stream: MediaStream) => void
  reject: (error: DOMException) => void
  drawing: boolean
}

let share: ScreenShare | null = null

function frameRate(options: DisplayMediaStreamOptions | undefined): number {
  const video = options?.video
  if (typeof video !== "object") return 15
  const rate = video.frameRate
  if (typeof rate === "number") return rate
  return rate?.exact ?? rate?.ideal ?? rate?.max ?? 15
}

function endShare(ended: ScreenShare) {
  if (share === ended) share = null
  for (const track of ended.stream?.getTracks() ?? []) {
    if (track.readyState === "ended") continue
    track.dispatchEvent(new Event("ended"))
    MediaStreamTrack.prototype.stop.call(track)
  }
}

function screenFrame(data: ArrayBuffer | Blob | string) {
  const current = share
  if (current === null || current.stream === null || current.drawing) return
  const jpeg = typeof data === "string" ? Uint8Array.from(atob(data), (char) => char.charCodeAt(0)) : data
  current.drawing = true
  void createImageBitmap(new Blob([jpeg], { type: "image/jpeg" }))
    .then((bitmap) => {
      current.canvas.getContext("2d")?.drawImage(bitmap, 0, 0, current.canvas.width, current.canvas.height)
      bitmap.close()
    })
    .catch(() => undefined)
    .finally(() => { current.drawing = false })
}

/** Handles the app's `screen-*` messages; false for any other message. */
function screenMessage(data: string): boolean {
  const message = record(JSON.parse(data))
  const type = message?.["type"]
  if (message === null || typeof type !== "string" || !type.startsWith("screen-")) return false
  const current = share
  if (current === null) return true
  if (type === "screen-frame") {
    const jpeg = message["jpeg"]
    if (typeof jpeg === "string") screenFrame(jpeg)
  } else if (type === "screen-started" && current.stream === null) {
    current.canvas.width = Number(message["width"]) || 720
    current.canvas.height = Number(message["height"]) || 1280
    const stream = current.canvas.captureStream(current.fps)
    for (const track of stream.getTracks()) {
      track.stop = () => {
        if (share === current) {
          share = null
          tell("screen-stop", {})
        }
        MediaStreamTrack.prototype.stop.call(track)
      }
    }
    current.stream = stream
    current.resolve(stream)
  } else if (type === "screen-ended") {
    const reason = text(message, "reason")
    if (current.stream === null) {
      if (share === current) share = null
      current.reject(new DOMException(reason === "denied" ? "Permission denied" : reason, "NotAllowedError"))
    } else {
      endShare(current)
    }
  }
  return true
}

if (host !== undefined && navigator.mediaDevices !== undefined) {
  navigator.mediaDevices.getDisplayMedia = (options) => new Promise<MediaStream>((resolve, reject) => {
    const previous = share
    if (previous !== null) {
      share = null
      if (previous.stream === null) previous.reject(new DOMException("Another screen share started.", "AbortError"))
      else endShare(previous)
    }
    const fps = Math.min(30, Math.max(1, frameRate(options)))
    share = { canvas: document.createElement("canvas"), fps, stream: null, resolve, reject, drawing: false }
    host.postMessage(JSON.stringify({ type: "screen-start", fps }))
  })
  window.addEventListener("pagehide", () => {
    if (share === null) return
    share = null
    tell("screen-stop", {})
  })
}

/** Asks the app for one thing; null outside the app, which has nothing to give. */
function ask(type: Answer["type"]): Promise<Answer | null> {
  if (host === undefined) return Promise.resolve(null)
  return new Promise((resolve) => {
    waiting.set(type, resolve)
    host.postMessage(JSON.stringify({ type }))
  })
}

/** The favorite links the app keeps; null outside the app. */
export async function favorites(): Promise<Favorite[] | null> {
  const answer = await ask("favorites")
  return answer?.type === "favorites" ? answer.favorites : null
}

/** The theme chosen in the app's Settings (Light, Dark, Glass or System); null outside the app. */
export async function theme(): Promise<ThemeName | null> {
  const answer = await ask("theme")
  return answer?.type === "theme" ? answer.theme : null
}

/** The loopback address the app listens on for a social sign-in's redirect; null outside the app. */
export async function oauthRedirect(): Promise<string | null> {
  const answer = await ask("oauth-redirect")
  return answer?.type === "oauth-redirect" ? answer.url : null
}

/** Who Vibe's library belongs to (the app's install id, as the agents know the user) and Ren's voice; null outside the app. */
export async function vibe(): Promise<{ user: string; voice: RenVoice | null } | null> {
  const answer = await ask("vibe")
  return answer?.type === "vibe" ? { user: answer.user, voice: answer.voice } : null
}

/** Makes [voice] Ren's voice: the app keeps it for the agents' next conversation. */
export function setRenVoice(voice: RenVoice) {
  host?.postMessage(JSON.stringify({ type: "ren-voice", voice }))
}

/** Opens a social sign-in's provider page in the phone's browser. */
export function openOAuth(url: string) {
  host?.postMessage(JSON.stringify({ type: "oauth", url }))
}

/** Ask Ren from a page: the app opens its agent panel with [attachments] as cards in the composer and sends [text] when there is any. */
export function askRen(text: string, attachments: PromptAttachment[]) {
  host?.postMessage(JSON.stringify({ type: "ask", text, attachments }))
}

// A spreadsheet pinned in the page (`pinPage`) goes on the phone's home screen too: the app asks the launcher.
window.addEventListener(APPLICATIONS_CHANGED, (event) => {
  const pin: unknown = event instanceof CustomEvent ? event.detail : null
  if (typeof pin === "object" && pin !== null && "name" in pin && typeof pin.name === "string" && "location" in pin && typeof pin.location === "string") {
    tell("pin", { name: pin.name, location: pin.location })
  }
})

/** Gives the app the favorite links as the page left them. */
export function saveFavorites(list: Favorite[]) {
  host?.postMessage(JSON.stringify({ type: "favorites", favorites: list }))
}

/**
 * The app's token for the backend, asked for once; null outside the app, where there is none to add. The app also
 * keeps it as the cookie `ren_token` on the backend, for what can't carry a header: ren's WebSockets
 * (voice, Teach Ren, Live Music) and iframes (Build's live preview).
 */
const token = ask("token").then((answer) => (answer?.type === "token" ? answer.token : null))

const send = window.fetch.bind(window)

window.fetch = async (input, init) => {
  const request = new Request(input, init)
  if (new URL(request.url).origin !== API_BASE_URL) return send(request)
  const key = await token
  if (key !== null) request.headers.set("X-Ren-Token", key)
  return send(request)
}

/**
 * A file a page makes (a spreadsheet as Excel or CSV, a printed page, a chat) is a link with a `download` name on a
 * `blob:` or `data:` address, clicked by the page or the user. WebView's download listener gets the address without
 * that name, and the page lets go of a blob about a second after the click, before the user has said Save. So the page
 * reads the file at the click and gives the app its name and content, which the app offers to save (browser/Browser.kt).
 */
function saves(link: HTMLAnchorElement): boolean {
  if (host === undefined || link.download === "" || !/^(blob|data):/.test(link.href)) return false
  const name = link.download
  const reader = new FileReader()
  reader.onload = () => {
    if (typeof reader.result === "string") tell("download", { name, url: reader.result })
  }
  void send(link.href).then((file) => file.blob()).then((blob) => reader.readAsDataURL(blob))
  return true
}

document.addEventListener("click", (event) => {
  const link = event.target instanceof Element && event.target.closest("a")
  if (link instanceof HTMLAnchorElement && saves(link)) event.preventDefault()
}, true)

// The click of a link that is not in the document never reaches the document's listener.
const click = HTMLAnchorElement.prototype.click
HTMLAnchorElement.prototype.click = function () {
  if (this.isConnected || !saves(this)) click.call(this)
}

/**
 * Keeps the app told whether the page shows a full-screen dialog (ren's `aria-modal` portals: an open spreadsheet), so
 * what the app floats over the page, the Context widget's orb, steps aside while it does.
 */
if (host !== undefined) {
  let open = false
  new MutationObserver(() => {
    const now = document.querySelector('[aria-modal="true"]') !== null
    if (now === open) return
    open = now
    tell("modal", { open })
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-modal"] })
}

/**
 * Keeps the app told which ren account the pages are signed in to and whether its interview is done, as ren desktop's
 * App.tsx reads them (`useAuthStore`, `useOnboardingStore`): the app shows the Context widget only for a signed-in
 * account that finished the interview. Starts ren's sign-in check as App.tsx does.
 */
export function reportAccount() {
  let last = ""
  const send = () => {
    if (!useAuthStore.persist.hasHydrated() || !useOnboardingStore.persist.hasHydrated()) return
    const { isAuthenticated, isInitialized, user } = useAuthStore.getState()
    if (!isInitialized) return
    const report = JSON.stringify({ type: "account", signedIn: isAuthenticated && user !== null, email: user?.email ?? "", userId: user?.id ?? "", surveyComplete: useOnboardingStore.getState().isComplete })
    if (report === last) return
    last = report
    host?.postMessage(report)
  }
  useAuthStore.subscribe(send)
  useOnboardingStore.subscribe(send)
  useAuthStore.persist.onFinishHydration(send)
  useOnboardingStore.persist.onFinishHydration(send)
  void useAuthStore.getState().initialize().then(send)
  send()
}
