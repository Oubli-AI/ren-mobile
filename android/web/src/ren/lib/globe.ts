/**
 * God's Eye View's globe in the chat: which tool results hold a view of it, and the MCP App that shows one. Pure, so
 * `node --experimental-strip-types --test` runs the colocated test.
 */
import type { McpAppDescriptor } from './mcp-app.ts'
import type { ToolPart } from './panel-stream.ts'

/** The globe's own MCP App (`show_in_gods_eye_view`), on the backend's `mcp_apps.GLOBE_SERVER_ID` server. */
export const GLOBE_APP: McpAppDescriptor = {
  server: 'globe',
  toolName: 'show_in_gods_eye_view',
  resourceUri: 'ui://gods-eye-view/globe',
}

/** A view a globe tool returned: its tool result, and the link the agent was given for it. */
export interface GlobeView {
  id: string
  title: string
  url: string
  /** An agent showed it, rather than a data tool that only offers a view of its answer. */
  shown: boolean
  part: ToolPart
}

const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : null

function json(value: string): unknown {
  try { return JSON.parse(value) } catch { return null }
}

/** Every object a tool's output may hold its data in: the output itself, its text blocks, and JSON on a line of text. */
function candidates(value: unknown): Record<string, unknown>[] {
  if (typeof value === 'string') return [value, ...value.split('\n')].filter((text) => text.startsWith('{')).flatMap((text) => candidates(json(text)))
  if (Array.isArray(value)) return value.flatMap(candidates)
  const found = record(value)
  if (!found) return []
  return [found, ...candidates(found['structuredContent']), ...candidates(found['content']), ...candidates(found['text']), ...candidates(found['json'])]
}

/** The view a finished globe tool returned, or null. Strands names the tools `globe_*`, ElevenLabs `oubli-globe_*`. */
export function globeViewFromToolPart(part: ToolPart): GlobeView | null {
  if (!part.finished || !/^(oubli-)?globe_/.test(part.name)) return null
  for (const data of candidates([part.structuredContent, part.output])) {
    const view = record(data['view'])
    const url = data['url'] ?? view?.['url']
    if (!view || typeof url !== 'string') continue
    const place = record(record(typeof part.input === 'string' ? json(part.input) : part.input)?.['area'])?.['place']
    return {
      id: part.id,
      title: typeof place === 'string' && place ? place : 'Globe',
      url,
      shown: part.name.endsWith(GLOBE_APP.toolName),
      part: { ...part, structuredContent: data },
    }
  }
  return null
}
