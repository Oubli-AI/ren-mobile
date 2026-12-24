/** The places on one map: God's Eye View's own MCP App over their area, with a pin named for each place. */
import { useEffect, useRef, useState } from 'react'
import { McpAppView } from '@/components/agent-panel/McpAppView'
import { GLOBE_APP, type GlobeView } from '@/lib/globe'
import { globeView } from '@/lib/globe-view'

export interface MapPlace { id: string; title: string; latitude: number; longitude: number }

/** The box around every place, as far past its edges as the frame is wider than it is tall: the globe fits a box to the frame's longer side. */
function areaOf(places: readonly MapPlace[], frame: DOMRect): [west: number, south: number, east: number, north: number] {
  const lat = places.map((place) => place.latitude), lon = places.map((place) => place.longitude)
  const [west, south, east, north] = [Math.min(...lon), Math.min(...lat), Math.max(...lon), Math.max(...lat)]
  const longer = Math.max(1, frame.width / frame.height)
  const x = (west + east) / 2, y = (south + north) / 2
  const dx = Math.max(0.01, (east - west) / 2) * longer, dy = Math.max(0.01, (north - south) / 2) * longer
  return [Math.max(-180, x - dx), Math.max(-90, y - dy), Math.min(180, x + dx), Math.min(90, y + dy)]
}

export default function PlacesMap({ places }: { places: readonly MapPlace[] }) {
  const frame = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<GlobeView | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!frame.current) return
    let current = true
    globeView('Places', {
      area: { bbox: areaOf(places, frame.current.getBoundingClientRect()) },
      map: 'osm',
      annotations: places.map(({ title, latitude, longitude }) => ({ type: 'pin', latitude, longitude, label: title })),
    }, { sc: '0' }).then((next) => { if (current) setView(next) }, () => { if (current) setFailed(true) })
    return () => { current = false }
  }, [places])
  if (failed) return null
  return (
    <div ref={frame} role="region" aria-label="Map of these places" className="h-[320px] w-full overflow-hidden rounded-xl bg-surface-100 dark:bg-surface-800 [&_header]:hidden [&_iframe]:!h-[320px] [&_section]:my-0">
      {view && <McpAppView app={GLOBE_APP} part={view.part} />}
    </div>
  )
}
