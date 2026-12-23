import { Fragment, Suspense, lazy, useEffect, useRef } from 'react'
import { Transition } from '@headlessui/react'
import { GlobeAltIcon, XMarkIcon } from '@heroicons/react/24/outline'
import type { GlobeView } from '@/lib/globe'
import { useGlobeDrawerStore } from '@/stores/globeDrawerStore'

const GlobeTabs = lazy(() => import('./GlobeTabs').then((module) => ({ default: module.GlobeTabs })))

interface GlobeChipProps {
  view: GlobeView
  /** The run is still going, so the view arrived while the chat watched. */
  live: boolean
}

/** In the chat, where an agent's globe tool answered with a view. One it shows while the run goes opens the drawer by
 * itself; the chip opens it again, and so does the link the agent was given, which only the server itself can load. */
export function GlobeChip({ view, live }: GlobeChipProps) {
  const show = useGlobeDrawerStore((s) => s.show)
  const latest = useRef(view)
  latest.current = view
  const opens = useRef(live && view.shown)
  useEffect(() => {
    if (!opens.current) return
    opens.current = false
    show(latest.current)
  }, [show])
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a') : null
      if (link?.href !== view.url) return
      event.preventDefault()
      event.stopPropagation()
      show(latest.current)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [show, view.url])
  return (
    <button type="button" onClick={() => show(view)}
      className="my-2 inline-flex items-center gap-2 rounded-full border border-surface-200 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-100 dark:border-surface-700 dark:text-ink-inverse dark:hover:bg-surface-800">
      <GlobeAltIcon className="h-4 w-4 text-orange-500" />
      Show on the globe
    </button>
  )
}

/** Where the globe's drawer opens: beside the agent panel on the desktop, where the browser makes room for it as it does
 * for the music deck, and up from the foot of the screen on the phone. */
export type GlobeDrawerPlacement = 'side' | 'bottom'

const PLACEMENT: Record<GlobeDrawerPlacement, { closed: string, opened: string, aside: string }> = {
  side: {
    closed: 'translate-x-full opacity-0',
    opened: 'translate-x-0 opacity-100',
    aside: 'inset-y-0 border-x',
  },
  bottom: {
    closed: 'translate-y-full',
    opened: 'translate-y-0',
    aside: 'inset-x-0 bottom-0 rounded-t-2xl border-t shadow-[0_-24px_54px_-24px_rgb(6_7_10/0.45)]',
  },
}

interface GlobeDrawerProps {
  placement: GlobeDrawerPlacement
  /** Side placement: how far from the right edge it opens (the agent panel's width while the panel is open). */
  right?: number
  /** Side placement: its width. */
  width?: number
}

/** The globe's own drawer. It opens slowly and keeps the globe loaded when closed, so it opens again at once. */
export function GlobeDrawer({ placement, right, width }: GlobeDrawerProps) {
  const views = useGlobeDrawerStore((s) => s.views)
  const open = useGlobeDrawerStore((s) => s.open)
  const full = useGlobeDrawerStore((s) => s.full)
  const close = useGlobeDrawerStore((s) => s.close)
  const front = views[0]
  if (!front) return null
  const { closed, opened, aside } = PLACEMENT[placement]
  return (
    <Transition show={open} appear as={Fragment} unmount={false}
      enter="transform transition ease-smooth duration-700" enterFrom={closed} enterTo={opened}
      leave="transform transition ease-smooth duration-500" leaveFrom={opened} leaveTo={closed}>
      <aside aria-label="Globe" style={placement === 'bottom' ? { height: full ? '100%' : '64%' } : full ? { right, left: 0 } : { right, width }}
        className={`absolute z-[70] flex flex-col border-surface-200 bg-surface-0 text-ink dark:border-surface-800 dark:bg-surface-900 dark:text-ink-inverse ${aside}`}>
        <header className="flex h-10 flex-shrink-0 items-center justify-between px-3.5">
          <span className="font-display text-[13px] font-medium tracking-[-0.01em]">Globe</span>
          <button type="button" onClick={close} aria-label="Close the globe"
            className="rounded-md p-1 text-ink-muted hover:bg-surface-100 dark:text-ink-inverse-muted dark:hover:bg-surface-800">
            <XMarkIcon className="h-4 w-4" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-auto px-2 pb-2 [container-type:size] [&_.oubli-embed-tabs]:my-0 [&_iframe]:!h-[calc(100cqh-4.75rem)]">
          <Suspense fallback={null}><GlobeTabs key={front.id} views={views} /></Suspense>
        </div>
      </aside>
    </Transition>
  )
}
