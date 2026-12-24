/**
 * One of Vibe's studio tabs (Image, Video, Music, Voice, Library): what the user made of that kind, and a bar to make
 * more or change one. Picking an item makes the next prompt a change to it (Google continues its own interaction;
 * ElevenLabs re-speaks, cleans, splits or scores it); marked items go along as references. Every make is one request
 * to `/vibe/make` (`lib/vibe-api`), on the provider and model the user picked.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Download, Loader2, Pin, SquareArrowOutUpRight, Trash2, Upload, Wand2, X, type LucideIcon } from 'lucide-react'
import { Artifact, ArtifactAction, ArtifactActions, ArtifactContent, ArtifactDescription, ArtifactHeader, ArtifactTitle } from '@/components/ai-elements/artifact'
import { AudioPlayer, AudioPlayerControlBar, AudioPlayerDurationDisplay, AudioPlayerElement, AudioPlayerMuteButton, AudioPlayerPlayButton, AudioPlayerTimeDisplay, AudioPlayerTimeRange } from '@/components/ai-elements/audio-player'
import { Image } from '@/components/ai-elements/image'
import { researchUrl } from '@/lib/deep-research-api'
import { useTabStore } from '@/stores/tabStore'
import { dialogueLines, vibeTab, type VibeClient, type VibeItem, type VibeKind, type VibeMake, type VibeModels, type VibeProvider, type VibeVoice } from '@/lib/vibe-api'
import { cn } from '@/utils/cn'
import { PaneBar, StudioEmpty, StudioNotice, barButton, barIconButton, primaryButton } from '@/components/build/studio/shared'

export type VibeTab = 'image' | 'video' | 'music' | 'voice' | 'library'

const select = 'h-7 rounded-md border border-surface-200 bg-surface-0 px-1.5 text-[12px] font-medium text-ink-secondary dark:border-surface-800 dark:bg-surface-900 dark:text-ink-inverse-secondary'
const PROVIDERS: { id: VibeProvider; label: string }[] = [{ id: 'gemini', label: 'Gemini' }, { id: 'elevenlabs', label: 'ElevenLabs' }]
/** What each tab makes, first the default. */
const MAKES: Record<Exclude<VibeTab, 'library'>, { kind: VibeKind; label: string }[]> = {
  image: [{ kind: 'image', label: 'Picture' }],
  video: [{ kind: 'video', label: 'Clip' }],
  music: [{ kind: 'song', label: 'Song' }, { kind: 'sound', label: 'Sound effect' }],
  voice: [{ kind: 'speech', label: 'Speech' }, { kind: 'voice', label: 'New voice' }, { kind: 'dialogue', label: 'Dialogue' }],
}
const ACCEPT: Record<VibeTab, string> = { image: 'image/*', video: 'video/*', music: 'audio/*', voice: 'audio/*', library: 'image/*,video/*,audio/*' }

export function VibeMedia({ tab, client, items, models, onMade, icon }: {
  tab: VibeTab
  client: VibeClient
  items: VibeItem[]
  models: VibeModels | null
  /** The library changed: read it again. */
  onMade: () => void
  icon: LucideIcon
}) {
  const shown = useMemo(() => tab === 'library' ? items : items.filter((item) => vibeTab(item) === tab), [items, tab])
  const makes = tab === 'library' ? [] : MAKES[tab]
  const [kind, setKind] = useState<VibeKind>(makes[0]?.kind ?? 'image')
  const [provider, setProvider] = useState<VibeProvider>(kind === 'sound' || kind === 'dialogue' ? 'elevenlabs' : 'gemini')
  const modelKey = kind === 'image' || kind === 'video' || kind === 'song' ? kind : null
  const choices = (modelKey && models?.[provider][modelKey]) || []
  const [model, setModel] = useState('')
  const [voices, setVoices] = useState<VibeVoice[]>([])
  const [voice, setVoice] = useState('')
  const [prompt, setPrompt] = useState('')
  const [options, setOptions] = useState<Record<string, string>>({})
  const [source, setSource] = useState<string | null>(null)
  const [references, setReferences] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const upload = useRef<HTMLInputElement>(null)

  useEffect(() => { if (kind === 'sound' || kind === 'dialogue') setProvider('elevenlabs') }, [kind])
  const firstChoice = choices[0] ?? ''
  useEffect(() => { setModel(firstChoice) }, [firstChoice])
  useEffect(() => {
    if (tab !== 'voice') return
    let current = true
    client.voices(provider).then((found) => { if (current) { setVoices(found); setVoice(found[0]?.id ?? '') } })
      .catch((reason: unknown) => { if (current) setError(reason instanceof Error ? reason.message : String(reason)) })
    return () => { current = false }
  }, [client, provider, tab])

  const picked = shown.find((item) => item.id === source) ?? null
  const run = async (make: Omit<VibeMake, 'provider'> & { provider?: VibeProvider }) => {
    setBusy(true)
    setError('')
    try {
      await client.make({ provider, ...make })
      setPrompt('')
      onMade()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    } finally {
      setBusy(false)
    }
  }
  const submit = () => {
    if (busy || (!prompt.trim() && kind !== 'dialogue')) return
    // Google takes the model's own output fields; ElevenLabs' Flows models keep their defaults.
    const fields = provider === 'gemini' ? Object.fromEntries(Object.entries(options).filter(([, value]) => value)) : {}
    if (kind === 'dialogue') {
      try {
        void run({ kind, prompt, options: { lines: dialogueLines(prompt, voices) } })
      } catch (reason) {
        setError(reason instanceof Error ? reason.message : String(reason))
      }
      return
    }
    // What a picked item is to the model: Google changes its own kind of result; ElevenLabs takes a picture to work
    // from, or a recording to re-speak.
    const changes = picked && (provider === 'gemini' ? picked.kind === kind
      : (kind === 'image' || kind === 'video') ? picked.mime.startsWith('image/') : kind === 'speech' && picked.mime.startsWith('audio/'))
    void run({ kind, prompt, model, voice, references, options: fields, ...(changes ? { source: picked.id } : {}) })
  }
  const option = (name: string, label: string, values: string[]) => (
    <select aria-label={label} title={label} className={select} value={options[name] ?? ''} onChange={(event) => setOptions({ ...options, [name]: event.target.value })}>
      <option value="">{label}</option>
      {values.map((value) => <option key={value} value={value}>{value}</option>)}
    </select>
  )

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PaneBar>
        <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto scrollbar-none">
          {makes.length > 1 && (
            <select aria-label="What to make" className={select} value={kind} onChange={(event) => setKind(event.target.value as VibeKind)}>
              {makes.map((make) => <option key={make.kind} value={make.kind}>{make.label}</option>)}
            </select>
          )}
          {tab !== 'library' && (
            <select aria-label="Provider" className={select} value={provider} onChange={(event) => setProvider(event.target.value as VibeProvider)}
              disabled={kind === 'sound' || kind === 'dialogue'}>
              {PROVIDERS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          )}
          {choices.length > 0 && (
            <select aria-label="Model" className={select} value={model} onChange={(event) => setModel(event.target.value)}>
              {choices.map((choice) => <option key={choice} value={choice}>{choice}</option>)}
            </select>
          )}
          {provider === 'gemini' && kind === 'image' && <>
            {option('aspect_ratio', 'Shape', ['1:1', '4:5', '3:4', '2:3', '9:16', '16:9', '3:2', '4:3', '5:4', '21:9'])}
            {option('image_size', 'Size', ['1K', '2K', '4K', '8K'])}
            {option('background', 'Background', ['transparent', 'opaque'])}
          </>}
          {provider === 'gemini' && kind === 'video' && <>
            {option('aspect_ratio', 'Shape', ['16:9', '9:16'])}
            {option('duration', 'Length', ['3s', '5s', '8s', '10s', '12s', '15s'])}
            {option('resolution', 'Quality', ['360p', '720p', '1080p', '4k'])}
          </>}
          {tab === 'voice' && kind !== 'dialogue' && kind !== 'voice' && voices.length > 0 && (
            <select aria-label="Voice" className={cn(select, 'max-w-[11rem]')} value={voice} onChange={(event) => setVoice(event.target.value)}>
              {voices.map((item) => <option key={item.id} value={item.id}>{item.name}{item.designed ? ' (yours)' : ''}</option>)}
            </select>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <input ref={upload} type="file" accept={ACCEPT[tab]} className="hidden" onChange={(event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) client.upload(file).then(onMade, (reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
          }} />
          <button type="button" className={barButton} onClick={() => upload.current?.click()}><Upload className="h-3.5 w-3.5" />Add a file</button>
        </div>
      </PaneBar>
      {error && <StudioNotice onDismiss={() => setError('')}>{error}</StudioNotice>}
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {shown.length === 0 ? (
          <StudioEmpty icon={icon} title="Nothing here yet">
            {tab === 'library' ? 'Everything you and Oubli make in Vibe is kept here.' : 'Describe what you want below, or add a file to work from.'}
          </StudioEmpty>
        ) : (
          <ul className={cn('grid gap-3', tab === 'image' || tab === 'video' || tab === 'library' ? 'grid-cols-[repeat(auto-fill,minmax(180px,1fr))]' : 'grid-cols-1')}>
            {shown.map((item) => (
              <li key={item.id}>
                <Artifact className={cn('group rounded-xl', source === item.id && 'border-volt ring-2 ring-volt/30')}>
                  <ArtifactContent className="p-0">
                    <Media item={item} url={client.fileUrl(item.id)} />
                  </ArtifactContent>
                  <ArtifactHeader className="gap-1 border-b-0 border-t px-2 py-1.5">
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setSource(source === item.id ? null : item.id)}
                      title={source === item.id ? 'Stop changing this one' : 'Change this one'}>
                      <ArtifactTitle className="truncate text-[12.5px] font-semibold">{item.title}</ArtifactTitle>
                      <ArtifactDescription className="truncate font-mono text-[10.5px]">{item.model ?? item.provider} · {item.kind}</ArtifactDescription>
                    </button>
                    <ArtifactActions>
                      {tab !== 'library' && (
                        <ArtifactAction icon={Pin} label="Use as a reference" tooltip="Use as a reference"
                          aria-pressed={references.includes(item.id)}
                          className={cn('size-7', references.includes(item.id) && 'text-blurple-700 dark:text-blurple-300')}
                          onClick={() => setReferences(references.includes(item.id) ? references.filter((id) => id !== item.id) : [...references, item.id])} />
                      )}
                      {item.run && (
                        <ArtifactAction icon={SquareArrowOutUpRight} label="Open in Squad" tooltip={item.kind === 'round_table' ? 'Open its live room in Squad' : 'Play it in Squad'}
                          className="size-7" onClick={() => openRun(item.run ?? '')} />
                      )}
                      <a className={barIconButton} href={client.fileUrl(item.id)} download={item.title} title="Download" aria-label="Download"><Download className="h-3.5 w-3.5" /></a>
                      <ArtifactAction icon={Trash2} label="Delete" tooltip="Delete" className="size-7"
                        onClick={() => { client.forget(item.id).then(onMade, (reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason))) }} />
                    </ArtifactActions>
                  </ArtifactHeader>
                  {item.text && item.kind === 'song' && <p className="max-h-24 overflow-y-auto whitespace-pre-wrap px-2 pb-2 text-[11.5px] text-ink-muted dark:text-ink-inverse-muted">{item.text}</p>}
                </Artifact>
              </li>
            ))}
          </ul>
        )}
      </div>
      {tab !== 'library' && (
        <form className="shrink-0 border-t border-surface-200/80 p-2.5 dark:border-surface-800" onSubmit={(event) => { event.preventDefault(); submit() }}>
          {(picked || references.length > 0) && (
            <div className="mb-2 flex flex-wrap items-center gap-1.5 text-[11.5px] text-ink-muted dark:text-ink-inverse-muted">
              {picked && <span className="inline-flex items-center gap-1 rounded-full bg-volt/10 px-2 py-0.5 font-medium text-ink dark:text-ink-inverse">
                Changing {picked.title}<button type="button" aria-label="Stop changing it" onClick={() => setSource(null)}><X className="h-3 w-3" /></button></span>}
              {references.length > 0 && <span>{references.length} reference{references.length === 1 ? '' : 's'}</span>}
              {picked && provider === 'elevenlabs' && picked.mime.startsWith('audio/') && <>
                <button type="button" className={barButton} disabled={busy} onClick={() => void run({ kind: 'stems', prompt: '', source: picked.id, provider: 'elevenlabs' })}>Split into stems</button>
                <button type="button" className={barButton} disabled={busy} onClick={() => void run({ kind: 'isolated', prompt: '', source: picked.id, provider: 'elevenlabs' })}>Clean the voice</button>
              </>}
              {picked && provider === 'elevenlabs' && picked.kind === 'video' && (
                <button type="button" className={barButton} disabled={busy} onClick={() => void run({ kind: 'song', prompt, source: picked.id, provider: 'elevenlabs' })}>Score it</button>
              )}
            </div>
          )}
          <div className="flex items-end gap-2">
            <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={kind === 'dialogue' ? 3 : 2}
              onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submit() } }}
              placeholder={kind === 'dialogue' ? 'One line each, as Name: what they say' : picked ? 'Describe the change…' : kind === 'speech' ? 'What to say…' : 'Describe what to make…'}
              className="min-h-[44px] flex-1 resize-none rounded-lg border border-surface-200 bg-surface-0 px-3 py-2 text-[13px] text-ink outline-none focus:border-volt dark:border-surface-800 dark:bg-surface-900 dark:text-ink-inverse" />
            <button type="submit" className={cn(primaryButton, 'h-9 px-3')} disabled={busy}>
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}{picked ? 'Change it' : 'Make'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

/** A Squad run in a new tab: its page plays a podcast and holds a round table's live room. */
function openRun(run: string) {
  const url = researchUrl(run)
  const id = useTabStore.getState().createTab(url, true)
  void window.electron?.tabs.create(url, id).then(() => window.electron?.tabs.switch(id)).catch(() => undefined)
}

function Media({ item, url }: { item: VibeItem; url: string }) {
  if (item.mime.startsWith('image/')) return <Image src={url} alt={item.title} className="aspect-square w-full rounded-none bg-surface-100 object-contain dark:bg-surface-850" />
  if (item.mime.startsWith('video/')) return <video src={url} controls playsInline className="aspect-video w-full bg-black" />
  if (item.mime.startsWith('audio/')) return (
    <div className="p-2">
      <AudioPlayer className="w-full">
        <AudioPlayerElement src={url} />
        <AudioPlayerControlBar className="w-full">
          <AudioPlayerPlayButton />
          <AudioPlayerTimeDisplay />
          <AudioPlayerTimeRange />
          <AudioPlayerDurationDisplay />
          <AudioPlayerMuteButton />
        </AudioPlayerControlBar>
      </AudioPlayer>
    </div>
  )
  return <p className="px-2 pt-2 text-[12px] text-ink-muted dark:text-ink-inverse-muted">{item.mime === 'application/zip' ? 'Stems, as a zip to download' : item.kind === 'round_table' ? 'A round table, held live in Squad' : item.mime}</p>
}
