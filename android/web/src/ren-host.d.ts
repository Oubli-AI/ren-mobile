/**
 * What Android's WebView gives the app's bundled pages to talk with the app, with the methods its reference lists
 * (https://developer.android.com/reference/androidx/webkit/WebViewCompat#addWebMessageListener).
 */
interface Window {
  RenHost?: {
    postMessage(message: string, ports?: MessagePort[]): void
    addEventListener(type: "message", listener: (event: { data: string }) => void): void
    removeEventListener(type: "message", listener: (event: { data: string }) => void): void
  }
}
