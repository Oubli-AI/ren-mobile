import { useEffect, useRef, useState } from 'react'
import {
  AppBridge,
  PostMessageTransport,
  RESOURCE_MIME_TYPE,
  buildAllowAttribute,
  type McpUiHostCapabilities,
  type McpUiHostContext,
  type McpUiResourceCsp,
  type McpUiResourcePermissions,
  type McpUiSandboxProxyReadyNotification,
} from '@modelcontextprotocol/ext-apps/app-bridge'
import type { CallToolResult } from '@modelcontextprotocol/client'

import { API_BASE_URL } from '@/lib/api-base'
import {
  DEFAULT_MCP_APP_HEIGHT,
  buildMcpCallToolResult,
  clampMcpAppHeight,
  extractTextFromMcpMessage,
  isSafeMcpAppLink,
  renHostStyleVariables,
  type McpAppDescriptor,
  type McpAppResourcePayload,
} from '@/lib/mcp-app'
import type { ToolPart } from '@/lib/panel-stream'
import { GLOBE_APP, globeViewFromToolPart } from '@/lib/globe'
import { useGlobeDrawerStore } from '@/stores/globeDrawerStore'

const HOST_INFO = { name: 'Oubli Browser', version: '1.0.0' }
const HOST_CAPABILITIES: McpUiHostCapabilities = {
  openLinks: {},
  serverTools: {},
  message: { text: {} },
  updateModelContext: { text: {}, structuredContent: {} },
}

const DEFAULT_SANDBOX_ORIGIN = 'http://127.0.0.1:8935'
const SANDBOX_PROXY_READY: McpUiSandboxProxyReadyNotification['method'] =
  'ui/notifications/sandbox-proxy-ready'

function currentThemeState(): { mode: 'light' | 'dark'; glass: boolean } {
  if (typeof document === 'undefined') return { mode: 'light', glass: false }
  const { classList } = document.documentElement
  return {
    mode: classList.contains('dark') ? 'dark' : 'light',
    glass: classList.contains('glass'),
  }
}

function buildHostContext(mode: 'light' | 'dark', glass: boolean, width: number, height: number): McpUiHostContext {
  return {
    theme: mode,
    styles: { variables: renHostStyleVariables(mode, glass) },
    displayMode: 'inline',
    availableDisplayModes: ['inline'],
    platform: 'desktop',
    containerDimensions: { maxWidth: Math.max(320, Math.round(width)), maxHeight: height },
  }
}

async function resolveSandboxOrigin(): Promise<string> {
  try {
    const fromElectron = await window.electron?.mcpApps?.sandboxOrigin?.()
    if (typeof fromElectron === 'string' && (fromElectron.startsWith('http://') || fromElectron.startsWith('https://'))) {
      return fromElectron
    }
  } catch {
    // Fallback to configured loopback default when running outside Electron IPC.
  }
  return DEFAULT_SANDBOX_ORIGIN
}

export interface McpAppViewProps {
  app: McpAppDescriptor
  part: ToolPart
  onSendMessage?: ((text: string) => void) | undefined
}

/**
 * Renders an MCP App (`text/html;profile=mcp-app`, including `strands-tools` Prefab
 * Generative UI and custom HTML map apps) inside the official two-origin sandbox
 * driven by `@modelcontextprotocol/ext-apps/app-bridge`.
 */
export function McpAppView({ app, part, onSendMessage }: McpAppViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const iframeRef = useRef<HTMLIFrameElement | null>(null)
  const bridgeRef = useRef<AppBridge | null>(null)
  const sendMessageRef = useRef(onSendMessage)
  const heightRef = useRef<number>(DEFAULT_MCP_APP_HEIGHT)

  const [height, setHeight] = useState<number>(DEFAULT_MCP_APP_HEIGHT)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    sendMessageRef.current = onSendMessage
  }, [onSendMessage])

  const inputJson = JSON.stringify(part.input ?? {})
  const resultPayload = buildMcpCallToolResult(part)
  const resultJson = JSON.stringify(resultPayload)

  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    let activeBridge: AppBridge | null = null
    let proxyListener: ((event: MessageEvent) => void) | null = null
    let themeObserver: MutationObserver | null = null

    async function mountApp(): Promise<void> {
      setStatus('loading')
      setErrorMessage(null)

      const resourceQuery = new URLSearchParams({
        server: app.server,
        uri: app.resourceUri,
      })
      const response = await fetch(`${API_BASE_URL}/mcp-apps/resource?${resourceQuery.toString()}`, {
        credentials: 'include',
        signal: controller.signal,
      })
      if (!response.ok) {
        const detail = await response.text().catch(() => response.statusText)
        throw new Error(`Unable to load MCP App resource (${response.status}): ${detail}`)
      }
      const resource = (await response.json()) as McpAppResourcePayload
      if (!resource.mimeType.startsWith(RESOURCE_MIME_TYPE)) {
        throw new Error(`Unsupported MCP App MIME type: ${resource.mimeType}`)
      }
      if (cancelled) return

      const iframe = iframeRef.current
      if (!iframe) return

      const sandboxOrigin = await resolveSandboxOrigin()
      if (cancelled) return

      const csp: McpUiResourceCsp | undefined = resource.csp ?? undefined
      const permissions: McpUiResourcePermissions | undefined = resource.permissions ?? undefined

      iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms')
      const allowAttr = buildAllowAttribute(permissions)
      if (allowAttr) {
        iframe.setAttribute('allow', allowAttr)
      }

      const sandboxUrl = new URL('/sandbox.html', sandboxOrigin)
      if (csp) {
        sandboxUrl.searchParams.set('csp', JSON.stringify(csp))
      }

      const proxyReady = new Promise<void>((resolve) => {
        proxyListener = (event: MessageEvent) => {
          if (event.source !== iframe.contentWindow) return
          const data = event.data as { method?: unknown } | null
          if (data && data.method === SANDBOX_PROXY_READY) {
            if (proxyListener) {
              window.removeEventListener('message', proxyListener)
              proxyListener = null
            }
            resolve()
          }
        }
        window.addEventListener('message', proxyListener)
      })

      iframe.src = sandboxUrl.href
      await proxyReady
      if (cancelled || !iframe.contentWindow) return

      const width = containerRef.current?.clientWidth ?? 640
      const { mode, glass } = currentThemeState()
      const bridge = new AppBridge(null, HOST_INFO, HOST_CAPABILITIES, {
        hostContext: buildHostContext(mode, glass, width, DEFAULT_MCP_APP_HEIGHT),
      })
      activeBridge = bridge
      bridgeRef.current = bridge

      bridge.onsizechange = ({ height: nextHeight }) => {
        if (typeof nextHeight === 'number') {
          const clamped = clampMcpAppHeight(nextHeight)
          heightRef.current = clamped
          setHeight(clamped)
        }
      }

      bridge.onopenlink = async ({ url }) => {
        // The globe's link is the server's own address, which no other machine can load: its drawer grows instead, and
        // opens first for a globe drawn outside it (the search page's map).
        if (app.server === GLOBE_APP.server) {
          const drawer = useGlobeDrawerStore.getState()
          const view = drawer.open ? null : globeViewFromToolPart(part)
          if (view) drawer.show(view)
          drawer.toggleFull()
          return {}
        }
        if (!isSafeMcpAppLink(url)) {
          return { isError: true }
        }
        if (window.electron?.tabs?.create) {
          await window.electron.tabs.create(url)
        } else {
          window.open(url, '_blank', 'noopener,noreferrer')
        }
        return {}
      }

      bridge.onmessage = async ({ content }) => {
        const text = extractTextFromMcpMessage(content)
        if (text && sendMessageRef.current) {
          sendMessageRef.current(text)
        }
        return {}
      }

      bridge.onupdatemodelcontext = async () => {
        // Passive context updates (e.g. Prefab's UpdateContext paired with SendMessage)
        // must not submit a duplicate chat turn alongside bridge.onmessage.
        return {}
      }

      bridge.oncalltool = async (params) => {
        const callResponse = await fetch(`${API_BASE_URL}/mcp-apps/call-tool`, {
          credentials: 'include',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            server: app.server,
            name: params.name,
            arguments: params.arguments ?? {},
          }),
        })
        if (!callResponse.ok) {
          const text = await callResponse.text().catch(() => callResponse.statusText)
          return {
            content: [{ type: 'text', text: `Tool call failed (${callResponse.status}): ${text}` }],
            isError: true,
          }
        }
        return (await callResponse.json()) as CallToolResult
      }

      const appInitialized = new Promise<void>((resolve) => {
        bridge.oninitialized = () => resolve()
      })

      await bridge.connect(new PostMessageTransport(iframe.contentWindow, iframe.contentWindow))
      await bridge.sendSandboxResourceReady({
        html: resource.html,
        ...(csp !== undefined ? { csp } : {}),
        ...(permissions !== undefined ? { permissions } : {}),
      })

      await appInitialized
      if (cancelled) return

      const parsedInput: unknown = JSON.parse(inputJson)
      const toolArgs =
        typeof parsedInput === 'object' && parsedInput !== null && !Array.isArray(parsedInput)
          ? (parsedInput as Record<string, unknown>)
          : {}
      await bridge.sendToolInput({ arguments: toolArgs })

      const parsedResult = JSON.parse(resultJson) as CallToolResult
      await bridge.sendToolResult(parsedResult)

      if (!cancelled) {
        setStatus('ready')
      }

      themeObserver = new MutationObserver(() => {
        const { mode: nextMode, glass: nextGlass } = currentThemeState()
        const nextWidth = containerRef.current?.clientWidth ?? 640
        void bridge.sendHostContextChange(buildHostContext(nextMode, nextGlass, nextWidth, heightRef.current))
      })
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class', 'data-theme'],
      })
    }

    void mountApp().catch((err: unknown) => {
      if (cancelled) return
      setStatus('error')
      setErrorMessage(err instanceof Error ? err.message : String(err))
    })

    return () => {
      cancelled = true
      controller.abort()
      themeObserver?.disconnect()
      if (proxyListener) {
        window.removeEventListener('message', proxyListener)
      }
      const bridgeToClose = activeBridge
      activeBridge = null
      if (bridgeRef.current === bridgeToClose) {
        bridgeRef.current = null
      }
      if (bridgeToClose) {
        void bridgeToClose
          .teardownResource({})
          .catch(() => undefined)
          .finally(() => {
            void bridgeToClose.close().catch(() => undefined)
          })
      }
    }
  }, [app.server, app.toolName, app.resourceUri, inputJson, resultJson])

  return (
    <section
      ref={containerRef}
      data-mcp-app={app.server}
      className="ron-glass-panel my-3 overflow-hidden rounded-xl border border-surface-200 bg-surface-0 dark:border-surface-700 dark:bg-surface-900"
      aria-label={`Interactive ${app.toolName}`}
    >
      <header className="flex items-center justify-between border-b border-surface-200 px-3 py-1.5 text-xs font-medium text-ink-secondary dark:border-surface-700 dark:text-ink-inverse-secondary">
        <span className="truncate">{app.toolName}</span>
        <span className="text-[10px] uppercase tracking-wider opacity-70">
          {status === 'loading' ? 'Loading MCP App…' : status === 'error' ? 'MCP App error' : app.server}
        </span>
      </header>
      {status === 'error' && errorMessage && (
        <div role="alert" className="p-3 text-xs text-red-600 dark:text-red-400">
          {errorMessage}
        </div>
      )}
      <iframe
        ref={iframeRef}
        title={`MCP App · ${app.toolName}`}
        style={{ height, display: status === 'error' ? 'none' : 'block' }}
        className="w-full border-0 bg-transparent"
      />
    </section>
  )
}
