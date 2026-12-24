/** What people and speakers say in a live room, each turn with the sources behind it, and the button to join in. */
import { useEffect, useRef } from 'react'
import { Loader2, Mic, MicOff } from 'lucide-react'
import { citations, type Evidence, type Said } from '@/lib/squad-rooms'
import { cn } from '@/utils/cn'
import { openSourceInNewTab } from './openSource'
import type { LiveRoom } from './useLiveRoom'

const VOICES = [
  'bg-blurple-600/10 text-blurple-700 dark:bg-blurple-400/20 dark:text-blurple-300',
  'bg-sky-500/10 text-sky-700 dark:text-sky-300',
  'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  'bg-rose-500/10 text-rose-700 dark:text-rose-300',
]
/** A speaker's own color, by where they sit; anyone else is a person. */
export const voiceColor = (names: readonly string[], name: string) => {
  const seat = names.indexOf(name)
  return seat < 0 ? 'bg-surface-200 text-ink-secondary dark:bg-surface-700 dark:text-ink-inverse-secondary' : VOICES[seat % VOICES.length]
}

export const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('') || '?'

export function Portrait({ name, names, speaking, className }: { name: string; names: readonly string[]; speaking: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-display text-[14px] font-semibold ring-2 ring-offset-2 ring-offset-surface-0 transition-shadow dark:ring-offset-surface-900',
        voiceColor(names, name),
        speaking ? 'ring-volt-500 motion-safe:animate-pulse' : 'ring-transparent',
        className,
      )}
    >
      {initials(name)}
    </span>
  )
}

export function Turns({ turns, evidence, names, follow = false, className }: {
  turns: ReadonlyArray<Said & { id: string }>; evidence: readonly Evidence[]; names: readonly string[]; className?: string
  /** Keep what is being said in view. */
  follow?: boolean
}) {
  const end = useRef<HTMLDivElement>(null)
  const last = turns[turns.length - 1]
  useEffect(() => {
    if (follow) void end.current?.scrollIntoView({ block: 'nearest' })
  }, [follow, last?.id, last?.text])
  return (
    <div role="log" aria-label="Transcript" className={cn('space-y-4', className)}>
      {turns.map((turn) => {
        const { text, cited } = citations(turn.text, evidence)
        return (
          <div key={turn.id} className="flex gap-3">
            <Portrait name={turn.speaker} names={names} speaking={false} className="mt-0.5 h-7 w-7 text-[11px] ring-0 ring-offset-0" />
            <div className="min-w-0 flex-1">
              <p className="font-sans text-[12.5px] font-semibold text-ink dark:text-ink-inverse">{turn.speaker}</p>
              <p className="mt-0.5 break-words font-sans text-[14px] leading-relaxed text-ink-secondary dark:text-ink-inverse-secondary">{text}</p>
              {cited.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {cited.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!item.url}
                      onClick={() => openSourceInNewTab(item.url)}
                      title={item.claim}
                      className="max-w-full truncate rounded-full border border-surface-200 px-2.5 py-1 font-sans text-[11.5px] font-medium text-blurple-700 enabled:hover:bg-surface-100 disabled:text-ink-muted dark:border-surface-700 dark:text-blurple-300 dark:enabled:hover:bg-surface-800"
                    >
                      {item.source}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )
      })}
      <div ref={end} className="scroll-mb-24" />
    </div>
  )
}

/** One button: press to join the conversation and just talk, press again to step out of it. */
export function JoinButton({ live, label, back, disabled = false, onJoin, onBack }: {
  live: LiveRoom; label: string; /** What it says once they are in. */ back: string; disabled?: boolean; onJoin: () => void; onBack: () => void
}) {
  const inside = live.part === 'in'
  const waiting = live.part === 'joining' || live.part === 'leaving'
  return (
    <button
      type="button"
      aria-pressed={inside}
      disabled={disabled || waiting}
      onClick={inside ? onBack : onJoin}
      className={cn(
        'inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full px-5 font-sans text-[14px] font-semibold transition-colors disabled:opacity-60',
        inside
          ? 'bg-ink text-white hover:bg-ink/85 dark:bg-ink-inverse dark:text-ink'
          : 'bg-blurple-600 text-white hover:bg-blurple-700 dark:bg-blurple-400 dark:text-ink dark:hover:bg-blurple-300',
      )}
    >
      {waiting ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : inside ? <MicOff aria-hidden className="h-4 w-4" /> : <Mic aria-hidden className="h-4 w-4" />}
      {live.part === 'joining' ? 'Joining…' : inside ? back : label}
    </button>
  )
}
