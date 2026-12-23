/**
 * The places on one map: MapLibre GL JS drawing OpenFreeMap's OpenStreetMap tiles, a marker per place that names it
 * when it is pressed. MapLibre's own controls zoom it, and its attribution credits both.
 */
import { useEffect, useRef } from 'react'
import { LngLatBounds, Map, Marker, NavigationControl, Popup, setWorkerUrl } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'

setWorkerUrl(workerUrl)

export interface MapPlace { id: string; title: string; latitude: number; longitude: number }

export default function PlacesMap({ places }: { places: readonly MapPlace[] }) {
  const container = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!container.current || !places.length) return undefined
    const style = document.documentElement.classList.contains('dark') ? 'dark' : 'liberty'
    const color = getComputedStyle(document.documentElement).getPropertyValue('--oubli-ember')
    const bounds = places.reduce((area, place) => area.extend([place.longitude, place.latitude]), new LngLatBounds())
    const map = new Map({
      container: container.current,
      style: `https://tiles.openfreemap.org/styles/${style}`,
      bounds,
      fitBoundsOptions: { padding: 48, maxZoom: 15 },
      cooperativeGestures: true,
    })
    map.addControl(new NavigationControl({ showCompass: false }))
    for (const place of places) {
      new Marker({ color: `rgb(${color})` }).setLngLat([place.longitude, place.latitude])
        .setPopup(new Popup({ className: 'text-[13px] font-medium text-black' }).setText(place.title)).addTo(map)
    }
    return () => map.remove()
  }, [places])
  return <div ref={container} role="region" aria-label="Map of these places" className="h-[320px] w-full overflow-hidden rounded-xl border border-surface-200/80 dark:border-surface-800" />
}
