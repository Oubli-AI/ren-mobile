/** The places on one map: God's Eye View's own embed page over their area, with a pin named for each place. */
import { useEffect, useRef, useState } from 'react'
import { Maximize2 } from 'lucide-react'
import { GlobeFrame } from '@/components/globe/GlobeFrame'
import type { GlobeView } from '@/lib/globe'
import { showOnGlobe } from '@/lib/globe-client'
import { useGlobeDrawerStore } from '@/stores/globeDrawerStore'

export interface MapPlace { id: string; title: string; latitude: number; longitude: number }

/** The box around every place, large enough that its corners are inside the globe's round scope, whose width is the frame's shorter side: the globe fits a box to the longer one. */
function areaOf(places: readonly MapPlace[], frame: DOMRect): [west: number, south: number, east: number, north: number] {
  const lat = places.map((place) => place.latitude), lon = places.map((place) => place.longitude)
  const [west, south, east, north] = [Math.min(...lon), Math.min(...lat), Math.max(...lon), Math.max(...lat)]
  const longer = Math.SQRT2 * Math.max(1, frame.width / frame.height)
  const x = (west + east) / 2, y = (south + north) / 2
  const dx = Math.max(0.01, (east - west) / 2) * longer, dy = Math.max(0.01, (north - south) / 2) * longer
  return [Math.max(-180, x - dx), Math.max(-90, y - dy), Math.min(180, x + dx), Math.min(90, y + dy)]
}

/** More room for the map is the globe's drawer, at its full size. */
function openInDrawer(view: GlobeView): void {
  const { show, setFull } = useGlobeDrawerStore.getState()
  show(view)
  setFull(true)
}

export default function PlacesMap({ places }: { places: readonly MapPlace[] }) {
  const frame = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<GlobeView | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!frame.current) return
    let current = true
    showOnGlobe('Places', {
      area: { bbox: areaOf(places, frame.current.getBoundingClientRect()) },
      map: 'osm',
      annotations: places.map(({ title, latitude, longitude }) => ({ type: 'pin', latitude, longitude, label: title })),
    }).then((next) => { if (current) setView(next) }, () => { if (current) setFailed(true) })
    return () => { current = false }
  }, [places])
  if (failed) return null
  return (
    <div ref={frame} role="region" aria-label="Map of these places" className="relative h-[320px] w-full overflow-hidden rounded-xl bg-surface-100 dark:bg-surface-800">
      {view && <GlobeFrame view={view} />}
      {view && <button type="button" onClick={() => openInDrawer(view)} aria-label="More room for the map"
        className="absolute right-2 top-2 rounded-md bg-surface-0/90 p-1.5 text-ink shadow-sm hover:bg-surface-0 dark:bg-surface-900/90 dark:text-ink-inverse">
        <Maximize2 className="h-3.5 w-3.5" />
      </button>}
    </div>
  )
}
