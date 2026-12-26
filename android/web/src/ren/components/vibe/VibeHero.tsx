/**
 * Vibe's empty state, as Build's: the poster headline above the composer and one sideways-scrolling row of starters
 * under it (AgentWorkspace `hero` / `heroFooter`). Starters only fill the composer, with what they make already picked;
 * nothing is sent until the user does.
 */
import { Marker } from '@/components/brand'
import { Suggestion, Suggestions } from '@/components/ai-elements/suggestion'
import type { VibeChoiceId } from './makes'
import type { VibeMaker } from './useVibeMaker'

/** `photo` starts from a picture the user adds, `last` from the newest thing of that kind in the library. */
const STARTERS: { kind: VibeChoiceId; prompt: string; from?: 'photo' | 'last' }[] = [
  { kind: 'game', prompt: 'Build a snake game I can play in a tab' },
  { kind: 'game', prompt: 'Let’s play Connect Four' },
  { kind: 'game', prompt: 'A platformer starring my dog' },
  { kind: 'image', prompt: 'A koi pond at night, poster 4:5' },
  { kind: 'video', prompt: 'Turn my photo into an 8 second clip', from: 'photo' },
  { kind: 'song', prompt: 'A night-drive synth song, 104 BPM' },
  { kind: 'song', prompt: 'Rewrite the chorus of my last song', from: 'last' },
  { kind: 'game', prompt: 'Trivia night, 80s movies' },
  { kind: 'image', prompt: 'Remove the background from this photo', from: 'photo' },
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
    </section>
  )
}

export function VibeStarters({ maker, pick, addPicture }: { maker: VibeMaker; pick: (prompt: string) => void; addPicture: () => void }) {
  return (
    <div className="mt-5">
      <p className="tag-label mb-2.5 px-0.5">Or start from</p>
      <Suggestions className="gap-2">
        {STARTERS.map(({ kind, prompt, from }) => (
          <Suggestion key={prompt} suggestion={prompt} onClick={() => {
            maker.setPicked(kind)
            maker.setSource(from === 'last' ? maker.items.find((item) => item.kind === kind)?.id ?? null : null)
            pick(prompt)
            if (from === 'photo') addPicture()
          }}
            className="oubli-smoke-glass h-8 px-3.5 text-[12.5px] font-medium text-ink-secondary transition-all duration-200 hover:-translate-y-px hover:border-ember-500/45 hover:text-ink dark:text-ink-inverse-secondary dark:hover:border-ember-400/50 dark:hover:text-ink-inverse" />
        ))}
      </Suggestions>
    </div>
  )
}
