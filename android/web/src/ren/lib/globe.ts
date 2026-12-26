/**
 * God's Eye View's globe in the chat: which tool results hold a view of it, and the MCP App that shows one. Pure, so
 * `node --experimental-strip-types --test` runs the colocated test.
 */
import { buildMcpCallToolResult, type McpAppDescriptor, type McpCallToolResultPayload } from './mcp-app.ts'
import type { ToolPart } from './panel-stream.ts'

/** The globe's own MCP App (`show_in_gods_eye_view`), on the backend's `mcp_apps.GLOBE_SERVER_ID` server. */
export const GLOBE_APP: McpAppDescriptor = {
  server: 'globe',
  toolName: 'show_in_gods_eye_view',
  resourceUri: 'ui://gods-eye-view/globe',
}

/** A view a globe tool returned: the call's own input and result, and the link the agent was given for it. */
export interface GlobeView {
  id: string
  title: string
  url: string
  /** An agent showed it, rather than a data tool that only offers a view of its answer. */
  shown: boolean
  input: unknown
  result: McpCallToolResultPayload
}

const record = (value: unknown): Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : {}

function json(value: string): unknown {
  try { return JSON.parse(value) } catch { return null }
}

/** The link of the view a globe tool's result holds: `url` beside `view`, or in it (God's Eye View's src/tools). */
export function globeUrl({ structuredContent }: McpCallToolResultPayload): string | null {
  const data = record(structuredContent)
  const url = data['url'] ?? record(data['view'])['url']
  return data['view'] && typeof url === 'string' ? url : null
}

/**
 * The part's MCP result. A chat that carries only a tool's text still has the data: God's Eye View repeats it as JSON
 * in its last text block (its docs/TOOLS.md), and ElevenLabs passes the whole result on as JSON.
 */
function resultOf(part: ToolPart): McpCallToolResultPayload {
  const result = buildMcpCallToolResult(part)
  if (result.structuredContent) return result
  const text = result.content.at(-1)?.['text']
  const data = record(typeof text === 'string' ? json(text.split('\n').at(-1) ?? '') : null)
  return { ...result, structuredContent: 'structuredContent' in data ? record(data['structuredContent']) : data }
}

/** The view a finished globe tool returned, or null. Strands names the tools `globe_*`, ElevenLabs `oubli-globe_*`. */
export function globeViewFromToolPart(part: ToolPart): GlobeView | null {
  if (!part.finished || !/^(oubli-)?globe_/.test(part.name)) return null
  const result = resultOf(part)
  const url = globeUrl(result)
  if (url === null) return null
  const input = typeof part.input === 'string' ? json(part.input) : part.input
  const place = record(record(input)['area'])['place']
  return {
    id: part.id,
    title: typeof place === 'string' && place ? place : 'Globe',
    url,
    shown: part.name.endsWith(GLOBE_APP.toolName),
    input,
    result,
  }
}

/**
 * God's Eye View's whole app at a link it gave: its links carry its own loopback address, since it builds them from the
 * address it was asked at and only its own machine may ask (its server/mcp/plugin.js), and it has no setting for a public
 * one. The server serves the app at `globe.<host>` (Caddy), so only the address changes. Null for any other link.
 */
export function globeAppLink(url: string, apiBase: string): string | null {
  let link: URL
  try { link = new URL(url) } catch { return null }
  if (link.protocol !== 'http:' || !['localhost', '127.0.0.1'].includes(link.hostname)) return null
  return `https://globe.${new URL(apiBase).hostname}${link.pathname}${link.search}${link.hash}`
}

/**
 * God's Eye View's own embed page at a view (`?embed=1`, its docs/TOOLS.md "Embed mode"): the globe alone, loaded straight
 * from its server at `globe.<host>`, which lets Oubli's pages frame it (`GEV_EMBED_FRAME_ANCESTORS`). Null for any other link.
 */
export function globeEmbedLink(url: string, apiBase: string): string | null {
  const app = globeAppLink(url, apiBase)
  if (app === null) return null
  const link = new URL(app)
  link.searchParams.set('embed', '1')
  return link.href
}
