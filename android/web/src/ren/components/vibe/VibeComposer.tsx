/** Vibe's part of the prompt box: what to make and its model, the picture or voice it works with, and what it changes. */
import { useEffect, useState } from 'react'
import { ImagePlus, X } from 'lucide-react'
import { MODEL_SELECTOR_CLASS, type ComposerMaker } from '@/components/agent-panel/AgentPanel'
import type { VibeVoice } from '@/lib/vibe-api'
import { cn } from '@/utils/cn'
import { VIBE_CHOICES, isAgentKind, vibeChoice } from './makes'
import { why, type VibeMaker } from './useVibeMaker'

export const vibeSelect = 'h-7 rounded-md border border-surface-200 bg-surface-0 px-1.5 text-[12px] font-medium text-ink-secondary dark:border-surface-800 dark:bg-surface-900 dark:text-ink-inverse-secondary'
/** First in the row, where it stays whatever the pick brings beside it. */
const pill = cn(MODEL_SELECTOR_CLASS, 'order-first max-w-[300px]')
const chip = 'inline-flex items-center gap-1 rounded-full bg-volt/10 px-2 py-0.5 font-medium text-ink dark:text-ink-inverse'

/** `addPicture` opens the page's file picker; what is picked is what the next prompt works from. */
export function vibeComposer(maker: VibeMaker, addPicture: () => void): ComposerMaker {
  const { kind } = maker
  const choice = kind ? vibeChoice(kind) : undefined
  const choices = { heading: 'What are you making?', items: VIBE_CHOICES, value: kind ?? '', onPick: (id: string) => maker.setPicked(vibeChoice(id)?.id ?? null) }
  const shared = { ask: choice?.ask ?? 'Pick what you’re making, then describe it…', open: maker.show !== null, reset: maker.reset }
  if (!kind || isAgentKind(kind)) {
    return { ...shared, picker: { choices, className: pill }, bare: false, before: null, tools: null,
      agent: kind ? { intro: kind === 'game' ? '' : choice?.label ?? '', oubliOnly: kind !== 'game' } : undefined }
  }
  const changed = maker.changing(kind)
  const given = maker.given(kind)
  const pictures = kind === 'image' || kind === 'video' || kind === 'world'
  // The studio shows why something failed; until it opens, the prompt box does.
  const unseen = maker.error && !maker.show
  return {
    ...shared,
    picker: { ...maker.picker(kind), choices, className: pill },
    ask: changed ? 'Describe the change…' : shared.ask,
    make: (prompt) => maker.send(kind, prompt),
    bare: kind === 'play',
    before: (changed || given.length > 0 || unseen) && <div className="flex flex-wrap items-center gap-1.5 pb-2 text-[11.5px]">
      {unseen && <p role="alert" className="w-full text-ink-secondary dark:text-ink-inverse-secondary">{maker.error}</p>}
      {changed && <span className={chip}>Changing {changed.title}<button type="button" aria-label="Stop changing it" onClick={() => maker.setSource(null)}><X className="h-3 w-3" /></button></span>}
      {given.map((item) => <span key={item.id} className={chip}>
        {item.mime.startsWith('image/') && <img src={maker.client.fileUrl(item.id)} alt="" className="-ml-1 h-6 w-6 rounded-full object-cover" />}{item.title}
        <button type="button" aria-label={`Take ${item.title} out`} onClick={() => maker.setReferences(maker.references.filter((id) => id !== item.id))}><X className="h-3 w-3" /></button></span>)}
    </div>,
    tools: <>
      {kind === 'speech' && <VibeVoiceSelect maker={maker} />}
      {pictures && <button type="button" onClick={addPicture} title="Add a picture" aria-label="Add a picture"
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-100 hover:text-ink dark:text-ink-inverse-muted dark:hover:bg-surface-800 dark:hover:text-ink-inverse"><ImagePlus className="h-4 w-4" /></button>}
    </>,
  }
}

/** The voice speech is spoken in, from the picked model's provider. */
export function VibeVoiceSelect({ maker }: { maker: VibeMaker }) {
  const { client, voice, setVoice, setError } = maker
  const provider = maker.modelFor('speech')?.provider
  const [voices, setVoices] = useState<VibeVoice[]>([])
  useEffect(() => {
    if (!provider) return
    let current = true
    client.voices(provider).then((found) => {
      if (!current) return
      setVoices(found)
      setVoice((picked) => found.some((item) => item.id === picked) ? picked : found[0]?.id ?? '')
    }, (reason: unknown) => { if (current) setError(why(reason)) })
    return () => { current = false }
  }, [client, provider, setVoice, setError])
  return voices.length > 0 && (
    <select aria-label="Voice" className={cn(vibeSelect, 'max-w-[11rem]')} value={voice} onChange={(event) => setVoice(event.target.value)}>
      {voices.map((item) => <option key={item.id} value={item.id}>{item.name}{item.designed ? ' (yours)' : ''}</option>)}
    </select>
  )
}
