import { API_BASE_URL } from './api-base.ts'
import { GLOBE_APP, globeViewFromToolPart, type GlobeView } from './globe.ts'

/**
 * A view of God's Eye View for the search page, from the globe's own tool, as an agent asks for one. `options` are the
 * share link's own settings that the tool has no argument for (bilawalsidhu/gods-eye-view `src/sharelink.js`).
 */
export async function globeView(title: string, input: Record<string, unknown>, options: Record<string, string> = {}): Promise<GlobeView> {
  const response = await fetch(`${API_BASE_URL}/mcp-apps/call-tool`, {
    credentials: 'include',
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ server: GLOBE_APP.server, name: GLOBE_APP.toolName, arguments: input }),
  })
  if (!response.ok) throw new Error(`The globe didn't answer (${response.status})`)
  const { structuredContent }: { structuredContent?: { url: string; view: unknown } } = await response.json()
  if (!structuredContent) throw new Error("The globe didn't return a view")
  const id = JSON.stringify(input)
  const view = globeViewFromToolPart({
    kind: 'tool', key: id, id, name: `globe_${GLOBE_APP.toolName}`, path: [], input, progress: [],
    structuredContent: { ...structuredContent, url: [structuredContent.url, ...Object.entries(options).map((option) => option.join('='))].join('&') }, finished: true,
  })
  if (!view) throw new Error("The globe didn't return a view")
  return { ...view, title }
}
