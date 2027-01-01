/**
 * Renderer client for Vibe's studio (`agent/api/endpoints/vibe.py`, `core/studio.py`): the user's library, what to make
 * or change in it, files the user brings, the models and voices, and Genie 4 worlds. No React, no `@/` imports
 * (node-testable).
 */

export type VibeProvider = 'gemini' | 'elevenlabs' | 'nim' | 'xai'
export type VibeKind = 'music' | 'song' | 'sound' | 'speech' | 'voice' | 'image' | 'video' | 'dialogue' | 'stems' | 'isolated'
/** What the library keeps: what the studio makes, and the Vibe agent's podcasts and round tables, which a Squad run holds. */
export type VibeKept = VibeKind | 'podcast' | 'round_table'

export interface VibeItem {
  id: string
  kind: VibeKept
  provider: VibeProvider | 'deepgram' | 'livekit'
  title: string
  prompt: string
  mime: string
  created_at: string
  voice: string | null
  model: string | null
  interaction: string | null
  source: string | null
  text: string
  /** The Squad run that plays a podcast and holds a round table's live room. */
  run: string | null
}

export interface VibeVoice { id: string; name: string; provider: VibeProvider; description: string; designed: boolean; preview_url: string | null }

/** What a provider's model makes; `play` is the live conversation Play Oubli opens. */
export type VibeModelKind = 'world' | 'image' | 'video' | 'song' | 'sound' | 'speech' | 'voice' | 'dialogue' | 'play'
export interface VibeModel { provider: VibeProvider; id: string; name: string }
/** Every provider's models for each kind, as the provider lists them, and why one's list couldn't be read (`GET /vibe/models`). */
export type VibeModels = Record<VibeModelKind, { models: VibeModel[]; errors: Partial<Record<VibeProvider, string>> }>

export interface VibeMake {
  kind: VibeKind
  provider: VibeProvider
  prompt: string
  title?: string
  model?: string
  voice?: string
  style?: string
  seconds?: number | null
  /** A library item to change, re-speak, clean, split or score. */
  source?: string
  /** Library items the model works from. */
  references?: string[]
  /** The model's own output fields; for a dialogue, its `lines`. */
  options?: Record<string, unknown>
}

/** A Genie 4 world to play: its interaction and the short-lived token the page connects with. */
export interface VibeWorld { interactionId: string; authToken: string; prompt: string; picture: string }

export function createVibeClient(baseUrl: string, userId: string, fetcher: typeof fetch = fetch) {
  const root = `${baseUrl.replace(/\/$/, '')}/vibe`
  const user = encodeURIComponent(userId)
  async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await fetcher(`${root}${path}`, { credentials: 'include', ...init })
    if (!response.ok) {
      const detail = await response.json().then((body: { detail?: unknown }) => body.detail, () => '')
      throw new Error(typeof detail === 'string' && detail ? detail : `Vibe answered ${response.status}`)
    }
    return response.status === 204 ? (undefined as T) : await response.json() as T
  }
  const json = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  return {
    library: () => call<VibeItem[]>(`/library?user_id=${user}`),
    make: (make: VibeMake) => call<VibeItem[]>('/make', json({ user_id: userId, title: '', ...make })),
    upload: (file: File) => {
      const form = new FormData()
      form.append('user_id', userId)
      form.append('file', file)
      return call<VibeItem>('/upload', { method: 'POST', body: form })
    },
    forget: (item: string) => call<null>(`/library/${encodeURIComponent(item)}?user_id=${user}`, { method: 'DELETE' }),
    models: () => call<VibeModels>('/models'),
    voices: (provider: VibeProvider) => call<VibeVoice[]>(`/voices?user_id=${user}&provider=${provider}`),
    world: (model: string, prompt: string, picture = '') => call<VibeWorld>('/world', json({ user_id: userId, model, prompt, picture })),
    /** Where an item's file is served (the page's cookie carries the pass). */
    fileUrl: (item: string) => `${root}/library/${encodeURIComponent(item)}?user_id=${user}`,
  }
}

export type VibeClient = ReturnType<typeof createVibeClient>

/** Which studio tab shows an item. */
export function vibeTab(item: Pick<VibeItem, 'kind' | 'mime'>): 'image' | 'video' | 'music' | 'voice' {
  if (item.kind === 'image') return 'image'
  if (item.kind === 'video') return 'video'
  if (item.kind === 'speech' || item.kind === 'voice' || item.kind === 'dialogue' || item.kind === 'isolated' ||
    item.kind === 'podcast' || item.kind === 'round_table') return 'voice'
  return 'music'
}

/** Dialogue lines written as `Name: what they say`, each name matched to one of the voices. */
export function dialogueLines(text: string, voices: Pick<VibeVoice, 'id' | 'name'>[]): { voice: string; text: string }[] {
  const byName = new Map(voices.map((voice) => [voice.name.toLowerCase(), voice.id]))
  return text.split('\n').flatMap((line) => {
    const match = /^\s*([^:]+):\s*(.+)$/.exec(line)
    if (!match) return []
    const voice = byName.get(match[1]!.trim().toLowerCase())
    if (!voice) throw new Error(`No voice named ${match[1]!.trim()}.`)
    return [{ voice, text: match[2]!.trim() }]
  })
}
