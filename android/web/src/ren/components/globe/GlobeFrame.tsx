/** God's Eye View's own embed page at a view, framed straight from its server (its docs/TOOLS.md "Embed mode"). */
import { API_BASE_URL } from '@/lib/api-base'
import { globeEmbedLink, type GlobeView } from '@/lib/globe'

export function GlobeFrame({ view }: { view: GlobeView }) {
  const src = globeEmbedLink(view.url, API_BASE_URL)
  if (src === null) return null
  return <iframe src={src} title={view.title} allow="fullscreen" className="block h-full w-full border-0" />
}
