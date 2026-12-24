import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client'
import { API_BASE_URL } from './api-base'
import { GLOBE_APP, globeUrl, type GlobeView } from './globe'

let connection: Promise<Client> | null = null

/** The page's MCP client on God's Eye View's own server: its app talks to the server through it, and search calls its tools. */
export function globeClient(): Promise<Client> {
  if (connection) return connection
  const client = new Client({ name: 'Oubli Browser', version: '1.0.0' })
  const connecting = client
    .connect(new StreamableHTTPClientTransport(new URL(`${API_BASE_URL}/globe/mcp`), { requestInit: { credentials: 'include' } }))
    .then(() => client)
  connecting.catch(() => { connection = null })
  return (connection = connecting)
}

/** Calls the globe's own `show_in_gods_eye_view` with its own arguments, as an agent does. */
export async function showOnGlobe(title: string, input: Record<string, unknown>): Promise<GlobeView> {
  const result = await (await globeClient()).callTool({ name: GLOBE_APP.toolName, arguments: input })
  const url = globeUrl(result)
  if (url === null) throw new Error("The globe didn't return a view")
  return { id: JSON.stringify(input), title, url, shown: true, input, result }
}
