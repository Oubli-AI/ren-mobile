/**
 * Oubli Full-Bleed Meridian Opening (`#intro`, DESIGN.md § Concept Card).
 *
 * ONE unified full-bleed canvas (zero layered card-on-card mockup frames):
 * - Act I (Ignition): starts on deep smoked obsidian; an electric-orange spark drops and slices
 *   a vertical glowing meridian top-to-bottom, sweeping the Electric Orange left half open while
 *   the real-time WebGL2 sculptural dark-matter fluid blooms into 3D volume.
 * - Act II (Choreographed & Interactive Chapters): 4 kinetic chapters (`discover`, `squad`,
 *   `execute`, `oubli`) with custom live SVG motion geometry, morphing 3D dark-matter formations,
 *   a moving meridian axis, click-anywhere electric-orange shockwave ripples, cursor-velocity
 *   fluid shear, interactive right-edge vertical scrubber rail, and a LIVE interactive smoked-glass
 *   command bar where you can type a real prompt right inside the opening.
 * - Act III (Parting Handoff): clicking `( ▸ )`, `enter oubli`, or submitting a prompt ignites
 *   the meridian seam and slides both full-bleed curtains apart directly into the live browser.
 *
 * Reduced motion displays the full-bleed editorial state still. Escape skips immediately.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Play, Search } from 'lucide-react'
import { INTRO_HASH, markIntroSeen, shouldPlayIntro } from '@/lib/intro'
import { buildSearchRonUrl, looksLikeUrl } from '@/components/chrome/UrlBar'
import { openInternalUrl } from '@/components/board/task-detail/editor/extensions/blocks/workspace'
import { useSearchStore } from '@/stores/searchStore'
import { DarkMatterCanvas } from './DarkMatterCanvas'
import { OubliMark } from './RenMark'
import { OubliWordmark } from './RenWordmark'

const EXPO_OUT = [0.19, 1, 0.22, 1] as const
const EXPO_IN_OUT = [0.76, 0, 0.24, 1] as const
const CHAPTER_MS = 4600

interface ChapterSpec {
  id: 'discover' | 'squad' | 'execute' | 'oubli'
  index: string
  nav: string
  headline: string
  detail: string
  meridianPct: number
  shaderScale: number
  ember: number
}

const CHAPTERS: readonly ChapterSpec[] = [
  {
    id: 'discover',
    index: '01',
    nav: 'discover',
    headline: 'Forget the noise.',
    detail: 'Curated signal distilled in real time.',
    meridianPct: 50,
    shaderScale: 1.02,
    ember: 1.05,
  },
  {
    id: 'squad',
    index: '02',
    nav: 'squad',
    headline: 'Agents in silent formation.',
    detail: 'Research, synthesis, and execution beside every tab.',
    meridianPct: 48,
    shaderScale: 0.98,
    ember: 1.15,
  },
  {
    id: 'execute',
    index: '03',
    nav: 'execute',
    headline: 'From thought to shipped.',
    detail: 'Projects, documents, and builds locked into one flow.',
    meridianPct: 52,
    shaderScale: 0.95,
    ember: 1.18,
  },
  {
    id: 'oubli',
    index: '04',
    nav: 'oubli',
    headline: 'Forget the busywork.',
    detail: 'Type anything below — or step straight inside.',
    meridianPct: 50,
    shaderScale: 1.04,
    ember: 1.12,
  },
] as const

const LETTERS = ['O', 'U', 'B', 'L', 'I'] as const
const SAMPLE_PROMPTS = [
  'Ask Oubli anything…',
  'Research solid-state battery breakthroughs…',
  'Build an editorial portfolio in 60 seconds…',
] as const

function MatrixGridIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 18 18" className={className} fill="currentColor" aria-hidden focusable="false">
      {[2, 8, 14].map((y) =>
        [2, 8, 14].map((x) => <rect key={`${x}-${y}`} x={x} y={y} width="2.2" height="2.2" rx="0.5" />),
      )}
    </svg>
  )
}

/**
 * Live geometric kinetic motion visualizer per chapter, floating seamlessly directly over
 * the full-bleed background around the sculptural dark matter (never boxed inside a card).
 */
function ChapterKinematics({ chapterId, reduce }: { chapterId: ChapterSpec['id']; reduce: boolean }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center overflow-hidden">
      <AnimatePresence mode="wait">
        {chapterId === 'discover' && (
          <motion.svg
            key="kin-discover"
            viewBox="0 0 800 800"
            className="h-[min(86vh,780px)] w-[min(86vh,780px)] opacity-85"
            initial={reduce ? false : { opacity: 0, scale: 0.9 }}
            animate={{ opacity: 0.85, scale: 1 }}
            {...(reduce ? {} : { exit: { opacity: 0, scale: 1.06 } })}
            transition={{ duration: 0.65, ease: EXPO_OUT }}
          >
            {/* Outer precision telemetry ring rotating gently */}
            <motion.circle
              cx="400"
              cy="400"
              r="318"
              fill="none"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="1"
              strokeDasharray="4 10"
              {...(reduce ? {} : { animate: { rotate: 360 } })}
              transition={{ duration: 48, repeat: Infinity, ease: 'linear' }}
              style={{ transformOrigin: '400px 400px' }}
            />
            {/* Scanning electric-orange radar arc */}
            <motion.circle
              cx="400"
              cy="400"
              r="268"
              fill="none"
              stroke="#FF832B"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeDasharray="130 1600"
              {...(reduce ? {} : { animate: { rotate: [0, 360] } })}
              transition={{ duration: 9, repeat: Infinity, ease: 'linear' }}
              style={{ transformOrigin: '400px 400px' }}
            />
            {/* Crosshair meridian ticks */}
            <line x1="400" y1="54" x2="400" y2="86" stroke="rgba(255,255,255,0.38)" strokeWidth="1" />
            <line x1="400" y1="714" x2="400" y2="746" stroke="rgba(255,255,255,0.38)" strokeWidth="1" />
            <line x1="54" y1="400" x2="86" y2="400" stroke="rgba(17,17,20,0.45)" strokeWidth="1" />
            <line x1="714" y1="400" x2="746" y2="400" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
            {/* Orbiting signal beacon */}
            <motion.g
              {...(reduce ? {} : { animate: { rotate: 360 } })}
              transition={{ duration: 16, repeat: Infinity, ease: 'linear' }}
              style={{ transformOrigin: '400px 400px' }}
            >
              <circle cx="400" cy="82" r="4" fill="#FF832B" />
              <circle cx="400" cy="82" r="10" fill="none" stroke="#FF832B" strokeOpacity="0.45" strokeWidth="1" />
            </motion.g>
          </motion.svg>
        )}

        {chapterId === 'squad' && (
          <motion.svg
            key="kin-squad"
            viewBox="0 0 800 800"
            className="h-[min(86vh,780px)] w-[min(86vh,780px)]"
            initial={reduce ? false : { opacity: 0, scale: 0.92 }}
            animate={{ opacity: 0.9, scale: 1 }}
            {...(reduce ? {} : { exit: { opacity: 0, scale: 1.06 } })}
            transition={{ duration: 0.65, ease: EXPO_OUT }}
          >
            {/* Synchronized constellation of 5 specialist nodes orbiting the dark matter */}
            {[
              { x: 168, y: 230, label: 'RESEARCH', delay: 0.05 },
              { x: 642, y: 214, label: 'SYNTHESIS', delay: 0.14 },
              { x: 678, y: 468, label: 'BUILD', delay: 0.22 },
              { x: 540, y: 656, label: 'VERIFY', delay: 0.30 },
              { x: 156, y: 548, label: 'MEMORY', delay: 0.38 },
            ].map((node) => (
              <motion.g
                key={node.label}
                initial={reduce ? false : { opacity: 0, scale: 0.7 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.55, delay: node.delay, ease: EXPO_OUT }}
              >
                {/* Connecting vector hairline to core */}
                <motion.line
                  x1="400"
                  y1="400"
                  x2={node.x}
                  y2={node.y}
                  stroke={node.x < 340 ? 'rgba(17,17,20,0.34)' : 'rgba(255,255,255,0.22)'}
                  strokeWidth="1"
                  strokeDasharray="3 5"
                  initial={reduce ? false : { pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.7, delay: node.delay, ease: EXPO_OUT }}
                />
                {/* Traveling light packet along vector */}
                {!reduce && (
                  <motion.circle
                    r="2.5"
                    fill="#FF832B"
                    initial={{ cx: 400, cy: 400, opacity: 0 }}
                    animate={{
                      cx: [400, node.x, 400],
                      cy: [400, node.y, 400],
                      opacity: [0, 1, 0],
                    }}
                    transition={{
                      duration: 3.2,
                      delay: node.delay * 2,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                  />
                )}
                <circle
                  cx={node.x}
                  cy={node.y}
                  r="5.5"
                  fill={node.x < 340 ? '#111114' : '#FF832B'}
                />
                <circle
                  cx={node.x}
                  cy={node.y}
                  r="13"
                  fill="none"
                  stroke={node.x < 340 ? 'rgba(17,17,20,0.35)' : 'rgba(255,131,43,0.45)'}
                  strokeWidth="1"
                />
                <text
                  x={node.x}
                  y={node.y + 27}
                  textAnchor="middle"
                  fill={node.x < 340 ? 'rgba(17,17,20,0.72)' : 'rgba(245,243,239,0.72)'}
                  fontSize="9.5"
                  letterSpacing="2.4"
                  fontFamily="Fragment Mono, monospace"
                >
                  {node.label}
                </text>
              </motion.g>
            ))}
          </motion.svg>
        )}

        {chapterId === 'execute' && (
          <motion.svg
            key="kin-execute"
            viewBox="0 0 800 800"
            className="h-[min(86vh,780px)] w-[min(86vh,780px)]"
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 0.9 }}
            {...(reduce ? {} : { exit: { opacity: 0 } })}
            transition={{ duration: 0.55, ease: EXPO_OUT }}
          >
            {/* Three architectural drafting frames sliding into lock around the dark matter */}
            {[0, 1, 2].map((i) => (
              <motion.rect
                key={i}
                x={148 + i * 28}
                y={192 + i * 24}
                width={504 - i * 56}
                height={416 - i * 48}
                rx="6"
                fill="none"
                stroke={i === 1 ? 'rgba(255,131,43,0.52)' : 'rgba(255,255,255,0.16)'}
                strokeWidth={i === 1 ? '1.3' : '1'}
                initial={reduce ? false : { opacity: 0, x: (i - 1) * 48, y: (i - 1) * -28 }}
                animate={{ opacity: 1, x: 0, y: 0 }}
                transition={{ duration: 0.85, delay: i * 0.1, ease: EXPO_OUT }}
              />
            ))}
            {/* Kinetic scanning hairline */}
            {!reduce && (
              <motion.line
                x1="176"
                x2="624"
                stroke="rgba(255,131,43,0.65)"
                strokeWidth="1.2"
                initial={{ y1: 220, y2: 220, opacity: 0 }}
                animate={{ y1: [220, 580, 220], y2: [220, 580, 220], opacity: [0.15, 0.85, 0.15] }}
                transition={{ duration: 4.4, repeat: Infinity, ease: 'easeInOut' }}
              />
            )}
          </motion.svg>
        )}

        {chapterId === 'oubli' && (
          <motion.svg
            key="kin-oubli"
            viewBox="0 0 800 800"
            className="h-[min(86vh,780px)] w-[min(86vh,780px)]"
            initial={reduce ? false : { opacity: 0, scale: 0.92 }}
            animate={{ opacity: 0.78, scale: 1 }}
            {...(reduce ? {} : { exit: { opacity: 0, scale: 1.06 } })}
            transition={{ duration: 0.75, ease: EXPO_OUT }}
          >
            {/* Pure focused eclipse aperture framing the finale */}
            <motion.circle
              cx="400"
              cy="400"
              r="292"
              fill="none"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="1"
              initial={reduce ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.1, ease: EXPO_OUT }}
            />
            <motion.circle
              cx="400"
              cy="400"
              r="292"
              fill="none"
              stroke="#FF832B"
              strokeWidth="1.6"
              strokeDasharray="90 1800"
              {...(reduce ? {} : { animate: { rotate: 360 } })}
              transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}
              style={{ transformOrigin: '400px 400px' }}
            />
          </motion.svg>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Auto-typing ghost placeholder inside the interactive command bar when idle. */
function GhostPrompt({ active }: { active: boolean }) {
  const [promptIdx, setPromptIdx] = useState(0)
  const [chars, setChars] = useState(0)
  const text = SAMPLE_PROMPTS[promptIdx] ?? SAMPLE_PROMPTS[0]

  useEffect(() => {
    if (!active) return
    if (chars < text.length) {
      const t = window.setTimeout(() => setChars((c) => c + 1), chars === 0 ? 380 : 34)
      return () => window.clearTimeout(t)
    }
    const pause = window.setTimeout(() => {
      setChars(0)
      setPromptIdx((i) => (i + 1) % SAMPLE_PROMPTS.length)
    }, 1900)
    return () => window.clearTimeout(pause)
  }, [active, chars, text])

  return (
    <span aria-hidden className="pointer-events-none flex items-center text-white/55">
      <span className="truncate">{text.slice(0, chars)}</span>
      <span className="ml-0.5 inline-block h-4 w-[1.5px] animate-pulse bg-[#FF832B]" />
    </span>
  )
}

interface Ripple {
  id: number
  x: number
  y: number
}

export function OpeningSequence({ onDone }: { onDone: () => void }) {
  const reduce = useReducedMotion() ?? false
  const [ignited, setIgnited] = useState(reduce)
  const [chapter, setChapter] = useState(0)
  const [autoAdvance, setAutoAdvance] = useState(!reduce)
  const [leaving, setLeaving] = useState<'part' | 'skip' | null>(null)
  const [pulseSignal, setPulseSignal] = useState(0)
  const [ripples, setRipples] = useState<Ripple[]>([])
  const [prompt, setPrompt] = useState('')
  const [promptFocused, setPromptFocused] = useState(false)
  const [magnetic, setMagnetic] = useState({ x: 0, y: 0 })
  const pendingQueryRef = useRef<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const level = useSearchStore((s) => s.level)

  const current: ChapterSpec = CHAPTERS[chapter] ?? CHAPTERS[0]!
  const meridianPct = ignited ? current.meridianPct : 0

  // Act I ignition sequence: vertical orange spark slices down, then sweeps meridian open
  useEffect(() => {
    if (reduce) {
      setIgnited(true)
      return
    }
    const t = window.setTimeout(() => setIgnited(true), 240)
    return () => window.clearTimeout(t)
  }, [reduce])

  // Auto-choreograph through chapters 0 -> 1 -> 2 -> 3, stopping cleanly on interactive finale (04)
  useEffect(() => {
    if (!ignited || !autoAdvance || leaving || promptFocused || prompt.trim()) return
    if (chapter >= CHAPTERS.length - 1) return
    const timer = window.setTimeout(() => {
      setChapter((idx) => Math.min(CHAPTERS.length - 1, idx + 1))
      setPulseSignal((n) => n + 1)
    }, CHAPTER_MS)
    return () => window.clearTimeout(timer)
  }, [ignited, autoAdvance, chapter, leaving, promptFocused, prompt])

  const selectChapter = useCallback((idx: number) => {
    setAutoAdvance(false)
    setChapter(idx)
    setPulseSignal((n) => n + 1)
  }, [])

  const enter = useCallback(
    (query?: string) => {
      if (leaving) return
      if (query?.trim()) pendingQueryRef.current = query.trim()
      setPulseSignal((n) => n + 1)
      setLeaving(reduce ? 'skip' : 'part')
    },
    [leaving, reduce],
  )

  const skip = useCallback(() => {
    if (leaving) return
    setLeaving('skip')
  }, [leaving])

  // Complete exit callback & navigate if the user typed a live prompt inside the opening
  useEffect(() => {
    if (!leaving) return
    const ms = leaving === 'part' ? 880 : 260
    const timer = window.setTimeout(() => {
      const q = pendingQueryRef.current
      onDone()
      if (q) {
        const target = looksLikeUrl(q) ? q : buildSearchRonUrl(q, level)
        openInternalUrl(target)
      }
    }, ms)
    return () => window.clearTimeout(timer)
  }, [leaving, onDone, level])

  // Keyboard navigation
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        skip()
      } else if (
        event.key === 'Enter' &&
        !(event.target instanceof HTMLButtonElement) &&
        !(event.target instanceof HTMLInputElement)
      ) {
        event.preventDefault()
        enter()
      } else if (!(event.target instanceof HTMLInputElement)) {
        if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
          event.preventDefault()
          selectChapter((chapter + 1) % CHAPTERS.length)
        } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
          event.preventDefault()
          selectChapter((chapter - 1 + CHAPTERS.length) % CHAPTERS.length)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enter, skip, selectChapter, chapter])

  // Keep the app behind the stage inert while open
  useEffect(() => {
    const root = document.getElementById('root')
    root?.setAttribute('inert', '')
    return () => root?.removeAttribute('inert')
  }, [])

  // Interactive click-anywhere shockwave ripple on the dark matter canvas
  const handleStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (reduce || leaving) return
    const target = e.target as HTMLElement | null
    if (target?.closest('button, input, form, nav')) return
    const id = Date.now() + Math.random()
    setRipples((prev) => [...prev.slice(-3), { id, x: e.clientX, y: e.clientY }])
    setPulseSignal((n) => n + 1)
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id))
    }, 900)
  }

  const handlePromptSubmit = (e: FormEvent) => {
    e.preventDefault()
    enter(prompt)
  }

  return (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to Oubli"
      onPointerDown={handleStagePointerDown}
      className="fixed inset-0 z-[400] flex h-screen w-screen select-none flex-col justify-between overflow-hidden bg-[#0E0F14] text-[#F5F3EF]"
      initial={{ opacity: reduce ? 1 : 0 }}
      animate={{ opacity: leaving === 'skip' ? 0 : 1 }}
      transition={{ duration: leaving === 'skip' ? 0.25 : 0.38, ease: EXPO_OUT }}
    >
      {/* ── ONE SINGLE FULL-BLEED MERIDIAN BACKGROUND (ZERO LAYERED CARDS) ───── */}
      {/* Left half: Electric Orange — sweeps open on ignition, glides gently per chapter, parts left on exit */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0"
        style={{
          background:
            'radial-gradient(95% 85% at 14% 16%, rgba(255,210,128,0.24), transparent 58%), linear-gradient(155deg, #FF9C2E 0%, #FA7314 52%, #EA5208 100%)',
        }}
        initial={reduce ? { width: '50%' } : { width: '0%' }}
        animate={
          leaving === 'part'
            ? { x: '-105%', width: `${meridianPct}%` }
            : { x: '0%', width: `${meridianPct}%` }
        }
        transition={{
          width: { duration: 1.05, ease: EXPO_IN_OUT },
          x: { duration: 0.82, delay: 0.06, ease: EXPO_IN_OUT },
        }}
      />

      {/* Right half: Velvety Smoked Obsidian — parts right on exit */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0"
        style={{
          background:
            'radial-gradient(85% 75% at 86% 18%, rgba(255,255,255,0.04), transparent 60%), radial-gradient(70% 60% at 62% 94%, rgba(255,107,26,0.08), transparent 65%), linear-gradient(160deg, #1E2027 0%, #13151B 52%, #0B0C10 100%)',
        }}
        initial={reduce ? { width: '50%' } : { width: '100%' }}
        animate={
          leaving === 'part'
            ? { x: '105%', width: `${100 - meridianPct}%` }
            : { x: '0%', width: `${100 - meridianPct}%` }
        }
        transition={{
          width: { duration: 1.05, ease: EXPO_IN_OUT },
          x: { duration: 0.82, delay: 0.06, ease: EXPO_IN_OUT },
        }}
      />

      {/* Live incandescent meridian seam line tracing the exact split boundary */}
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 z-10 w-px -translate-x-1/2"
        style={{
          background:
            leaving === 'part'
              ? 'linear-gradient(180deg, transparent, #FF9933, #FF6B1A, #FF9933, transparent)'
              : 'linear-gradient(180deg, rgba(255,255,255,0.22), rgba(255,131,43,0.45), rgba(255,255,255,0.12))',
          boxShadow: leaving === 'part' ? '0 0 32px 4px rgba(255,107,26,0.9)' : 'none',
        }}
        initial={reduce ? { left: '50%', scaleY: 1, opacity: 0.55 } : { left: '50%', scaleY: 0, opacity: 1 }}
        animate={
          leaving === 'part'
            ? { left: `${meridianPct}%`, scaleY: 1, opacity: [1, 1, 0] }
            : { left: `${meridianPct}%`, scaleY: 1, opacity: 0.55 }
        }
        transition={{
          left: { duration: 1.05, ease: EXPO_IN_OUT },
          scaleY: { duration: 0.6, ease: EXPO_OUT },
          opacity: { duration: leaving === 'part' ? 0.55 : 0.8 },
        }}
      />

      {/* Interactive click-anywhere shockwave rings */}
      <div aria-hidden className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
        {ripples.map((r) => (
          <motion.span
            key={r.id}
            style={{ left: r.x, top: r.y }}
            className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#FF9933]/75"
            initial={{ width: 12, height: 12, opacity: 0.9 }}
            animate={{ width: 320, height: 320, opacity: 0 }}
            transition={{ duration: 0.85, ease: EXPO_OUT }}
          />
        ))}
      </div>

      {/* ── FULL-BLEED KINETIC VECTOR OVERLAY + LIVE WEBGL2 DARK MATTER ──────── */}
      <ChapterKinematics chapterId={current.id} reduce={reduce} />

      <motion.div
        animate={leaving === 'part' ? { opacity: 0, scale: 1.14 } : { opacity: 1, scale: 1 }}
        transition={{ duration: 0.55, ease: EXPO_OUT }}
        className="pointer-events-none absolute inset-0 z-10"
      >
        <DarkMatterCanvas
          interactive={!reduce}
          still={reduce}
          ignite={!reduce}
          mode={chapter}
          meridianX={meridianPct / 100}
          scale={current.shaderScale}
          emberIntensity={current.ember}
          pulseSignal={pulseSignal}
        />
      </motion.div>

      {/* Electron top window drag strip */}
      <div className="drag-region absolute inset-x-0 top-0 z-30 h-10" />

      {/* ── TOP EDITORIAL BAR (FOUR-CORNER FRAME, DIRECTLY ON FULL-BLEED CANVAS) */}
      <motion.header
        animate={leaving === 'part' ? { opacity: 0, y: -14 } : { opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: EXPO_OUT }}
        className="relative z-30 flex items-start justify-between px-8 pt-8 sm:px-14 sm:pt-11"
      >
        {/* Top-left: dark-matter split Oubli mark + thin architectural logotype */}
        <motion.div
          initial={reduce ? false : { opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.7, delay: 0.32, ease: EXPO_OUT }}
          className="flex items-center gap-3.5"
        >
          <OubliMark className="h-8 w-8 shadow-[0_8px_22px_-4px_rgba(0,0,0,0.4)]" />
          <div className="flex flex-col">
            <OubliWordmark className="text-[22px] text-[#111114]" dotClassName="text-white" />
            <span className="mt-1 font-mono text-[9.5px] uppercase tracking-[0.22em] text-[#111114]/70">
              agentic browser
            </span>
          </div>
        </motion.div>

        {/* Top-right: hairline rule + interactive chapter navigation + 3x3 precision dot matrix */}
        <motion.nav
          aria-label="Oubli chapters"
          initial={reduce ? false : { opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.7, delay: 0.36, ease: EXPO_OUT }}
          className="no-drag flex items-center gap-6 sm:gap-8"
        >
          <span aria-hidden className="hidden h-px w-12 bg-white/35 md:inline-block" />
          <div className="flex items-center gap-5 sm:gap-7">
            {CHAPTERS.map((item, idx) => {
              const active = idx === chapter
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectChapter(idx)}
                  className="group relative py-1 font-sans text-[12.5px] tracking-[0.04em] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF832B]"
                >
                  <span
                    className={`block transition-all duration-200 ${
                      active
                        ? 'font-semibold text-[#FF832B]'
                        : 'font-medium text-white/65 group-hover:-translate-y-px group-hover:text-white'
                    }`}
                  >
                    {item.nav}
                  </span>
                  <span
                    aria-hidden
                    className={`absolute inset-x-0 bottom-0 h-[1.5px] origin-left bg-[#FF832B] transition-transform duration-300 ease-smooth ${
                      active ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'
                    }`}
                  />
                </button>
              )
            })}
          </div>
          <button
            type="button"
            onClick={() => enter()}
            title="Enter Oubli"
            aria-label="Enter Oubli"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/80 backdrop-blur-md transition-all duration-200 hover:border-[#FF832B]/50 hover:bg-[#FF6B1A]/15 hover:text-[#FF832B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF832B]"
          >
            <MatrixGridIcon className="h-4 w-4" />
          </button>
        </motion.nav>
      </motion.header>

      {/* ── CENTER MONUMENTAL MASTHEAD + INTERACTIVE COMMAND BAR ─────────────── */}
      <motion.div
        animate={leaving === 'part' ? { opacity: 0, scale: 1.05 } : { opacity: 1, scale: 1 }}
        transition={{ duration: 0.45, ease: EXPO_OUT }}
        className="relative z-30 flex flex-col items-center justify-center px-6 text-center"
      >
        {/* Masked kinetic O U B L I masthead floating across the dark matter */}
        <h1
          aria-label="Oubli"
          className="pointer-events-none flex items-center justify-center overflow-hidden py-2 font-masthead text-[clamp(36px,6.2vw,84px)] font-extralight uppercase leading-none text-[#F7F5F0] drop-shadow-[0_6px_28px_rgba(0,0,0,0.52)]"
        >
          {LETTERS.map((char, idx) => (
            <motion.span
              key={char}
              initial={reduce ? false : { opacity: 0, y: '110%' }}
              animate={{ opacity: 1, y: '0%' }}
              transition={{ duration: 0.85, delay: 0.34 + idx * 0.065, ease: EXPO_OUT }}
              className={idx < LETTERS.length - 1 ? 'mr-[0.44em] sm:mr-[0.66em]' : ''}
            >
              {char}
            </motion.span>
          ))}
        </h1>

        {/* Animated chapter statement */}
        <div className="pointer-events-none mt-4 h-14 overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={current.id}
              initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              {...(reduce ? {} : { exit: { opacity: 0, y: -10 } })}
              transition={{ duration: 0.32, ease: EXPO_OUT }}
              className="flex flex-col items-center"
            >
              <p className="font-display text-[17px] font-semibold tracking-[-0.01em] text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.8)] sm:text-[19px]">
                {current.headline}
              </p>
              <p className="mt-1 font-mono text-[11px] tracking-[0.12em] text-white/70 drop-shadow-[0_1px_10px_rgba(0,0,0,0.9)]">
                {current.detail}
              </p>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* LIVE INTERACTIVE SMOKED-GLASS COMMAND BAR (appears on finale or when user interacts) */}
        <motion.form
          onSubmit={handlePromptSubmit}
          initial={reduce ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.65, ease: EXPO_OUT }}
          className="no-drag mt-6 w-full max-w-[500px]"
        >
          <div
            className={`group relative flex h-12 items-center gap-3 rounded-full border px-4 backdrop-blur-xl transition-all duration-250 ease-smooth ${
              promptFocused
                ? 'border-[#FF832B]/85 bg-[#12141A]/85 shadow-[0_18px_50px_-12px_rgba(255,107,26,0.45),inset_0_1px_0_rgba(255,255,255,0.14)]'
                : 'border-white/15 bg-[#12141A]/68 shadow-[0_18px_46px_-14px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.1)] hover:border-white/25 hover:bg-[#14161D]/78'
            }`}
          >
            <Search
              className={`h-4 w-4 shrink-0 transition-colors duration-200 ${
                promptFocused ? 'text-[#FF832B]' : 'text-white/55'
              }`}
              strokeWidth={2}
              aria-hidden
            />
            <div className="relative flex min-w-0 flex-1 items-center text-[13.5px]">
              {!prompt && !promptFocused && (
                <div className="pointer-events-none absolute inset-0 flex items-center">
                  <GhostPrompt active={!reduce && !promptFocused && !prompt} />
                </div>
              )}
              <input
                ref={inputRef}
                type="text"
                value={prompt}
                onChange={(e) => {
                  setPrompt(e.target.value)
                  setAutoAdvance(false)
                }}
                onFocus={() => {
                  setPromptFocused(true)
                  setAutoAdvance(false)
                  setChapter(CHAPTERS.length - 1)
                }}
                onBlur={() => setPromptFocused(false)}
                aria-label="Search the web or ask Oubli"
                placeholder={promptFocused ? 'Type a search, URL, or task for Oubli…' : ''}
                className="h-full w-full bg-transparent text-[#F5F3EF] outline-none placeholder:text-white/45 focus-visible:ring-0 focus-visible:ring-offset-0"
              />
            </div>
            <button
              type="submit"
              aria-label={prompt.trim() ? 'Launch Oubli with prompt' : 'Enter Oubli'}
              className="oubli-cta flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 font-sans text-[12px] font-semibold text-[#101115]"
            >
              <span>{prompt.trim() ? 'Go' : 'Enter'}</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.4} />
            </button>
          </div>
        </motion.form>
      </motion.div>

      {/* ── INTERACTIVE RIGHT-EDGE PRECISION SCRUBBER RAIL (Motivator homage) ── */}
      <motion.aside
        aria-label="Chapter scrubber"
        animate={leaving === 'part' ? { opacity: 0, x: 16 } : { opacity: 1, x: 0 }}
        transition={{ duration: 0.4, ease: EXPO_OUT }}
        className="no-drag absolute right-7 top-1/2 z-30 hidden -translate-y-1/2 flex-col items-center gap-3 sm:flex"
      >
        {CHAPTERS.map((item, idx) => {
          const active = idx === chapter
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectChapter(idx)}
              aria-label={`Jump to ${item.nav}`}
              title={`${item.index} ${item.nav}`}
              className="group flex items-center gap-2 py-1 focus-visible:outline-none"
            >
              <span
                className={`font-mono text-[9.5px] tabular-nums tracking-[0.14em] transition-all duration-200 ${
                  active
                    ? 'translate-x-0 text-[#FF832B] opacity-100'
                    : 'translate-x-1 text-white/40 opacity-0 group-hover:translate-x-0 group-hover:opacity-100'
                }`}
              >
                {item.index}
              </span>
              <span
                className={`block rounded-full transition-all duration-300 ease-smooth ${
                  active
                    ? 'h-8 w-[3px] bg-gradient-to-b from-[#FFA763] to-[#FF6B1A] shadow-[0_0_12px_rgba(255,107,26,0.85)]'
                    : 'h-3 w-[2px] bg-white/25 group-hover:h-5 group-hover:bg-white/60'
                }`}
              />
            </button>
          )
        })}
      </motion.aside>

      {/* ── BOTTOM MERIDIAN AXIS (DIRECTLY ON THE FULL-BLEED CANVAS) ─────────── */}
      <motion.footer
        animate={leaving === 'part' ? { opacity: 0, y: 18 } : { opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: EXPO_OUT }}
        className="relative z-30 flex items-center justify-between px-8 pb-8 sm:px-14 sm:pb-10"
      >
        {/* Bottom-left subtle interaction hint on orange field */}
        <span className="hidden font-mono text-[10px] uppercase tracking-[0.18em] text-[#111114]/65 lg:inline-block">
          click dark matter · pulse
        </span>

        {/* Center meridian axis: skip intro ——— ( ▸ ) ——— enter oubli */}
        <div className="no-drag mx-auto grid w-full max-w-[460px] grid-cols-[1fr_auto_1fr] items-center gap-4">
          <div className="flex items-center justify-end gap-3.5">
            <button
              type="button"
              onClick={skip}
              className="font-sans text-[12.5px] font-semibold tracking-[0.03em] text-[#111114]/80 transition-colors duration-150 hover:text-[#111114] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#111114]"
            >
              skip intro
            </button>
            <span aria-hidden className="h-px w-8 bg-[#111114]/35 sm:w-12" />
          </div>

          {/* Magnetic center meridian trigger with live circular beat countdown ring */}
          <motion.button
            type="button"
            onClick={() => enter()}
            aria-label="Enter Oubli"
            title="Enter Oubli (Enter)"
            onPointerMove={(e) => {
              if (reduce) return
              const r = e.currentTarget.getBoundingClientRect()
              setMagnetic({
                x: (e.clientX - (r.left + r.width / 2)) * 0.25,
                y: (e.clientY - (r.top + r.height / 2)) * 0.25,
              })
            }}
            onPointerLeave={() => setMagnetic({ x: 0, y: 0 })}
            animate={{ x: magnetic.x, y: magnetic.y }}
            {...(reduce ? {} : { whileHover: { scale: 1.1 }, whileTap: { scale: 0.93 } })}
            transition={{ type: 'spring', stiffness: 320, damping: 20 }}
            className="group relative flex h-13 w-13 h-[52px] w-[52px] items-center justify-center rounded-full bg-[#FAF9F7] text-[#F05206] shadow-[0_14px_38px_-6px_rgba(0,0,0,0.6),0_0_30px_-4px_rgba(255,107,26,0.65)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#FF832B]/75"
          >
            {/* Live animated chapter progress ring */}
            <svg
              aria-hidden
              viewBox="0 0 60 60"
              className="pointer-events-none absolute -inset-1.5 h-[64px] w-[64px] -rotate-90"
            >
              <circle cx="30" cy="30" r="28" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1.2" />
              {!reduce && autoAdvance && chapter < CHAPTERS.length - 1 && (
                <motion.circle
                  key={`ring-${chapter}`}
                  cx="30"
                  cy="30"
                  r="28"
                  fill="none"
                  stroke="#FF832B"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: CHAPTER_MS / 1000, ease: 'linear' }}
                />
              )}
            </svg>
            <Play className="h-4 w-4 translate-x-[1.5px] fill-current transition-transform duration-200 group-hover:translate-x-[2.5px]" />
          </motion.button>

          <div className="flex items-center justify-start gap-3.5">
            <span aria-hidden className="h-px w-8 bg-white/30 sm:w-12" />
            <button
              type="button"
              onClick={() => enter()}
              className="link-underline font-sans text-[12.5px] font-semibold tracking-[0.03em] text-[#F5F3EF]/90 transition-colors duration-150 hover:text-[#FF832B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF832B]"
            >
              enter oubli
            </button>
          </div>
        </div>

        {/* Bottom-right chapter telemetry */}
        <span className="hidden font-mono text-[10px] tabular-nums uppercase tracking-[0.18em] text-white/45 lg:inline-block">
          {current.index} / 0{CHAPTERS.length}
        </span>
      </motion.footer>
    </motion.div>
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
