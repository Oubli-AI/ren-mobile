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
 * Oubli Obsidian Smoke & Electric Orange host style variables passed via `AppBridge`
 * `hostContext` so Prefab and custom HTML MCP Apps dynamically track Light, Dark, and
 * Glass modes using only the 77 official `McpUiStyles` keys.
 */
export function renHostStyleVariables(mode: 'light' | 'dark', glass: boolean = false): McpUiStyles {
  const dark = mode === 'dark'
  const bgPrimary = glass ? 'transparent' : dark ? '#101115' : '#FAF9F7'
  const bgSecondary = glass
    ? dark
      ? 'rgb(14 16 22 / 0.58)'
      : 'rgb(250 249 247 / 0.44)'
    : dark
      ? '#16181E'
      : '#F4F2EE'
  const bgTertiary = glass
    ? dark
      ? 'rgb(255 255 255 / 0.055)'
      : 'rgb(17 17 20 / 0.048)'
    : dark
      ? '#1E2028'
      : '#EAE7E1'
  const borderPrimary = glass
    ? dark
      ? 'rgb(255 255 255 / 0.095)'
      : 'rgb(17 17 20 / 0.09)'
    : dark
      ? '#2E313B'
      : '#DCD8D0'
  const emberPrimary = dark ? '#FF832B' : '#F05206'
  return {
    '--color-background-primary': bgPrimary,
    '--color-background-secondary': bgSecondary,
    '--color-background-tertiary': bgTertiary,
    '--color-background-inverse': dark ? '#F5F3EF' : '#111114',
    '--color-background-ghost': dark ? 'rgba(16,17,21,0)' : 'rgba(250,249,247,0)',
    '--color-background-info': dark ? 'rgba(255,107,26,0.14)' : 'rgba(240,82,6,0.09)',
    '--color-background-danger': dark ? 'rgba(245,85,93,0.14)' : 'rgba(230,50,60,0.08)',
    '--color-background-success': dark ? 'rgba(38,208,124,0.14)' : 'rgba(30,185,107,0.09)',
    '--color-background-warning': dark ? 'rgba(247,201,72,0.15)' : 'rgba(217,155,8,0.1)',
    '--color-background-disabled': dark ? 'rgba(22,24,30,0.5)' : 'rgba(244,242,238,0.6)',
    '--color-text-primary': dark ? '#F5F3EF' : '#111114',
    '--color-text-secondary': dark ? '#B6B4AF' : '#4C4A47',
    '--color-text-tertiary': dark ? '#81807C' : '#76736E',
    '--color-text-inverse': dark ? '#101115' : '#FAF9F7',
    '--color-text-ghost': dark ? 'rgba(182,180,175,0.5)' : 'rgba(76,74,71,0.5)',
    '--color-text-info': emberPrimary,
    '--color-text-danger': dark ? '#F5555D' : '#E6323C',
    '--color-text-success': dark ? '#26D07C' : '#1EB96B',
    '--color-text-warning': dark ? '#F7C948' : '#D99B08',
    '--color-text-disabled': dark ? 'rgba(245,243,239,0.45)' : 'rgba(17,17,20,0.45)',
    '--color-border-primary': borderPrimary,
    '--color-border-secondary': dark ? 'rgba(245,243,239,0.08)' : '#EAE7E1',
    '--color-border-tertiary': dark ? 'rgba(245,243,239,0.05)' : '#F4F2EE',
    '--color-border-inverse': dark ? 'rgba(17,17,20,0.2)' : 'rgba(255,255,255,0.25)',
    '--color-border-ghost': dark ? 'rgba(46,49,59,0)' : 'rgba(220,216,208,0)',
    '--color-border-info': dark ? 'rgba(255,131,43,0.42)' : 'rgba(240,82,6,0.34)',
    '--color-border-danger': dark ? 'rgba(245,85,93,0.36)' : 'rgba(230,50,60,0.3)',
    '--color-border-success': dark ? 'rgba(38,208,124,0.34)' : 'rgba(30,185,107,0.3)',
    '--color-border-warning': dark ? 'rgba(247,201,72,0.36)' : 'rgba(217,155,8,0.34)',
    '--color-border-disabled': dark ? 'rgba(46,49,59,0.5)' : 'rgba(220,216,208,0.5)',
    '--color-ring-primary': emberPrimary,
    '--color-ring-secondary': dark ? '#81807C' : '#76736E',
    '--color-ring-inverse': dark ? '#101115' : '#FAF9F7',
    '--color-ring-info': emberPrimary,
    '--color-ring-danger': dark ? '#F5555D' : '#E6323C',
    '--color-ring-success': dark ? '#26D07C' : '#1EB96B',
    '--color-ring-warning': dark ? '#F7C948' : '#D99B08',
    '--font-sans': 'Switzer, -apple-system, BlinkMacSystemFont, system-ui, sans-serif',
    '--font-mono': '"Fragment Mono", ui-monospace, Menlo, monospace',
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
    '--border-radius-sm': '8px',
    '--border-radius-md': '10px',
    '--border-radius-lg': '14px',
    '--border-radius-xl': '18px',
    '--border-radius-full': '9999px',
    '--border-width-regular': '1px',
    '--shadow-hairline': dark ? '0 1px 2px rgba(0,0,0,0.42)' : '0 1px 2px rgba(17,17,20,0.05)',
    '--shadow-sm': dark ? '0 2px 8px rgba(0,0,0,0.48)' : '0 2px 8px rgba(17,17,20,0.06)',
    '--shadow-md': dark ? '0 10px 28px -8px rgba(0,0,0,0.68)' : '0 8px 24px -8px rgba(17,17,20,0.12)',
    '--shadow-lg': dark ? '0 24px 60px -18px rgba(0,0,0,0.85)' : '0 22px 54px -18px rgba(17,17,20,0.22)',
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
