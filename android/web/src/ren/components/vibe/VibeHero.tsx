/**
 * Vibe's empty state, as Build's: the poster headline above the composer and one sideways-scrolling row of starters
 * under it (AgentWorkspace `hero` / `heroFooter`). Starters only fill the composer; nothing is sent until the user does.
 */
import { AudioLines, Clapperboard, Gamepad2, Globe2, Image, Library, Music2 } from 'lucide-react'
import { Marker } from '@/components/brand'
import { Suggestion, Suggestions } from '@/components/ai-elements/suggestion'

const CAPABILITIES = [
  { label: 'Play Oubli', icon: Gamepad2 },
  { label: 'Worlds', icon: Globe2 },
  { label: 'Image', icon: Image },
  { label: 'Video', icon: Clapperboard },
  { label: 'Music', icon: Music2 },
  { label: 'Voice', icon: AudioLines },
  { label: 'Library', icon: Library },
]

const STARTERS = [
  'Build a snake game I can play in a tab',
  'Let’s play Connect Four',
  'A platformer starring my dog',
  'A koi pond at night, poster 4:5',
  'Turn my photo into an 8 second clip',
  'A night-drive synth song, 104 BPM',
  'Rewrite the chorus of my last song',
  'Trivia night, 80s movies',
  'Remove the background from this photo',
]

export function VibeHero() {
  return (
    <section className="relative">
      <div aria-hidden className="halftone pointer-events-none absolute -left-24 -top-20 h-64 w-[34rem] opacity-80 dark:opacity-60" />
      <div className="relative flex items-center gap-3">
        <span className="tag-label tag-label-slash">Vibe</span>
        <span className="sticker">Live</span>
      </div>
      <h1 className="oubli-display relative mt-5 text-[clamp(52px,6.4vw,88px)] text-ink dark:text-ink-inverse">
        Play, make, <span className="spray-halo inline-block"><Marker>remix.</Marker></span>
      </h1>
      <p className="relative mt-5 max-w-[34rem] text-[15.5px] leading-relaxed text-ink-secondary dark:text-ink-inverse-secondary">
        Oubli builds games you can play, and makes pictures, clips and songs. Play against Oubli out loud, or change any part of what it made by saying what you want.
      </p>
      <ul className="relative mt-6 flex flex-wrap gap-x-5 gap-y-2" aria-label="What the Vibe studio includes">
        {CAPABILITIES.map(({ label, icon: Icon }) => (
          <li key={label} className="inline-flex items-center gap-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted dark:text-ink-inverse-muted">
            <Icon aria-hidden className="h-3.5 w-3.5 text-ink-muted dark:text-ink-inverse-muted" strokeWidth={2.25} />{label}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function VibeStarters({ pick }: { pick: (prompt: string) => void }) {
  return (
    <div className="mt-5">
      <p className="tag-label mb-2.5 px-0.5">Or start from</p>
      <Suggestions className="gap-2">
        {STARTERS.map((starter) => (
          <Suggestion key={starter} suggestion={starter} onClick={pick}
            className="oubli-smoke-glass h-8 px-3.5 text-[12.5px] font-medium text-ink-secondary transition-all duration-200 hover:-translate-y-px hover:border-ember-500/45 hover:text-ink dark:text-ink-inverse-secondary dark:hover:border-ember-400/50 dark:hover:text-ink-inverse" />
        ))}
      </Suggestions>
    </div>
  )
}
