/**
 * Oubli's opening, "The Forgetting" (`#intro`, DESIGN.md § Opening).
 *
 * Oubli is French for forgetting, so the opening acts the name out with type alone:
 * 1. A ledger of what is on your mind writes itself onto the page.
 * 2. The meridian, one orange hairline, passes down it. Each line it crosses is marked with what Oubli did
 *    about it and then lifts off the page, while the count of things on your mind runs down to zero.
 *    Pointing at a line hands it over early.
 * 3. On the clear page the meridian folds into the `I` of the wordmark, the rest of the name unrolls from it,
 *    and the tagline sets. One line takes a first ask, or Enter alone opens the browser.
 *
 * No canvas, no WebGL: transforms, opacity and a short blur on a few dozen words. Reduced motion shows the last
 * frame at once. Escape or Skip leaves immediately.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { ArrowUp } from 'lucide-react'
import { INTRO_HASH, markIntroSeen, shouldPlayIntro } from '@/lib/intro'
import { BRAND } from '@/lib/brand'
import { buildSearchRonUrl, looksLikeUrl } from '@/components/chrome/UrlBar'
import { openInternalUrl } from '@/components/board/task-detail/editor/extensions/blocks/workspace'
import { useSearchStore } from '@/stores/searchStore'
import {
  LOGOTYPE_HAIRLINE_DOT,
  LOGOTYPE_HAIRLINE_HEIGHT,
  LOGOTYPE_HAIRLINE_TOP,
  LOGOTYPE_HAIRLINE_WIDTH,
  LOGOTYPE_HAIRLINE_WORD,
} from './logotype'

/** What is on your mind, and what Oubli did about it. */
const LEDGER = [
  ['Compare flights to Lisbon', 'researched'],
  ['Reply to Dana', 'drafted'],
  ['Move the 3 pm call', 'moved'],
  ['Read the lease', 'summarized'],
  ['Find the accountant’s PDF', 'found'],
  ['Plan Mom’s birthday dinner', 'planned'],
  ['Build the bake sale page', 'built'],
  ['Chase the March invoice', 'followed up'],
  ['Remember all of this', 'remembered'],
] as const

const ROW_STAGGER_MS = 110
const PILE_MS = LEDGER.length * ROW_STAGGER_MS + 900
const SWEEP_MS = 3800
/** A crossed line shows its mark, lifts off, and is gone this long after the meridian reaches it. */
const LIFT_MS = 1300
const FOLD_MS = 900
const LEAVE_MS = 620

type Phase = 'pile' | 'sweep' | 'fold' | 'ready' | 'leaving'

const STYLES = `
.oubli-opening { --ink: var(--oubli-ink); --ember: var(--oubli-ember); --expo: cubic-bezier(0.19, 1, 0.22, 1); }
.oubli-opening-row { opacity: 0; transform: translateY(12px); transition: opacity 800ms var(--expo), transform 800ms var(--expo), border-color 600ms ease; }
.oubli-opening-row[data-in='true'] { opacity: 1; transform: none; }
.oubli-opening-word { display: inline-block; white-space: pre; transition: opacity 700ms ease, filter 700ms ease, transform 900ms var(--expo); will-change: opacity, filter, transform; }
.oubli-opening-row[data-handled='true'] { border-color: transparent; transition-delay: 0ms, 0ms, 700ms; }
.oubli-opening-row[data-handled='true'] .oubli-opening-word { opacity: 0; filter: blur(7px); transform: translateY(-7px); transition-delay: calc(var(--w) * 55ms + 380ms); }
.oubli-opening-index { transition: opacity 500ms ease 300ms; }
.oubli-opening-row[data-handled='true'] .oubli-opening-index { opacity: 0; }
.oubli-opening-mark { opacity: 0; }
.oubli-opening-row[data-handled='true'] .oubli-opening-mark { animation: oubli-opening-mark ${LIFT_MS}ms ease both; }
@keyframes oubli-opening-mark { 0% { opacity: 0; transform: translateX(6px); } 16% { opacity: 1; transform: none; } 68% { opacity: 1; } 100% { opacity: 0; } }
.oubli-opening-rise { opacity: 0; transform: translateY(14px); transition: opacity 900ms var(--expo), transform 900ms var(--expo); }
.oubli-opening-rise[data-in='true'] { opacity: 1; transform: none; }
.oubli-opening-final { transition: opacity 420ms ease, filter 420ms ease, transform 520ms var(--expo); }
.oubli-opening[data-phase='leaving'] .oubli-opening-final { opacity: 0; filter: blur(8px); transform: translateY(-8px); }
.oubli-opening { transition: opacity ${LEAVE_MS}ms ease 120ms; }
.oubli-opening[data-phase='leaving'] { opacity: 0; }
@media (prefers-reduced-motion: reduce) { .oubli-opening, .oubli-opening * { transition: none !important; animation: none !important; } }
`

export function OpeningSequence({ onDone }: { onDone: () => void }) {
  const [reduce] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [phase, setPhase] = useState<Phase>(reduce ? 'ready' : 'pile')
  const [shown, setShown] = useState(reduce)
  const [handled, setHandled] = useState<readonly boolean[]>(() => LEDGER.map(() => false))
  const [meridian, setMeridian] = useState<CSSProperties>({ opacity: 0 })
  const [prompt, setPrompt] = useState('')
  const stage = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLOListElement>(null)
  const letterI = useRef<SVGPathElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const pending = useRef<string | null>(null)
  const level = useSearchStore((s) => s.level)
  const remaining = handled.filter((done) => !done).length

  const handle = useCallback((row: number) => {
    setHandled((rows) => (rows[row] ? rows : rows.map((done, index) => done || index === row)))
  }, [])

  // The app behind the stage is inert while the opening plays.
  useEffect(() => {
    const root = document.getElementById('root')
    root?.setAttribute('inert', '')
    return () => root?.removeAttribute('inert')
  }, [])

  // 1. The ledger writes itself.
  useEffect(() => {
    if (phase !== 'pile') return
    const frame = window.requestAnimationFrame(() => setShown(true))
    const timer = window.setTimeout(() => setPhase('sweep'), PILE_MS)
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearTimeout(timer)
    }
  }, [phase])

  // 2. The meridian passes down the ledger and each line it crosses is handed over.
  useLayoutEffect(() => {
    if (phase !== 'sweep') return
    const box = stage.current?.getBoundingClientRect()
    const rows = Array.from(list.current?.children ?? [])
    const first = rows[0]?.getBoundingClientRect()
    const last = rows[rows.length - 1]?.getBoundingClientRect()
    if (!box || !first || !last) return
    const top = first.top - box.top
    const bottom = last.bottom - box.top
    setMeridian({ opacity: 1, transform: `translateY(${top}px)`, transition: 'opacity 300ms ease' })
    const start = window.requestAnimationFrame(() =>
      window.requestAnimationFrame(() =>
        setMeridian({ opacity: 1, transform: `translateY(${bottom}px)`, transition: `transform ${SWEEP_MS}ms linear` }),
      ),
    )
    const timers = rows.map((row, index) => {
      const rect = row.getBoundingClientRect()
      const centre = rect.top + rect.height / 2 - box.top
      return window.setTimeout(() => handle(index), (SWEEP_MS * (centre - top)) / (bottom - top))
    })
    timers.push(window.setTimeout(() => setPhase('fold'), SWEEP_MS + LIFT_MS - 300))
    return () => {
      window.cancelAnimationFrame(start)
      timers.forEach((timer) => window.clearTimeout(timer))
    }
  }, [phase, handle])

  // 3. The meridian folds into the wordmark's I.
  useLayoutEffect(() => {
    if (phase !== 'fold') return
    const box = stage.current?.getBoundingClientRect()
    const mark = letterI.current?.getBoundingClientRect()
    if (!box || !mark) return
    const x = mark.left + mark.width / 2 - box.left
    const y = mark.top + mark.height / 2 - box.top
    setMeridian({
      opacity: 0,
      transformOrigin: `${x}px 50%`,
      transform: `translateY(${y}px) scaleX(0)`,
      transition: `transform ${FOLD_MS}ms cubic-bezier(0.76, 0, 0.24, 1), opacity 200ms ease ${FOLD_MS - 200}ms`,
    })
    const timer = window.setTimeout(() => setPhase('ready'), FOLD_MS - 250)
    return () => window.clearTimeout(timer)
  }, [phase])

  useEffect(() => {
    if (phase === 'ready' && window.matchMedia('(pointer: fine)').matches) input.current?.focus({ preventScroll: true })
  }, [phase])

  const leave = useCallback(
    (query?: string) => {
      if (phase === 'leaving') return
      pending.current = query?.trim() || null
      setPhase('leaving')
    },
    [phase],
  )

  // Leaving opens the browser, on the first ask if one was typed.
  useEffect(() => {
    if (phase !== 'leaving') return
    const timer = window.setTimeout(
      () => {
        const query = pending.current
        onDone()
        if (query) openInternalUrl(looksLikeUrl(query) ? query : buildSearchRonUrl(query, level))
      },
      reduce ? 0 : LEAVE_MS + 120,
    )
    return () => window.clearTimeout(timer)
  }, [phase, onDone, level, reduce])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        leave()
      } else if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement) && !(event.target instanceof HTMLInputElement)) {
        event.preventDefault()
        leave()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [leave])

  const submit = (event: FormEvent) => {
    event.preventDefault()
    leave(prompt)
  }

  const ledger = phase === 'pile' || phase === 'sweep'
  const arrived = phase === 'ready' || phase === 'leaving'
  const settle = (order: number): CSSProperties => ({ transitionDelay: reduce ? '0ms' : `${order * 140}ms` })

  return (
    <div
      ref={stage}
      role="dialog"
      aria-modal="true"
      aria-label={`${BRAND.name}. ${BRAND.tagline}`}
      data-phase={phase}
      className="oubli-opening fixed inset-0 z-[1000] overflow-hidden bg-surface-0 text-ink dark:bg-surface-900 dark:text-ink-inverse"
    >
      <style>{STYLES}</style>

      <button
        type="button"
        onClick={() => leave()}
        className="link-underline absolute right-6 top-6 z-10 font-mono text-[11px] uppercase tracking-[0.2em] text-ink-muted transition-colors duration-200 hover:text-ink dark:text-ink-inverse-muted dark:hover:text-ink-inverse sm:right-10 sm:top-9"
      >
        Skip
      </button>

      {/* The ledger */}
      {!reduce && (
        <div
          aria-hidden
          className="absolute inset-0 flex items-center justify-center px-6 transition-opacity duration-500 sm:px-10"
          style={{ opacity: ledger ? 1 : 0, pointerEvents: ledger ? undefined : 'none' }}
        >
          <div className="w-full max-w-[880px]">
            <div
              className="oubli-opening-rise mb-5 flex items-baseline justify-between font-mono text-[11px] uppercase tracking-[0.2em] text-ink-muted dark:text-ink-inverse-muted sm:mb-7"
              data-in={shown}
            >
              <span>{remaining ? 'On your mind' : 'Clear'}</span>
              <span className="tabular-nums text-ink dark:text-ink-inverse">{String(remaining).padStart(2, '0')}</span>
            </div>
            <ol ref={list} className="m-0 list-none border-t border-[rgb(var(--ink)/0.1)] p-0">
              {LEDGER.map(([task, done], row) => (
                <li
                  key={task}
                  data-in={shown}
                  data-handled={handled[row]}
                  onPointerEnter={() => ledger && shown && handle(row)}
                  className="oubli-opening-row flex items-baseline gap-4 border-b border-[rgb(var(--ink)/0.1)] py-[clamp(9px,1.5vh,15px)] sm:gap-7"
                  style={{ transitionDelay: handled[row] ? undefined : `${row * ROW_STAGGER_MS}ms` }}
                >
                  <span className="oubli-opening-index hidden w-6 shrink-0 font-mono text-[11px] tabular-nums text-ink-muted dark:text-ink-inverse-muted sm:inline">
                    {String(row + 1).padStart(2, '0')}
                  </span>
                  <span className="min-w-0 flex-1 font-display text-[clamp(18px,2.5vw,34px)] font-normal leading-[1.15] tracking-[-0.02em]">
                    {task.split(' ').map((word, index) => (
                      <span key={index} className="oubli-opening-word" style={{ '--w': index } as CSSProperties}>
                        {`${word} `}
                      </span>
                    ))}
                  </span>
                  <span className="oubli-opening-mark shrink-0 font-mono text-[10.5px] uppercase tracking-[0.18em] text-volt sm:text-[11px]">
                    {done}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}

      {/* The meridian */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px bg-volt" style={meridian} />

      {/* The clear page */}
      <div
        className="oubli-opening-final absolute inset-0 flex flex-col items-center justify-center px-6 text-center sm:px-10"
        style={{ visibility: ledger ? 'hidden' : 'visible' }}
      >
        <svg
          viewBox={`0 ${LOGOTYPE_HAIRLINE_TOP} ${LOGOTYPE_HAIRLINE_WIDTH} ${LOGOTYPE_HAIRLINE_HEIGHT}`}
          role="img"
          aria-label={BRAND.name}
          focusable="false"
          className="w-[clamp(220px,32vw,460px)] overflow-visible"
        >
          <path
            d={LOGOTYPE_HAIRLINE_WORD}
            fill="currentColor"
            style={{
              clipPath: arrived ? 'inset(-2% -2% -2% -2%)' : 'inset(-2% -2% -2% 100%)',
              transition: reduce ? undefined : 'clip-path 1300ms cubic-bezier(0.76, 0, 0.24, 1) 150ms',
            }}
          />
          <path
            ref={letterI}
            d={LOGOTYPE_HAIRLINE_DOT}
            className="text-volt"
            fill="currentColor"
            style={{
              transformBox: 'fill-box',
              transformOrigin: 'center',
              transform: phase === 'fold' ? 'scaleY(0)' : 'none',
              transition: reduce ? undefined : 'transform 700ms cubic-bezier(0.19, 1, 0.22, 1)',
            }}
          />
        </svg>

        <h1
          className="oubli-opening-rise mt-[clamp(28px,5vh,56px)] font-display text-[clamp(34px,5.6vw,84px)] font-normal leading-[0.98] tracking-[-0.035em]"
          data-in={arrived}
          style={settle(6)}
        >
          {BRAND.tagline}
        </h1>

        <form
          onSubmit={submit}
          className="oubli-opening-rise mt-[clamp(32px,6vh,64px)] flex w-full max-w-[520px] items-center gap-3 border-b border-[rgb(var(--ink)/0.22)] pb-3 transition-colors duration-300 focus-within:border-[rgb(var(--ink))]"
          data-in={arrived}
          style={settle(9)}
        >
          <input
            ref={input}
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="What’s on your mind?"
            aria-label="What’s on your mind?"
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 caret-[rgb(var(--oubli-ember))] border-0 bg-transparent p-0 font-sans text-[17px] text-ink outline-none ring-0 placeholder:text-ink-muted focus:outline-none focus:ring-0 focus-visible:ring-0 focus-visible:ring-offset-0 dark:text-ink-inverse dark:placeholder:text-ink-inverse-muted"
          />
          <button
            type="submit"
            aria-label={prompt.trim() ? `Ask ${BRAND.name}` : `Enter ${BRAND.name}`}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-surface-0 transition-transform duration-200 ease-smooth hover:scale-105 active:scale-95 dark:bg-ink-inverse dark:text-surface-900"
          >
            <ArrowUp className="h-4 w-4" strokeWidth={2} />
          </button>
        </form>

        <p
          className="oubli-opening-rise mt-5 font-mono text-[11px] uppercase tracking-[0.2em] text-ink-muted dark:text-ink-inverse-muted"
          data-in={arrived}
          style={settle(11)}
        >
          Or press Enter to begin
        </p>
      </div>
    </div>
  )
}

/** Mounted once beside the app: plays the opening for a first-time user, or whenever the hash becomes `#intro`. */
export function OpeningSequenceGate() {
  const [playing, setPlaying] = useState(() => {
    try {
      return shouldPlayIntro()
    } catch {
      return false
    }
  })
  useEffect(() => {
    const onHash = () => {
      if (window.location.hash === INTRO_HASH) setPlaying(true)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const done = useCallback(() => {
    try {
      markIntroSeen()
    } catch {
      /* storage unavailable: it simply plays again next time */
    }
    if (window.location.hash === INTRO_HASH) {
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
    }
    setPlaying(false)
  }, [])
  return playing ? createPortal(<OpeningSequence onDone={done} />, document.body) : null
}
