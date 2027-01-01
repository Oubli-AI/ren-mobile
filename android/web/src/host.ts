/*
 * What Electron supplies to Oubli's pages on the desktop, supplied by the app on the phone.
 *
 * The phone reaches the server's Oubli, which checks Oubli's pass: the app keeps it as the cookie `ren_token` on the server
 * (browser/Browser.kt), which the pages' own calls carry (`credentials: "include"`).
 *
 * The app and its bundled pages talk over `RenHost`, as Android's guide to a WebView's pages has it
 * (https://developer.android.com/develop/ui/views/layout/webapps/native-api-access-jsbridge): each message is JSON whose
 * `type` says what a page asks or tells, and what the app says back is an `AppMessage`.
 */
import { z } from "zod"
import { APPLICATIONS_CHANGED } from "@/lib/context-api"
import { THEME_OPTIONS } from "@/lib/theme"
import type { ElectronWindow } from "@/pages/types/electron"
import { useAuthStore } from "@/stores/authStore"
import { useOnboardingStore } from "@/stores/onboardingStore"

/** The voice Oubli speaks in, chosen in Vibe and kept by the app. */
const RenVoice = z.object({ provider: z.enum(["gemini", "elevenlabs"]), id: z.string(), name: z.string() })
export type RenVoice = z.infer<typeof RenVoice>

/** What the app says to its pages. */
export const AppMessage = z.discriminatedUnion("type", [
  // What a page asked for under the same name. Vibe's library belongs to `user`, the app's install id, as the agents know the user.
  z.object({ type: z.literal("theme"), theme: z.enum(THEME_OPTIONS.map((it) => it.id)) }),
  z.object({ type: z.literal("favorites"), favorites: z.array(z.object({ id: z.string(), title: z.string(), url: z.string() })) }),
  z.object({ type: z.literal("vibe"), user: z.string(), voice: RenVoice.nullable() }),
  z.object({ type: z.literal("contact"), name: z.string(), tel: z.string() }),
  z.object({ type: z.literal("browser-tool"), id: z.string(), text: z.string().optional(), error: z.string().optional() }),
  // The loopback address the app listens on for a social sign-in, then the address the provider sent the user to there.
  z.object({ type: z.literal("oauth-redirect"), url: z.string() }),
  z.object({ type: z.literal("oauth-callback"), url: z.string() }),
  // What happened on the phone, for the Context widget's page: a page its browser loaded, a search there, a chat with
  // Oubli, a notification another app posted, and the rest since the last report.
  z.object({ type: z.literal("visit"), url: z.string(), title: z.string() }),
  z.object({ type: z.literal("search"), query: z.string() }),
  z.object({ type: z.literal("chat"), channel: z.string(), user: z.string(), assistant: z.string() }),
  z.object({
    type: z.literal("notification"),
    notification: z.object({
      key: z.string(), app: z.string(), package: z.string(), title: z.string(), text: z.string(), at: z.string(),
      can_reply: z.boolean(), category: z.string().nullable(),
      messages: z.array(z.object({ from: z.string(), text: z.string(), at: z.string() })),
    }),
  }),
  z.object({
    type: z.literal("phone"),
    activity: z.object({
      since: z.number(), until: z.number(),
      apps: z.array(z.object({ name: z.string(), minutes: z.number() })),
      actions: z.array(z.object({ text: z.string(), at: z.number() })),
      calls: z.array(z.object({ kind: z.string(), number: z.string(), name: z.string().nullable(), seconds: z.number(), at: z.string() })),
      sms: z.array(z.object({
        from: z.string(), number: z.string(), contact: z.string().nullable(), text: z.string(), at: z.string(), unread: z.boolean(),
      })),
    }),
  }),
  // What the user added to Oubli's context from the browser; a screenshot of the page comes as a data URL in `text`.
  z.object({
    type: z.literal("context-add"),
    payload: z.object({ kind: z.enum(["selection", "link", "image", "screenshot"]), title: z.string(), url: z.string(), text: z.string() }),
  }),
  // The panel's Back, and Settings' Sign out.
  z.object({ type: z.literal("close") }),
  z.object({ type: z.literal("sign-out") }),
])

/** The phone's address for one of Oubli's: `ron://search?…` is `ren://search?…`. */
export function phoneAddress(url: string): string {
  return url.startsWith("ron://") ? `ren://${url.slice("ron://".length)}` : url
}

const host = window.RenHost
if (host !== undefined) {
  // The part of Electron's interface that the phone answers. Oubli's code takes `window.electron` for the whole of it, so
  // what it calls while a page loads, without asking whether it is there, has to be here too.
  const electron: Pick<ElectronWindow["electron"], "agentBrowser" | "voiceAwake" | "mcpApps" | "setTheme"> = {
    // The ElevenLabs agents' `browser_*` client tools in Oubli's pages, which the app answers with the phone's own
    // browser tools, the ones its native ElevenLabs agents and the hub use.
    agentBrowser: {
      run: (name, parameters) => new Promise((resolve, reject) => {
        const id = crypto.randomUUID()
        host.addEventListener("message", function answered({ data }) {
          const message = AppMessage.parse(JSON.parse(data))
          if (message.type !== "browser-tool" || message.id !== id) return
          host.removeEventListener("message", answered)
          if (message.text === undefined) reject(new Error(message.error))
          else resolve(message.text)
        })
        const given = z.looseObject({ url: z.string().transform(phoneAddress).optional() }).parse(parameters)
        host.postMessage(JSON.stringify({ type: "browser-tool", id, name, parameters: given }))
      }),
    },
    // A voice conversation in the page holds the phone's microphone and keeps the tab running, as Electron keeps
    // the computer awake for it.
    voiceAwake: (on) => host.postMessage(JSON.stringify({ type: "voice-awake", on })),
    mcpApps: {
      sandboxOrigin: () => Promise.resolve("https://sandbox.androidplatform.net"),
    },
    // Electron puts the window around the page in the theme (`set-theme` in its main.ts); the app draws its own window in
    // the theme it gives the page (`theme`), so nothing is left to do. Oubli's theme store calls it as the page loads.
    setTheme: () => Promise.resolve(),
  }
  Object.assign(window, { electron })
  // The Contact Picker API's `select` (https://developer.mozilla.org/en-US/docs/Web/API/ContactsManager/select), which
  // Android's WebView has no picker for (Chromium's `ContactsPicker` opens one only where Chrome set its delegate): the
  // app opens the phone's own picker and answers with the person picked.
  Object.defineProperty(navigator, "contacts", {
    value: {
      select: () => new Promise((resolve) => {
        host.addEventListener("message", function picked({ data }) {
          const message = AppMessage.parse(JSON.parse(data))
          if (message.type !== "contact") return
          host.removeEventListener("message", picked)
          resolve(message.name ? [{ name: [message.name], tel: [message.tel] }] : [])
        })
        host.postMessage(JSON.stringify({ type: "contact" }))
      }),
    },
  })
}

/**
 * `getDisplayMedia`, which Android's WebView doesn't have (https://crbug.com/40418135), for Oubli's screen recording (the
 * Context widget), Teach Oubli and the voice agent's screen share. The app asks Android for the screen and posts each
 * picture of it as a JPEG to this share's own port (device/ScreenCapture.kt); the page draws them on a canvas whose
 * stream the caller gets with the first one. Stopping the track, or the page going, tells the app to stop; the app says
 * `ended` when the user said no or stopped it from Android, which refuses the share or ends its track.
 */
if (host !== undefined) {
  navigator.mediaDevices.getDisplayMedia = (options) => new Promise((resolve, reject) => {
    const { port1: app, port2 } = new MessageChannel()
    const canvas = document.createElement("canvas")
    let stream: MediaStream | undefined
    const stop = () => {
      app.postMessage("stop")
      app.close()
    }
    const draw = async (jpeg: ArrayBuffer) => {
      const picture = await createImageBitmap(new Blob([jpeg], { type: "image/jpeg" }))
      // Setting a canvas's size empties it, so only when the screen's size changed (the phone turned).
      if (canvas.width !== picture.width || canvas.height !== picture.height) {
        canvas.width = picture.width
        canvas.height = picture.height
      }
      if (stream === undefined) {
        // A canvas's track starts with the first drawing after it was made
        // (https://w3c.github.io/mediacapture-fromelement/#html-canvas-element-media-capture-extensions).
        stream = canvas.captureStream()
        for (const track of stream.getTracks()) {
          track.stop = () => {
            MediaStreamTrack.prototype.stop.call(track)
            stop()
          }
        }
        resolve(stream)
      }
      canvas.getContext("2d")?.drawImage(picture, 0, 0)
      picture.close()
    }
    const ended = () => {
      reject(new DOMException("Permission denied", "NotAllowedError"))
      for (const track of stream?.getTracks() ?? []) {
        MediaStreamTrack.prototype.stop.call(track)
        track.dispatchEvent(new Event("ended"))
      }
    }
    // One after the other: two pictures at once could be read out of turn.
    let heard = Promise.resolve()
    app.onmessage = ({ data }: MessageEvent<ArrayBuffer | string>) => {
      heard = heard.then(() => (typeof data === "string" ? ended() : draw(data)))
    }
    window.addEventListener("pagehide", stop)
    const rate = typeof options?.video === "object" ? options.video.frameRate : undefined
    host.postMessage(JSON.stringify({ type: "screen-start", fps: typeof rate === "object" ? rate.ideal ?? rate.max : rate }), [port2])
  })
}

// A spreadsheet pinned in the page (`pinPage`) goes on the phone's home screen too: the app asks the launcher.
window.addEventListener(APPLICATIONS_CHANGED, (event) => {
  const pin = z.object({ name: z.string(), location: z.string() }).safeParse(event instanceof CustomEvent ? event.detail : null)
  if (pin.success) host?.postMessage(JSON.stringify({ type: "pin", ...pin.data }))
})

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
  reader.onload = () => host.postMessage(JSON.stringify({ type: "download", name, url: reader.result }))
  void fetch(link.href).then((file) => file.blob()).then((blob) => reader.readAsDataURL(blob))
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
 * Keeps the app told whether the page shows a full-screen dialog (Oubli's `aria-modal` portals: an open spreadsheet), so
 * what the app floats over the page, the Context widget's orb, steps aside while it does.
 */
if (host !== undefined) {
  let open = false
  new MutationObserver(() => {
    const now = document.querySelector('[aria-modal="true"]') !== null
    if (now === open) return
    open = now
    host.postMessage(JSON.stringify({ type: "modal", open }))
  }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-modal"] })
}

/**
 * Keeps the app told which Oubli account the pages are signed in to and whether its interview is done, as Oubli desktop's
 * App.tsx reads them (`useAuthStore`, `useOnboardingStore`): the app shows the Context widget only for a signed-in
 * account that finished the interview. Starts Oubli's sign-in check as App.tsx does.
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
