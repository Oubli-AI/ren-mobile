/**
 * What Vibe makes next, shared by the prompt box and the studio's tabs. The prompt box asks for it before anything is
 * sent, then for its model: a picture, a clip, a song or a voice is one request to that model (`/vibe/make`), a world
 * starts in the Worlds tab, Play Oubli opens its live conversation, and the Vibe agent makes the rest (`makes.ts`).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ModelSelectorProps } from '@/components/agent-panel/ModelSelector'
import type { WorkspaceChat } from '@/components/agent-panel/usePanelChat'
import { useAgentUi } from '@/context/AgentUiContext'
import { API_BASE_URL } from '@/lib/api-base'
import { createVibeClient, dialogueLines, vibeTab, type VibeItem, type VibeMake, type VibeModel, type VibeModelKind, type VibeModels } from '@/lib/vibe-api'
import type { VibeChoiceId } from './makes'

export const why = (reason: unknown): string => reason instanceof Error ? reason.message : String(reason)
export interface VibeWorldAsk { prompt: string; model: string; picture: string }

export function useVibeMaker(userId: string, chat: WorkspaceChat | null) {
  const client = useMemo(() => createVibeClient(API_BASE_URL, userId), [userId])
  const { startDuplex } = useAgentUi()

  const [items, setItems] = useState<VibeItem[]>([])
  const [revision, setRevision] = useState(0)
  const refresh = useCallback(() => setRevision((value) => value + 1), [])
  // The agent's vibe_create lands in the library: read it again whenever one of its tool calls finishes.
  const toolSignal = useMemo(() => (chat?.messages ?? []).reduce((count, message) =>
    count + message.parts.filter((part) => part.kind === 'tool' && part.finished).length, 0), [chat?.messages])
  useEffect(() => { client.library().then(setItems, () => undefined) }, [client, revision, toolSignal])
  /** Brings a file into the library and has the next prompt work from it. */
  const bring = (file: File) => client.upload(file).then((item) => {
    setItems((all) => [item, ...all])
    setReferences((all) => [...all, item.id])
  }, (reason: unknown) => setError(why(reason)))

  const [models, setModels] = useState<VibeModels | null>(null)
  const [modelsError, setModelsError] = useState('')
  const loadModels = useCallback(() => {
    client.models().then((found) => { setModels(found); setModelsError('') }, (reason: unknown) => setModelsError(why(reason)))
  }, [client])
  useEffect(loadModels, [loadModels])

  const [picked, setPicked] = useState<VibeChoiceId | null>(null)
  // A conversation under way with nothing picked is the Vibe agent's.
  const kind = picked ?? (chat?.messages.length ? 'game' : null)
  const [picks, setPicks] = useState<Partial<Record<VibeModelKind, VibeModel>>>({})
  const [voice, setVoice] = useState('')
  /** The library item the next prompt changes, and the ones it works from. */
  const [source, setSource] = useState<string | null>(null)
  const [references, setReferences] = useState<string[]>([])
  const [making, setMaking] = useState<VibeMake[]>([])
  const [error, setError] = useState('')
  /** The studio's tab for what the prompt box made last; null until it makes something in this conversation. */
  const [show, setShow] = useState<{ tab: string } | null>(null)
  const world = useRef<VibeWorldAsk | null>(null)
  /** A world asked for in the prompt box, once: coming back to its tab never starts it again. */
  const takeWorld = useCallback(() => { const asked = world.current; world.current = null; return asked }, [])

  const modelFor = (kind: VibeModelKind): VibeModel | undefined => picks[kind] ?? models?.[kind].models[0]
  /** The model picker for a kind: only the models that make it. */
  const picker = (kind: VibeModelKind): ModelSelectorProps => {
    const { models: listed, errors } = models?.[kind] ?? { models: [], errors: {} }
    const model = modelFor(kind)
    return {
      makers: true, disabled: false, value: model?.id ?? '', provider: model?.provider, effort: '', models: listed, providerErrors: errors,
      providers: Object.fromEntries([...listed.map((item) => item.provider), ...Object.keys(errors)].map((id) => [id, true])),
      providersLoading: false, providersError: '', modelsLoading: !models && !modelsError, modelsError, onOpen: loadModels,
      onChange: (id, provider) => {
        const next = listed.find((item) => item.id === id && item.provider === provider)
        if (next) setPicks((all) => ({ ...all, [kind]: next }))
      },
    }
  }

  const google = (kind: VibeModelKind) => modelFor(kind)?.provider === 'gemini'
  /** Of Google's song models, the one that changes a song and follows a recording
   * (https://aistudio.google.com/docs/music-generation#limitations). */
  const lyria4 = modelFor('song')?.id === 'lyria-4'
  /** The picked library item, when the model making [kind] changes it: Google changes its own pictures and clips, and its songs
   * with Lyria 4, the others work from a picture or, for a clip, a clip, and ElevenLabs re-speaks a recording. */
  const changing = (kind: VibeModelKind): VibeItem | undefined => {
    const shows = kind === 'image' || kind === 'video'
    return items.find((item) => item.id === source && (google(kind) ? item.kind === kind && (shows || (kind === 'song' && lyria4))
      : shows ? item.mime.startsWith('image/') || item.mime.startsWith(`${kind}/`) : kind === 'speech' && item.mime.startsWith('audio/')))
  }
  /** The marked library items that go along to the model making [kind], which are what it takes: pictures for a picture or a
   * world, a recording for a song, pictures and clips for a clip, and for ElevenLabs' clips recordings too. */
  const given = (kind: VibeModelKind): VibeItem[] => {
    const takes = kind === 'image' || kind === 'world' ? ['image/'] : kind === 'song' && lyria4 ? ['audio/'] : kind !== 'video' ? []
      : modelFor(kind)?.provider === 'elevenlabs' ? ['image/', 'video/', 'audio/'] : ['image/', 'video/']
    return references.flatMap((id) => items.filter((item) => item.id === id && takes.some((type) => item.mime.startsWith(type))))
  }

  /** One request; what it makes lands in the library. False, with why in `error`, when it couldn't. */
  const run = async (make: VibeMake): Promise<boolean> => {
    setError('')
    setMaking((all) => [make, ...all])
    try {
      await client.make(make)
      refresh()
      return true
    } catch (reason) {
      setError(why(reason))
      return false
    } finally {
      setMaking((all) => all.filter((item) => item !== make))
    }
  }
  /** Makes [kind] from [prompt] with the model picked for it. */
  const make = async (kind: VibeMake['kind'] & VibeModelKind, prompt: string, options: Record<string, unknown> = {}): Promise<boolean> => {
    const model = modelFor(kind)
    if (!model) { setError(modelsError || 'The models are still loading.'); return false }
    const change = changing(kind)
    try {
      const lines = kind === 'dialogue' ? { lines: dialogueLines(prompt, await client.voices(model.provider)) } : {}
      return await run({ kind, provider: model.provider, model: model.id, prompt, references: given(kind).map((item) => item.id),
        options: { ...options, ...lines }, ...(kind === 'speech' ? { voice } : {}), ...(change ? { source: change.id } : {}) })
    } catch (reason) {
      setError(why(reason))
      return false
    }
  }
  /** What the prompt box sends once a kind the picked model makes itself is picked. What went along goes with it, as an
   * attachment does, and comes back when it couldn't be made. */
  const send = async (kind: VibeModelKind, prompt: string): Promise<boolean> => {
    if (kind === 'play') {
      setShow({ tab: 'preview' })
      startDuplex('play')
      return true
    }
    setSource(null)
    setReferences([])
    if (kind === 'world') {
      world.current = { prompt, model: modelFor(kind)?.id ?? '', picture: given(kind)[0]?.id ?? '' }
      setShow({ tab: 'world' })
      return true
    }
    setShow({ tab: vibeTab({ kind, mime: '' }) })
    if (await make(kind, prompt)) return true
    setSource((now) => now ?? source)
    setReferences((now) => now.length ? now : references)
    return false
  }
  const reset = () => { setPicked(null); setShow(null); setSource(null); setReferences([]); setError('') }

  return { client, items, refresh, bring, kind, setPicked, picker, modelFor, voice, setVoice, source, setSource, references, setReferences,
    changing, given, making, run, make, send, error, setError, show, takeWorld, reset }
}

export type VibeMaker = ReturnType<typeof useVibeMaker>
