/** The app's web message listener for its bundled pages (WebViewCompat.addWebMessageListener); a screen frame comes as an ArrayBuffer. */
interface Window {
  RenHost?: {
    postMessage(message: string): void
    onmessage: ((event: MessageEvent<string | ArrayBuffer>) => void) | null
  }
}
