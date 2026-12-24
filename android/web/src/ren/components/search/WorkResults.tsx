/**
 * The Scholarly and Entertainment panels: Semantic Scholar's papers and Quickwit's best matches from Oubli's own indexes, in the
 * web results' row grammar. Scholarly rows (Semantic Scholar, OpenAlex) carry the authors, year, times cited and, where there is one, the open PDF;
 * entertainment rows (films, television, music, books and games from Wikipedia) say what the work is.
 */
import { useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { FileText } from 'lucide-react'
import { sectionItems, type SearchRunState } from '@/lib/search-api'
import type { DiscoverItem } from '@/lib/discover-feed'
import { EmptyState, RowSkeleton, ShowMore, SourceErrorNotice } from './primitives'
import { rowMotion } from './ResultRow'
import { openResult } from './open-result'

const PAGE = 12
/** The papers' databases, as each asks to be named; a paper the search agent found has none. */
const CREDITS: Record<string, string> = { 'Semantic Scholar': 'The Semantic Scholar Open Data Platform', OpenAlex: 'OpenAlex, CC0' }

function WorkRow({ item, index }: { item: DiscoverItem; index: number }) {
  const reduced = useReducedMotion()
  const pdf = item.work?.pdf_url
  const cited = item.work?.cited_by_count
  const scholarly = item.kind === 'scholarly'
  const about = scholarly
    ? [item.source, item.published?.slice(0, 4), cited ? `Cited by ${cited.toLocaleString()}` : null]
    : [item.work?.type]
  return (
    <motion.li {...rowMotion(index, reduced)} className="list-none rounded-xl px-3 py-3 transition-colors duration-150 hover:bg-surface-100/60 dark:hover:bg-surface-850/70">
      <button type="button" onClick={() => openResult(item.url)} title={item.url} className="group block w-full text-left">
        <span className="block truncate font-mono text-[11px] tracking-[0.01em] text-ink-muted first-letter:uppercase dark:text-ink-inverse-muted">{about.filter(Boolean).join(' · ')}</span>
        <span className="mt-1.5 line-clamp-2 text-base font-semibold leading-snug tracking-[-0.01em] text-ink decoration-blurple-600 decoration-2 underline-offset-4 group-hover:underline dark:text-ink-inverse dark:decoration-blurple-400">{item.title}</span>
        {item.author && <span className="mt-1 block truncate text-[12.5px] text-ink-muted dark:text-ink-inverse-muted">{item.author}</span>}
        {item.description && <span className="mt-1 line-clamp-2 text-[13.5px] leading-relaxed text-ink-secondary dark:text-ink-inverse-secondary">{item.description}</span>}
      </button>
      {pdf && (
        <button type="button" onClick={() => openResult(pdf)} className="mt-2 inline-flex h-7 items-center gap-1.5 rounded-lg bg-surface-100 px-2.5 text-[12px] font-medium text-ink transition-colors duration-150 hover:bg-surface-200 dark:bg-surface-850 dark:text-ink-inverse dark:hover:bg-surface-800">
          <FileText className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
          Read PDF
        </button>
      )}
    </motion.li>
  )
}

export function WorkResults({ kind, state, onRetry, onOpenWeb }: {
  kind: 'scholarly' | 'entertainment'
  state: SearchRunState
  onRetry: () => void
  onOpenWeb: () => void
}) {
  const [shown, setShown] = useState(PAGE)
  const section = state.sections[kind]
  if (!section) return <div className="max-w-[720px]"><RowSkeleton rows={6} /></div>
  if (section.status === 'error') return <div className="max-w-[680px]"><SourceErrorNotice error={{ source: kind, ...section.error! }} onRetry={onRetry} /></div>

  const items = sectionItems(state, kind)
  const credits = [...new Set(items.flatMap((item) => CREDITS[item.work?.database ?? ''] ?? []))]
  if (!items.length) {
    return <EmptyState title={kind === 'scholarly' ? 'No scholarly articles found' : 'No films, shows, music, books or games found'} action={{ label: 'See web results', onClick: onOpenWeb }} />
  }
  return (
    <div className="max-w-[720px]">
      {section.error && <SourceErrorNotice error={{ source: kind, ...section.error }} onRetry={onRetry} />}
      <ul>{items.slice(0, shown).map((item, i) => <WorkRow key={item.id} item={item} index={i} />)}</ul>
      <ShowMore hidden={items.length - shown} onClick={() => setShown((n) => n + PAGE * 2)} />
      <p className="mt-6 px-3 text-[11.5px] text-ink-muted dark:text-ink-inverse-muted">
        {kind === 'scholarly' ? credits.length > 0 && `From ${credits.join(' and ')}.` : 'Text from Wikipedia, CC BY-SA 4.0.'}
      </p>
    </div>
  )
}
