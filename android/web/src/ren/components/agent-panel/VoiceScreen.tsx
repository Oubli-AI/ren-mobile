import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { createPanel, type PanelLook, type PanelMic, type PanelSay } from './voice-screen/js/panel.js'
import { clamp, smooth } from './voice-screen/js/choreo.js'
import './voice-screen/css/panel.css'
import './voice-screen/host.css'

/**
 * Oubli's voice screen, exactly as the design draws it: `voice-screen/` holds the design's own stylesheet and screen
 * (unchanged, see its SOURCE.txt), and this mounts it and tells it, every frame, what the session is doing, eased
 * toward each new moment as the design's own page does it. It is 360 wide in its own pixels, scaled to the width it is
 * given, and as tall as the room it has.
 */

export type VoiceWho = 'you' | 'oubli'
/** What is being said right now: its words as they come, one turn at a time. */
export interface VoiceSaid { id: string; who: VoiceWho; text: string }
export interface VoiceLine { id: string; who: VoiceWho; text: string }
/** Something waiting for the person's yes: what it is called, what it does in its own words, and the answer it gets. */
export interface VoiceCard {
  id: string
  action: string
  details: string
  /** What the card says once answered. */
  done: { yes: string; no: string }
  decide: (approved: boolean) => void
  /** Approves this and every later request like it, where the app keeps such a choice. */
  always?: (() => void) | undefined
}
export interface VoiceButton { label: string; disabled?: boolean | undefined; onClick: () => void }

export interface VoiceScreenProps {
  look: PanelLook
  /** The small label under the orb. */
  word: string
  /** The centre button: on, ready, stop, quiet or off, as the design's table has it. */
  mic: PanelMic
  onMic: () => void
  end: VoiceButton
  said: VoiceSaid | null
  lines: readonly VoiceLine[]
  /** How loud whoever is talking is right now, 0 to 1. */
  level?: (() => number) | undefined
  card?: VoiceCard | null | undefined
  /** The grey line under what was said. */
  aside?: string | undefined
  /** The white button over the drawer. */
  offer?: VoiceButton | null | undefined
  /** The pill under the name while something is shared, with Stop. */
  sharing?: VoiceButton | null | undefined
  /** The drawer's four tiles. */
  tools: { screen: VoiceButton; camera: VoiceButton; page: VoiceButton; voice: VoiceButton }
  /** Typing instead; without it the keyboard button does nothing. */
  onSend?: ((text: string) => boolean) | undefined
  /** What else the session shows, under the transcript in the open drawer. */
  more?: ReactNode
}

/** The room above and below the sharing pill with the drawer open, as the design's own 780-tall screen leaves it. */
const PILL_ROOM = 18
/** The design's easing rates and word pace (its index.html and states.js). */
const SOFT = { show: 5, open: 5.5, type: 5.5, beside: 5, offered: 5, done: 6, shared: 5 } as const
type Soft = Record<keyof typeof SOFT, number>
const EACH = { you: 0.28, oubli: 0.21, small: 0.18 } as const
const LEAD = 0.32

/** When each line was first heard, as the transcript shows it (3:05). */
export function useSpokenAt(): (id: string) => string {
  const seen = useRef(new Map<string, string>())
  return (id) => {
    let at = seen.current.get(id)
    if (!at) {
      at = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '')
      seen.current.set(id, at)
    }
    return at
  }
}

/** One turn as it is said: every word with the moment it is due, never sooner than the design's pace allows. */
interface Turn { id: string; who: VoiceWho; words: string[]; due: number[]; until?: number | undefined }

/**
 * A turn as the design shows it: what is said in phrases of at most two sentences, the most any of the design's own
 * phrases holds, each going up and away when the next one starts.
 */
function sentences(turn: Turn, each: number, small: boolean): PanelSay[] {
  const ends = turn.words.flatMap((_, i) => i === 0 || /[.!?…]["”’)]*$/.test(turn.words[i - 1] ?? '') ? [i] : [])
  const starts = ends.filter((_, k) => k % 2 === 0)
  return starts.map((start, k) => {
    const end = starts[k + 1] ?? turn.words.length
    const next = starts[k + 1]
    return { who: turn.who, text: turn.words.slice(start, end).join(' '), small, each,
      at: (turn.due[end - 1] ?? 0) - (end - 1 - start) * each, until: next === undefined ? turn.until : turn.due[next] }
  })
}

export function VoiceScreen(props: VoiceScreenProps) {
  const host = useRef<HTMLDivElement>(null)
  const latest = useRef(props)
  latest.current = props
  const spokenAt = useSpokenAt()
  const spoken = useRef(spokenAt)
  spoken.current = spokenAt
  const [open, setOpen] = useState(false)
  const [typing, setTyping] = useState(false)
  const [typed, setTyped] = useState('')
  const [answered, setAnswered] = useState<{ card: VoiceCard; yes: boolean; at: number; said: string | undefined } | null>(null)
  const [drawer, setDrawer] = useState<HTMLElement | null>(null)
  const [field, setField] = useState<HTMLElement | null>(null)
  const view = useRef({ open, typing, typed, answered })
  view.current = { open, typing, typed, answered }
  const clock = useRef(0)
  const pressing = useRef(false)

  // An answered card stays, with its answer, until the next thing is said.
  const saidId = props.said?.id
  useEffect(() => { if (answered && saidId !== answered.said) setAnswered(null) }, [saidId, answered])

  useEffect(() => {
    const room = host.current
    if (!room) return
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const panel = createPanel({ calm })
    room.append(panel.el)
    void panel.wake()
    const $ = <T extends Element>(selector: string) => panel.el.querySelector<T>(selector)
    const lines = $<HTMLElement>('.panel-lines')
    if (lines) { const more = document.createElement('div'); more.className = 'panel-more'; lines.append(more); setDrawer(more) }
    setField($<HTMLElement>('.panel-field'))
    // With the drawer open while sharing, the pill sits under the state word, midway between it and the drawer (Tim, 2026-12-26).
    const pill = $<HTMLElement>('.panel-share'), stateWord = $<HTMLElement>('.panel-state'), sheet = $<HTMLElement>('.panel-sheet')
    const pillTop = pill ? parseFloat(getComputedStyle(pill).top) : 0
    // Where the design's spot for the pill would cover the orb (a short screen), it sits under the state word too (Tim, 2026-12-26).
    const orbEl = $<HTMLElement>('.persona'), said = $<HTMLElement>('.panel-say'), note = $<HTMLElement>('.panel-note')
    let low = false

    const soft: Soft = { show: 0, open: 0, type: 0, beside: 0, offered: 0, done: 0, shared: 0 }
    const asked = { aside: '', offer: '', sharing: '' }
    let turns: Turn[] = [], before = 0, voice = 0, frame = 0, height = 780, filled = '', moment = '', since = 0
    const fit = () => {
      const scale = room.clientWidth / 360 || 1
      height = room.clientHeight / scale
      panel.el.style.transform = `scale(${scale})`
    }
    const observer = new ResizeObserver(fit)
    observer.observe(room)
    fit()

    function hear(said: VoiceSaid | null, now: number, each: number) {
      if (!said) return
      let turn = turns.find((t) => t.id === said.id)
      if (!turn) {
        for (const t of turns) t.until ??= now
        turn = { id: said.id, who: said.who, words: [], due: [] }
        turns = [...turns.filter((t) => t.until === undefined || now - t.until < 1), turn]
      }
      const words = said.text.split(/\s+/).filter(Boolean)
      for (let i = turn.due.length; i < words.length; i++) turn.due.push(Math.max(i ? now : now + LEAD, (turn.due[i - 1] ?? -Infinity) + each))
      turn.due.length = words.length
      turn.words = words
    }

    const draw = (ms: number) => {
      const step = Math.min(0.1, (ms - before) / 1000 || 0)
      before = ms
      const now = (clock.current += step)
      const p = latest.current, v = view.current
      const showing = v.answered?.card ?? p.card ?? null
      const small = Boolean(showing)
      hear(p.said, now, small ? EACH.small : EACH[p.said?.who ?? 'oubli'])
      // While the person types, the screen is the design's Typing state.
      const { look, word, mic } = v.typing ? { look: 'idle' as const, word: 'Typing', mic: 'off' as const } : p
      const key = [look, word, mic, showing?.id ?? '', p.aside ?? '', p.offer?.label ?? ''].join('|')
      if (key !== moment) { moment = key; since = now }
      const t = now - since
      const goal: Soft = { show: showing && !v.open ? 1 : 0, open: v.open ? 1 : 0, type: v.typing ? 1 : 0, beside: p.aside ? 1 : 0,
        offered: p.offer ? 1 : 0, done: v.answered ? 1 : 0, shared: p.sharing ? 1 : 0 }
      for (const k of Object.keys(SOFT) as (keyof Soft)[]) {
        const late = (k === 'beside' || k === 'offered') && goal[k] && t < 0.7 || k === 'show' && goal[k] && !soft.show && t < 0.15
        soft[k] += ((late ? 0 : goal[k]) - soft[k]) * (calm ? 1 : 1 - Math.exp(-step * SOFT[k]))
        if (Math.abs(goal[k] - soft[k]) < 0.0004) soft[k] = goal[k]
      }
      voice += ((p.level?.() ?? 0) - voice) * (1 - Math.exp(-step * 14))
      if (p.aside) asked.aside = p.aside
      if (p.offer) asked.offer = p.offer.label
      if (p.sharing) asked.sharing = p.sharing.label
      const press = pressing.current ? 1 : v.answered ? 1 - smooth(clamp((now - v.answered.at) / 0.3)) : 0
      panel.draw({
        ...soft, ...asked, look, word, mic, now, voice, press, height, with: 'dental',
        says: turns.flatMap((turn) => sentences(turn, small ? EACH.small : EACH[turn.who], small)),
        card: showing ? 'text' : '', answer: v.answered && !v.answered.yes ? 'no' : 'yes', typed: v.typed,
        lines: p.lines.map((line) => [line.who, spoken.current(line.id), line.text] as const),
      })
      if (pill && stateWord && sheet && lines) {
        const under = stateWord.offsetTop + stateWord.offsetHeight
        // When the screen is short, the transcript gives up height so the pill keeps its room above and below.
        lines.style.maxHeight = ''
        const short = soft.open && soft.shared ? under + 2 * PILL_ROOM + pill.offsetHeight - sheet.offsetTop : 0
        if (short > 0) lines.style.maxHeight = `${Math.max(0, lines.offsetHeight - short)}px`
        const mid = under + (sheet.offsetTop - under - pill.offsetHeight) / 2
        if (!soft.open && orbEl) {
          const box = panel.el.getBoundingClientRect(), k = box.width / 360 || 1
          low = pillTop + pill.offsetHeight > (orbEl.getBoundingClientRect().top - box.top) / k
        }
        const closed = low ? under + PILL_ROOM : pillTop
        pill.style.top = low || soft.open ? `${closed + (mid - closed) * soft.open}px` : ''
        // Oubli's words, and the note under them, move down below the pill.
        const below = low ? `0 ${(pill.offsetHeight + PILL_ROOM) * soft.shared * (1 - soft.open)}px` : ''
        if (said) said.style.translate = below
        if (note) note.style.translate = below
      }
      // The card's words are the request's own.
      if (showing && filled !== showing.id) {
        filled = showing.id
        const set = (selector: string, text: string) => { const node = $<HTMLElement>(selector); if (node?.lastChild) node.lastChild.textContent = text }
        set('.panel-act', showing.action)
        set('.panel-prose', showing.details)
        set('.panel-done[data-for="yes"]', showing.done.yes)
        set('.panel-done[data-for="no"]', showing.done.no)
      }
      room.toggleAttribute('data-card', Boolean(p.card) && !v.answered && !v.open)
      room.toggleAttribute('data-always', Boolean(showing?.always))
      room.toggleAttribute('data-offer', Boolean(p.offer))
      room.toggleAttribute('data-sharing', Boolean(p.sharing))
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)

    const tap = (event: MouseEvent) => {
      const target = event.target instanceof Element ? event.target : null
      const p = latest.current
      const hit = (selector: string) => Boolean(target?.closest(selector))
      const run = (button: VoiceButton | null | undefined) => { if (button && !button.disabled) button.onClick() }
      if (hit('.panel-row')) setOpen((was) => !was)
      else if (hit('.panel-keys button:first-child')) { if (p.onSend) setTyping((was) => !was) }
      else if (hit('.panel-mic')) p.onMic()
      else if (hit('.panel-end')) run(p.end)
      else if (hit('.panel-ask')) run(p.offer)
      else if (hit('.panel-share b')) run(p.sharing)
      else if (hit('.panel-tools p:nth-child(1)')) run(p.tools.screen)
      else if (hit('.panel-tools p:nth-child(2)')) run(p.tools.camera)
      else if (hit('.panel-tools p:nth-child(3)')) run(p.tools.page)
      else if (hit('.panel-tools p:nth-child(4)')) run(p.tools.voice)
      else if (p.card && !view.current.answered && (hit('.panel-yes') || hit('.panel-no') || p.card.always && hit('.panel-always'))) {
        const yes = !hit('.panel-no')
        setAnswered({ card: p.card, yes, at: clock.current, said: p.said?.id })
        if (hit('.panel-always')) p.card.always?.()
        else p.card.decide(yes)
      }
    }
    const down = (event: PointerEvent) => {
      pressing.current = Boolean(latest.current.card) && event.target instanceof Element && Boolean(event.target.closest('.panel-yes, .panel-no'))
    }
    const up = () => { pressing.current = false }
    panel.el.addEventListener('click', tap)
    panel.el.addEventListener('pointerdown', down)
    addEventListener('pointerup', up)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      panel.el.removeEventListener('click', tap)
      panel.el.removeEventListener('pointerdown', down)
      removeEventListener('pointerup', up)
      panel.orb.run(false)
      panel.el.remove()
    }
  }, [])

  const send = () => {
    if (typed.trim() && props.onSend?.(typed.trim())) { setTyped(''); setTyping(false) }
  }
  return <div ref={host} className="oubli-voice-host" data-typing={typing ? '' : undefined}>
    {drawer && createPortal(props.more, drawer)}
    {field && typing && createPortal(<>
      <input aria-label="Type to Oubli" value={typed} autoFocus
        onChange={(event) => setTyped(event.target.value)}
        onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) send(); if (event.key === 'Escape') setTyping(false) }} />
      <button type="button" aria-label="Send" onClick={send} />
    </>, field)}
  </div>
}
