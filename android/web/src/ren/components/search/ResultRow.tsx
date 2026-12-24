/**
 * Web results — the editor's index. The best result is the page's one ink block: the site's own icon, a label, the
 * title in Clash Display and up to three lines of what the page says. Every other result is a hairlined row in the same
 * order: the icon in its own column, site and date, a 19px display title, two lines. Hover underlines the title and
 * brings the arrow in.
 */
import { useState, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight } from 'lucide-react'
import type { MergedResult } from '@/lib/search-api'
import { cn } from '@/utils/cn'
import { InlineMarkdown } from './inline-markdown'
import { domainInitials, hostname } from './tabs-meta'
import { openResult } from './open-result'

export function ProvenanceMark({ origin, hue: _hue }: { origin: MergedResult['origin']; hue?: string }) {
  if (origin === 'brave') return null
  const title = origin === 'both' ? 'Consensus — found by the agent and Oubli’s engine' : 'Agent pick — a source the answer used'
  return (
    <span title={title} className="inline-flex flex-shrink-0 items-center gap-[3px]" aria-label={title} role="img">
      <span className="h-[5px] w-[5px] rounded-full bg-blurple-600 dark:bg-blurple-400" />
      {origin === 'both' && <span className="h-[5px] w-[5px] rounded-full bg-blurple-600/40 dark:bg-blurple-400/40" />}
    </span>
  )
}

/** The site's icon: the one a source gives, else the site's own `/favicon.ico`, else its initial. */
export function Favicon({ url, favicon, size = 16, initial }: {
  url: string
  favicon: string | null | undefined
  size?: number
  /** What stands in for a site without an icon, where its initial in a small box would be a box in a box. */
  initial?: ReactNode
}) {
  const [broken, setBroken] = useState(false)
  const src = favicon || (URL.canParse(url) ? new URL('/favicon.ico', url).href : null)
  if (src && !broken) {
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        onError={() => setBroken(true)}
        width={size}
        height={size}
        className="flex-shrink-0 rounded-[4px]"
        style={{ width: size, height: size }}
      />
    )
  }
  return initial ?? (
    <span
      aria-hidden
      className="flex flex-shrink-0 items-center justify-center rounded-[4px] bg-surface-100 font-mono font-semibold leading-none text-ink-secondary dark:bg-surface-800 dark:text-ink-inverse-secondary"
      style={{ width: size, height: size, fontSize: Math.max(7, size * 0.5) }}
    >
      {domainInitials(url).slice(0, 1)}
    </span>
  )
}

/** Snippets from fetched pages can carry markdown headings, rules and half a bold run; show prose only. */
function cleanSnippet(snippet: string): string {
  return snippet.replace(/(^|\s)#{1,6}\s+/g, '$1').replace(/\*\*/g, '').replace(/\s{2,}/g, ' ').trim()
}

export const rowMotion = (index: number, reduced: boolean | null) => reduced
  ? {}
  : {
      initial: { opacity: 0, y: 4 },
      animate: { opacity: 1, y: 0 },
      transition: { duration: 0.22, delay: Math.min(index, 10) * 0.015, ease: [0.16, 1, 0.3, 1] as const },
    }

/** The icon on a tile of its own, or the site's initial set large on it. */
function SiteIcon({ result, className }: { result: MergedResult; className: string }) {
  return (
    <span className={cn('flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[10px]', className)}>
      <Favicon url={result.url} favicon={result.favicon} size={22} initial={
        <span aria-hidden className="font-display text-[20px] font-medium leading-none">{domainInitials(result.url).slice(0, 1)}</span>
      } />
    </span>
  )
}

export function ResultCard({ result, index = 0 }: { result: MergedResult; index?: number }) {
  const reduced = useReducedMotion()
  const host = hostname(result.url)
  return (
    <motion.li {...rowMotion(index, reduced)} className="list-none border-t border-surface-200 first:border-t-0 dark:border-surface-800">
      <button type="button" onClick={() => openResult(result.url)} title={result.url} className="group flex w-full items-start gap-4 py-5 text-left">
        <SiteIcon result={result} className="bg-surface-100 text-ink dark:bg-surface-850 dark:text-ink-inverse" />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-[13px] text-ink-muted dark:text-ink-inverse-muted">
            <span className="truncate font-medium text-ink-secondary dark:text-ink-inverse-secondary">{host}</span>
            <ProvenanceMark origin={result.origin} />
            {result.kind === 'discussion' && <span className="flex-shrink-0">Discussion</span>}
            {result.age && <span className="ml-auto flex-shrink-0 pl-2 tabular-nums">{result.age}</span>}
          </span>
          <InlineMarkdown
            text={result.title || host}
            className="mt-1 line-clamp-2 break-words font-display text-[19px] font-medium leading-[1.2] tracking-[-0.01em] text-ink decoration-1 underline-offset-4 group-hover:underline dark:text-ink-inverse"
          />
          {result.snippet && (
            <InlineMarkdown
              text={cleanSnippet(result.snippet)}
              className="mt-1.5 line-clamp-2 text-[14px] leading-relaxed text-ink-secondary dark:text-ink-inverse-secondary"
            />
          )}
        </span>
      </button>
    </motion.li>
  )
}

/** The page's lead: the official site, or the result the agent and Oubli's engine agree on, or the best there is. */
export function LeadResult({ result, label }: { result: MergedResult; label: string }) {
  const reduced = useReducedMotion()
  const host = hostname(result.url)
  return (
    <motion.div {...rowMotion(0, reduced)}>
      <button
        type="button"
        onClick={() => openResult(result.url)}
        title={result.url}
        className="group block w-full rounded-[20px] bg-ink p-6 text-left text-ink-inverse dark:bg-ink-inverse dark:text-ink sm:p-8"
      >
        <span className="flex items-center gap-3">
          <SiteIcon result={result} className="bg-surface-0 text-ink" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14px] font-medium">{host}</span>
            <span className="block truncate text-[13px] opacity-60">{label}</span>
          </span>
          <ArrowUpRight aria-hidden strokeWidth={1.5} className="h-6 w-6 flex-shrink-0 transition-transform duration-300 ease-out-expo motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5" />
        </span>
        <InlineMarkdown
          text={result.title || host}
          className="mt-8 line-clamp-3 break-words font-display text-[28px] font-medium leading-[1.05] tracking-[-0.025em] sm:text-[36px]"
        />
        {result.snippet && (
          <InlineMarkdown text={cleanSnippet(result.snippet)} className="mt-3 line-clamp-3 max-w-[56ch] text-[15px] leading-relaxed opacity-75" />
        )}
      </button>
    </motion.div>
  )
}
