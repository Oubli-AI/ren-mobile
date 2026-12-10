/**
 * Pure MCP Apps helpers for Ron Browser Rebuild's Agent Panel.
 * Kept free of React/DOM imports so `node --experimental-strip-types --test` can run directly.
 */

import type { McpUiStyles } from '@modelcontextprotocol/ext-apps/app-bridge'
import type { ToolPart } from './panel-stream.ts'

export interface McpAppDescriptor {
  server: string
  toolName: string
  resourceUri: string
}

export interface McpAppResourceCspPayload {
  connectDomains?: string[]
  resourceDomains?: string[]
  frameDomains?: string[]
  baseUriDomains?: string[]
}

export interface McpAppResourcePermissionsPayload {
  camera?: Record<string, never>
  microphone?: Record<string, never>
  geolocation?: Record<string, never>
  clipboardWrite?: Record<string, never>
}

export interface McpAppResourcePayload {
  uri: string
  mimeType: string
  html: string
  csp?: McpAppResourceCspPayload | null
  permissions?: McpAppResourcePermissionsPayload | null
}

export interface McpCallToolResultPayload {
  content: Array<{ type: 'text'; text: string } | Record<string, unknown>>
  structuredContent?: Record<string, unknown> | undefined
  isError?: boolean | undefined
  _meta?: Record<string, unknown> | undefined
}

export const MCP_APP_MIME_TYPE = 'text/html;profile=mcp-app'
export const DEFAULT_MCP_APP_HEIGHT = 460
export const MIN_MCP_APP_HEIGHT = 200
export const MAX_MCP_APP_HEIGHT = 2400

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseMcpAppDescriptor(value: unknown): McpAppDescriptor | null {
  if (!isRecord(value)) return null
  const server = value['server']
  const toolName = value['toolName']
  const resourceUri = value['resourceUri']
  if (
    typeof server !== 'string' ||
    !server ||
    typeof toolName !== 'string' ||
    !toolName ||
    typeof resourceUri !== 'string' ||
    !resourceUri.startsWith('ui://')
  ) {
    return null
  }
  return { server, toolName, resourceUri }
}

/** Extract MCP App descriptor from a finished tool part, or `null` for plain tools. */
export function mcpAppFromToolPart(part: ToolPart): McpAppDescriptor | null {
  if (!part.finished) return null
  if (part.mcpApp) {
    const parsed = parseMcpAppDescriptor(part.mcpApp)
    if (parsed) return parsed
  }
  if (isRecord(part.structuredContent) && '$prefab' in part.structuredContent) {
    const isStrands = part.name.startsWith('strands_')
    const isTelnyx = part.name.startsWith('telnyx_')
    const server = isStrands ? 'strands-tools' : 'telnyx'
    const rawName = isStrands
      ? part.name.slice('strands_'.length)
      : isTelnyx
        ? part.name.slice('telnyx_'.length)
        : part.name
    return {
      server,
      toolName: rawName,
      resourceUri: 'ui://prefab/generative.html',
    }
  }
  return null
}

/**
 * Reconstruct a spec-compliant MCP `CallToolResult` from a `ToolPart` for
 * `AppBridge.sendToolResult(...)`.
 */
export function buildMcpCallToolResult(part: ToolPart): McpCallToolResultPayload {
  const content: Array<{ type: 'text'; text: string } | Record<string, unknown>> = []
  if (Array.isArray(part.output)) {
    for (const block of part.output) {
      if (!isRecord(block)) continue
      if (typeof block['text'] === 'string') {
        content.push({ type: 'text', text: block['text'] })
      } else if (block['json'] !== undefined) {
        content.push({ type: 'text', text: JSON.stringify(block['json']) })
      }
    }
  } else if (typeof part.output === 'string' && part.output.length > 0) {
    content.push({ type: 'text', text: part.output })
  }

  const result: McpCallToolResultPayload = {
    content,
    isError: part.status === 'error' || part.status === 'failed',
  }
  if (isRecord(part.structuredContent)) {
    result.structuredContent = part.structuredContent
  }
  if (isRecord(part.resultMeta) && Object.keys(part.resultMeta).length > 0) {
    result._meta = part.resultMeta
  }
  return result
}

export function clampMcpAppHeight(height: unknown): number {
  if (typeof height !== 'number' || !Number.isFinite(height) || height <= 0) {
    return DEFAULT_MCP_APP_HEIGHT
  }
  return Math.max(MIN_MCP_APP_HEIGHT, Math.min(Math.round(height), MAX_MCP_APP_HEIGHT))
}

export function isSafeMcpAppLink(url: string): boolean {
  try {
    const parsed = new URL(url)
    return (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:' ||
      parsed.protocol === 'tel:'
    )
  } catch {
    return false
  }
}

/**
 * Ren Ink & Volt Blurple host style variables passed via `AppBridge` hostContext
 * so Prefab and custom HTML MCP Apps seamlessly match the host theme.
 */
export function renHostStyleVariables(mode: 'light' | 'dark'): McpUiStyles {
  const dark = mode === 'dark'
  return {
    '--color-background-primary': dark ? '#0c101b' : '#ffffff',
    '--color-background-secondary': dark ? '#131929' : '#f6f7fb',
    '--color-background-tertiary': dark ? '#1c2438' : '#eceff7',
    '--color-background-inverse': dark ? '#f4f6fb' : '#0e1424',
    '--color-background-ghost': dark ? 'rgba(12,16,27,0)' : 'rgba(255,255,255,0)',
    '--color-background-info': dark ? '#1b2448' : '#eef1ff',
    '--color-background-danger': dark ? '#45141c' : '#fef2f2',
    '--color-background-success': dark ? '#113322' : '#f0fdf4',
    '--color-background-warning': dark ? '#422c0c' : '#fefce8',
    '--color-background-disabled': dark ? 'rgba(19,25,41,0.5)' : 'rgba(246,247,251,0.6)',
    '--color-text-primary': dark ? '#f4f6fb' : '#0e1424',
    '--color-text-secondary': dark ? '#b0bacd' : '#4b556d',
    '--color-text-tertiary': dark ? '#7d89a3' : '#6d7790',
    '--color-text-inverse': dark ? '#0e1424' : '#f4f6fb',
    '--color-text-ghost': dark ? 'rgba(176,186,205,0.5)' : 'rgba(75,85,109,0.5)',
    '--color-text-info': dark ? '#8d99ff' : '#4353ff',
    '--color-text-danger': dark ? '#f87171' : '#b91c1c',
    '--color-text-success': dark ? '#4ade80' : '#15803d',
    '--color-text-warning': dark ? '#fbbf24' : '#a16207',
    '--color-text-disabled': dark ? 'rgba(244,246,251,0.45)' : 'rgba(14,20,36,0.45)',
    '--color-border-primary': dark ? '#252f47' : '#dce1ee',
    '--color-border-secondary': dark ? '#1c2438' : '#eaedf6',
    '--color-border-tertiary': dark ? '#161d2f' : '#f1f3f9',
    '--color-border-inverse': dark ? 'rgba(14,20,36,0.25)' : 'rgba(255,255,255,0.25)',
    '--color-border-ghost': dark ? 'rgba(37,47,71,0)' : 'rgba(220,225,238,0)',
    '--color-border-info': dark ? '#4353ff' : '#a7b2ff',
    '--color-border-danger': dark ? '#991b1b' : '#fca5a5',
    '--color-border-success': dark ? '#166534' : '#86efac',
    '--color-border-warning': dark ? '#854d0e' : '#fde047',
    '--color-border-disabled': dark ? 'rgba(37,47,71,0.5)' : 'rgba(220,225,238,0.5)',
    '--color-ring-primary': dark ? '#7c8aff' : '#4f5dff',
    '--color-ring-secondary': dark ? '#64748b' : '#94a3b8',
    '--color-ring-inverse': dark ? '#0c101b' : '#ffffff',
    '--color-ring-info': dark ? '#7c8aff' : '#4f5dff',
    '--color-ring-danger': dark ? '#ef4444' : '#dc2626',
    '--color-ring-success': dark ? '#22c55e' : '#16a34a',
    '--color-ring-warning': dark ? '#eab308' : '#ca8a04',
    '--font-sans': 'Inter, system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
    '--font-mono': '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
    '--font-weight-normal': '400',
    '--font-weight-medium': '500',
    '--font-weight-semibold': '600',
    '--font-weight-bold': '700',
    '--font-text-xs-size': '12px',
    '--font-text-sm-size': '13px',
    '--font-text-md-size': '14px',
    '--font-text-lg-size': '16px',
    '--font-heading-xs-size': '14px',
    '--font-heading-sm-size': '16px',
    '--font-heading-md-size': '18px',
    '--font-heading-lg-size': '22px',
    '--font-heading-xl-size': '26px',
    '--font-heading-2xl-size': '32px',
    '--font-heading-3xl-size': '40px',
    '--font-text-xs-line-height': '16px',
    '--font-text-sm-line-height': '20px',
    '--font-text-md-line-height': '22px',
    '--font-text-lg-line-height': '24px',
    '--font-heading-xs-line-height': '20px',
    '--font-heading-sm-line-height': '22px',
    '--font-heading-md-line-height': '26px',
    '--font-heading-lg-line-height': '30px',
    '--font-heading-xl-line-height': '34px',
    '--font-heading-2xl-line-height': '40px',
    '--font-heading-3xl-line-height': '48px',
    '--border-radius-xs': '4px',
    '--border-radius-sm': '6px',
    '--border-radius-md': '10px',
    '--border-radius-lg': '12px',
    '--border-radius-xl': '16px',
    '--border-radius-full': '9999px',
    '--border-width-regular': '1px',
    '--shadow-hairline': dark ? '0 1px 2px rgba(0,0,0,0.4)' : '0 1px 2px rgba(14,20,36,0.06)',
    '--shadow-sm': dark ? '0 2px 6px rgba(0,0,0,0.45)' : '0 2px 6px rgba(14,20,36,0.08)',
    '--shadow-md': dark ? '0 6px 18px rgba(0,0,0,0.5)' : '0 6px 18px rgba(14,20,36,0.1)',
    '--shadow-lg': dark ? '0 12px 32px rgba(0,0,0,0.6)' : '0 12px 32px rgba(14,20,36,0.14)',
  }
}

export function extractTextFromMcpMessage(content: unknown): string {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  const lines: string[] = []
  for (const item of content) {
    if (isRecord(item) && item['type'] === 'text' && typeof item['text'] === 'string') {
      lines.push(item['text'])
    }
  }
  return lines.join('\n').trim()
}
