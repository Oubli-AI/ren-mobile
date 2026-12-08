/**
 * The opening sequence a first-time user sees (docs/brand.md § Opening), played once over the first screen:
 *
 * 1. Each word of the sidebar after Home is acted out by its own SVG scene (OpeningScenes.tsx), one after another.
 * 2. Home lands: the "ren" outlines draw and fill, the dot drops in, the search box opens and types its prompt, and the
 *    line says what having all of it brings: "More life. Less everything else."
 * 3. "Let's go" (or Enter) floods the screen in blurple from the dot and fades into the app; Skip or Esc leaves at once,
 *    and Enter during the scenes jumps to Home.
 *
 * Reduced motion shows Home without movement. `#intro` replays it (src/lib/intro.ts).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Search } from 'lucide-react'
import { INTRO_HASH, markIntroSeen, shouldPlayIntro } from '@/lib/intro'
import { LOGOTYPE_DOT, LOGOTYPE_HEIGHT, LOGOTYPE_REN, LOGOTYPE_TOP, LOGOTYPE_WIDTH } from './logotype'
import { OPENING_SCENES, OpeningAmbient, OpeningDefs } from './OpeningScenes'

const SCENE_MS = 1700
const PROMPT = 'Ask me anything. I dare you.'
const EXPO_OUT = [0.19, 1, 0.22, 1] as const
const EXPO_IN = [0.7, 0, 0.84, 0] as const
const VOLT = '#8D98FE'
/* ren-display's cut, written out: the opening keeps its own sizes where a page restyles ren-display. */
const DISPLAY = 'font-display font-extrabold tracking-[-0.045em] [font-stretch:86%] [font-optical-sizing:auto]'

export function OpeningSequence({ onDone }: { onDone: () => void }) {
  const reduce = useReducedMotion() ?? false
  const [scene, setScene] = useState(reduce ? OPENING_SCENES.length : 0)
  const [leaving, setLeaving] = useState<'flood' | 'skip' | null>(null)
  const [flood, setFlood] = useState<{ x: number; y: number; radius: number } | null>(null)
  const dotRef = useRef<SVGPathElement>(null)
  const home = scene >= OPENING_SCENES.length
  const current = OPENING_SCENES[scene]

  useEffect(() => {
    if (home) return
    const timer = window.setTimeout(() => setScene((index) => index + 1), SCENE_MS)
    return () => window.clearTimeout(timer)
  }, [scene, home])

  const go = useCallback(() => {
    if (leaving) return
    const rect = dotRef.current?.getBoundingClientRect()
    if (reduce || !rect) { setLeaving('skip'); return }
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) + 24
    setFlood({ x, y, radius })
    setLeaving('flood')
  }, [leaving, reduce])
  const skip = useCallback(() => { if (!leaving) setLeaving('skip') }, [leaving])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); skip() }
      else if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault()
        if (home) go(); else setScene(OPENING_SCENES.length)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // Nothing behind the stage takes focus or clicks while it plays.
  useEffect(() => {
    const root = document.getElementById('root')
    root?.setAttribute('inert', '')
    return () => root?.removeAttribute('inert')
  }, [])

  return (
    <motion.div role="dialog" aria-modal="true" aria-label="Welcome to Ren"
      className="ren-grain fixed inset-0 z-[400] select-none overflow-hidden bg-[#06071A] text-white"
      initial={{ opacity: reduce ? 0 : 1 }}
      animate={{ opacity: leaving ? 0 : 1 }}
      transition={leaving === 'flood' ? { delay: 0.72, duration: 0.5, ease: 'easeOut' } : { duration: leaving ? 0.32 : 0.25 }}
      onAnimationComplete={() => { if (leaving) onDone() }}>
      <div aria-hidden className="pointer-events-none absolute inset-0"
        style={{ backgroundImage: 'radial-gradient(rgb(141 152 254 / 0.16) 1px, transparent 1.3px)', backgroundSize: '12px 12px',
          WebkitMaskImage: 'radial-gradient(ellipse 70% 60% at 50% 45%, black, transparent 75%)', maskImage: 'radial-gradient(ellipse 70% 60% at 50% 45%, black, transparent 75%)' }} />

      <div className="drag-region absolute inset-x-0 top-0 z-10 flex h-14 items-center justify-end px-5">
        <button type="button" onClick={skip} className="no-drag inline-flex items-center gap-2 rounded-full px-3 py-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-white/45 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/50">
          Skip <kbd className="hidden rounded border border-white/20 px-1 text-[10px] tracking-normal sm:inline">Esc</kbd>
        </button>
      </div>

      <div className="relative flex h-full flex-col items-center justify-center px-6">
        <AnimatePresence mode="wait">
          {!home && current ? (
            <motion.div key={current.word} className="flex flex-col items-center"
              initial={{ opacity: 0, scale: 0.92, filter: 'blur(8px)' }} animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
              exit={{ opacity: 0, scale: 1.06, filter: 'blur(8px)' }} transition={{ duration: 0.32, ease: EXPO_OUT }}>
              <svg viewBox="0 0 400 400" aria-hidden className="h-[min(82vw,52vh,480px)] w-[min(82vw,52vh,480px)] overflow-visible">
                <OpeningDefs />
                <OpeningAmbient />
                <current.Scene />
              </svg>
              <div aria-live="polite" className={`${DISPLAY} mt-6 overflow-hidden text-center text-[clamp(52px,9vw,104px)] leading-[1.05]`}>
                <motion.span className="block" initial={{ y: '105%' }} animate={{ y: '0%' }} transition={{ delay: 0.12, duration: 0.45, ease: EXPO_OUT }}>
                  {current.word}<span className="text-[#8D98FE]">.</span>
                </motion.span>
              </div>
            </motion.div>
          ) : (
            <motion.div key="home" className="flex flex-col items-center" initial={{ opacity: reduce ? 1 : 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
              <svg viewBox={`0 ${LOGOTYPE_TOP} ${LOGOTYPE_WIDTH} ${LOGOTYPE_HEIGHT}`} role="img" aria-label="ren." className="w-[min(62vw,460px)] overflow-visible">
                <motion.path d={LOGOTYPE_REN} stroke={VOLT} strokeWidth={6} strokeLinejoin="round"
                  initial={reduce ? false : { pathLength: 0, fill: 'rgba(247, 247, 255, 0)', strokeOpacity: 1 }}
                  animate={{ pathLength: 1, fill: 'rgba(247, 247, 255, 1)', strokeOpacity: 0 }}
                  transition={{ pathLength: { duration: 0.9, ease: EXPO_OUT }, fill: { delay: 0.6, duration: 0.4 }, strokeOpacity: { delay: 0.9, duration: 0.3 } }} />
                <motion.path ref={dotRef} d={LOGOTYPE_DOT} fill={VOLT} style={{ transformBox: 'fill-box', transformOrigin: '50% 100%' }}
                  initial={reduce ? false : { y: -1400, opacity: 0 }}
                  animate={{ y: [-1400, 0, 0, 0], scaleX: [1, 1, 1.3, 1], scaleY: [1, 1, 0.7, 1], opacity: 1 }}
                  transition={{ delay: 0.7, duration: 0.7, times: [0, 0.55, 0.75, 1] }} />
              </svg>
              <motion.div className="mt-10 flex h-14 items-center gap-3 overflow-hidden rounded-full bg-white/[0.08] px-5 text-[15px] text-white/60 ring-1 ring-white/15"
                initial={reduce ? false : { opacity: 0, y: 12, width: 120 }} animate={{ opacity: 1, y: 0, width: 'min(84vw, 520px)' }}
                transition={{ delay: 1.0, duration: 0.7, ease: EXPO_OUT }}>
                <Search className="h-[18px] w-[18px] shrink-0 text-[#8D98FE]" strokeWidth={2.5} aria-hidden />
                <Typed text={PROMPT} delay={reduce ? 0 : 1.5} />
              </motion.div>
              <motion.h1 className={`${DISPLAY} mt-10 whitespace-nowrap text-center text-[clamp(28px,7.6vw,72px)] leading-[1.02]`}
                initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2.6, duration: 0.6, ease: EXPO_OUT }}>
                More life<span className="text-[#8D98FE]">.</span><br /><span className="text-white/55">Less everything else.</span>
              </motion.h1>
              <motion.button type="button" onClick={go}
                initial={reduce ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 3.2, duration: 0.5, ease: EXPO_OUT }}
                className="group mt-10 inline-flex h-12 items-center gap-2.5 rounded-full bg-white pl-6 pr-5 text-[15px] font-semibold text-[#0B0C17] shadow-[0_18px_48px_-18px_rgb(141_152_254/0.9)] transition-[transform,background-color] duration-200 hover:bg-[#E9EBFF] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#8D98FE]/60">
                Let’s go
                <ArrowRight className="h-4 w-4 text-[#5543FF] transition-transform duration-200 group-hover:translate-x-0.5" strokeWidth={2.5} />
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
        <div aria-hidden className="absolute bottom-10 flex gap-2">
          {[...OPENING_SCENES.map((item) => item.word), 'Home'].map((word, index) => (
            <motion.span key={word} className="h-1.5 rounded-full" initial={false}
              animate={{ width: index === scene ? 22 : 6, backgroundColor: index <= scene ? VOLT : 'rgba(255,255,255,0.18)' }} transition={{ duration: 0.3 }} />
          ))}
        </div>
      </div>

      {flood && (
        <motion.div aria-hidden className="pointer-events-none fixed inset-0 z-20 bg-[#5543FF]"
          initial={{ clipPath: `circle(0px at ${flood.x}px ${flood.y}px)` }}
          animate={{ clipPath: `circle(${flood.radius}px at ${flood.x}px ${flood.y}px)` }}
          transition={{ duration: 0.7, ease: EXPO_IN }} />
      )}
    </motion.div>
  )
}

/** Types the search box's prompt a letter at a time, with a volt caret. */
function Typed({ text, delay }: { text: string; delay: number }) {
  const [shown, setShown] = useState(delay === 0 ? text.length : 0)
  useEffect(() => {
    if (shown >= text.length) return
    const timer = window.setTimeout(() => setShown((count) => count + 1), shown === 0 ? delay * 1000 : 32)
    return () => window.clearTimeout(timer)
  }, [shown, text, delay])
  return (
    <span className="whitespace-nowrap">
      {text.slice(0, shown)}<span aria-hidden className="ml-0.5 inline-block h-4 w-[2px] translate-y-0.5 bg-[#8D98FE]" />
    </span>
  )
}

/** Mounted once beside the app: plays the opening for a first-time user, or whenever the hash becomes `#intro`. */
export function OpeningSequenceGate() {
  const [playing, setPlaying] = useState(() => { try { return shouldPlayIntro() } catch { return false } })
  useEffect(() => {
    const onHash = () => { if (window.location.hash === INTRO_HASH) setPlaying(true) }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  const done = useCallback(() => {
    try { markIntroSeen() } catch { /* storage unavailable: it simply plays again next time */ }
    if (window.location.hash === INTRO_HASH) window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`)
    setPlaying(false)
  }, [])
  return playing ? createPortal(<OpeningSequence onDone={done} />, document.body) : null
}
