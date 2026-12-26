/**
 * A view of God's Eye View in a card: its own MCP App, shown as `show_in_gods_eye_view` returns it, and a button that
 * opens its whole app at that view in a new tab. Only the person's tap opens the whole app (owner, 2026-12-26).
 */
import { useEffect, useState } from 'react'
import { Maximize2 } from 'lucide-react'
import { McpAppView } from '@/components/agent-panel/McpAppView'
import { openResult } from '@/components/search/open-result'
import { API_BASE_URL } from '@/lib/api-base'
import { GLOBE_APP, globeAppLink, type GlobeView } from '@/lib/globe'
import { showOnGlobe } from '@/lib/globe-client'
import { cn } from '@/utils/cn'

/** God's Eye View's whole app at a view, in a new tab. */
export function openGlobeApp(view: GlobeView): void {
  openResult(globeAppLink(view.url, API_BASE_URL) ?? view.url)
}

/** Each size's height, for the card and the globe's frame in it. */
const SIZES = {
  card: 'h-[260px] [&_iframe]:!h-[260px]',
  page: 'h-[560px] [&_iframe]:!h-[560px]',
} as const

export function GlobeCard({ title, input, size }: { title: string; input: Record<string, unknown>; size: keyof typeof SIZES }) {
  const [view, setView] = useState<GlobeView | null>(null)
  const [failed, setFailed] = useState(false)
  const asked = JSON.stringify(input)
  useEffect(() => {
    let current = true
    setView(null)
    setFailed(false)
    showOnGlobe(title, input).then((next) => { if (current) setView(next) }, () => { if (current) setFailed(true) })
    return () => { current = false }
    // The view changes with what it shows, not with a new object of the same arguments.
  }, [title, asked])
  if (failed) return null
  return (
    <section aria-label={title} className="flex flex-col overflow-hidden rounded-xl border border-surface-200/80 bg-surface-0 dark:border-surface-800 dark:bg-surface-900">
      <header className="flex items-center justify-between gap-3 px-3 py-2">
        <span className="truncate text-[13px] font-medium text-ink dark:text-ink-inverse">{title}</span>
        <button
          type="button"
          disabled={!view}
          onClick={() => { if (view) openGlobeApp(view) }}
          aria-label={`Open ${title} in God's Eye View`}
          className="inline-flex h-7 flex-shrink-0 items-center gap-1.5 rounded-lg bg-surface-100 px-2.5 text-[12px] font-medium text-ink transition-colors duration-150 hover:bg-surface-200 disabled:opacity-50 dark:bg-surface-800 dark:text-ink-inverse dark:hover:bg-surface-700"
        >
          <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
          Open
        </button>
      </header>
      <div className={cn('w-full bg-surface-100 dark:bg-surface-800 [&_header]:hidden [&_section]:my-0', SIZES[size])}>
        {view && <McpAppView app={GLOBE_APP} input={view.input} result={view.result} fullscreen={{ on: false, set: () => openGlobeApp(view) }} />}
      </div>
    </section>
  )
}
