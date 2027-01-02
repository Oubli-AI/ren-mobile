/**
 * The models every agent conversation can run on, as Oubli's server lists them per provider, with the reasoning levels of
 * each. The model picker and its hosts share them (`ModelSelector`).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { API_BASE_URL } from '@/lib/api-base'
import { readableModelName } from '@/lib/model-names'
import { ELEVENLABS_MODEL, ELEVENLABS_PROVIDER } from '@/lib/elevenlabs-agents'

export interface AgentModelOption {
  id: string
  /** The provider's own name for it; without one the id is made readable. */
  name?: string | undefined
  owned_by?: string | undefined
  provider?: string | undefined
}

export interface AgentModelSelection {
  model: string
  provider: string
  effort: string
}

// Empty model delegates initial defaults to the backend.
export const DEFAULT_AGENT_MODEL = ''

const API = API_BASE_URL
const PROVIDERS = [
  // The owner's ElevenLabs agents, which the agent panel offers itself (`AgentConversation`); the backend never lists them.
  { id: ELEVENLABS_PROVIDER, label: 'ElevenLabs' },
  { id: 'telnyx', label: 'Telnyx' },
  { id: 'gemini', label: 'Gemini AI Studio' },
  { id: 'nim', label: 'NVIDIA NIM' },
  { id: 'openai', label: 'OpenAI' },
  { id: 'anthropic', label: 'Anthropic' },
  { id: 'xai', label: 'xAI' },
  { id: 'mistral', label: 'Mistral' },
  { id: 'deepseek', label: 'DeepSeek' },
] as const

export function providerLabel(provider: string): string {
  return PROVIDERS.find((item) => item.id === provider)?.label ?? provider
}

export function modelOptionValue(model: Pick<AgentModelOption, 'id' | 'provider'>): string {
  return model.provider ? `${model.provider}::${model.id}` : model.id
}

export function parseModelOptionValue(value: string): { provider: string; id: string } {
  const sep = value.indexOf('::')
  return sep <= 0 ? { provider: '', id: value } : { provider: value.slice(0, sep), id: value.slice(sep + 2) }
}

export const nameOf = (model: AgentModelOption): string => model.name || readableModelName(model.id)

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

function normalizeModels(raw: unknown): AgentModelOption[] {
  if (!Array.isArray(raw)) throw new Error('The model catalogue returned an invalid response.')
  const seen = new Set<string>()
  const models: AgentModelOption[] = []
  for (const item of raw) {
    const entry = record(item)
    const id = typeof item === 'string' ? item : entry["id"]
    if (typeof id !== 'string' || !id.trim()) continue
    const provider = typeof entry["provider"] === 'string' ? entry["provider"] : undefined
    const identity = modelOptionValue({ id, provider })
    if (seen.has(identity)) continue
    seen.add(identity)
    models.push({ id, provider, owned_by: typeof entry["owned_by"] === 'string' ? entry["owned_by"] : undefined })
  }
  return models
}

const texts = (value: unknown): Record<string, string> =>
  Object.fromEntries(Object.entries(record(value)).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))

function parseCatalogue(raw: unknown) {
  const data = record(raw)
  return {
    models: normalizeModels(data["data"]),
    defaultModel: typeof data["default_model"] === 'string' ? data["default_model"] : '',
    defaultProvider: typeof data["default_provider"] === 'string' ? data["default_provider"] : '',
    defaults: texts(data["defaults"]),
    providerErrors: texts(data["errors"]),
  }
}

function parseProviders(raw: unknown): Record<string, boolean> {
  const data = record(raw)
  if (!data["providers"] || typeof data["providers"] !== 'object' || Array.isArray(data["providers"])) {
    throw new Error('Provider configuration returned an invalid response.')
  }
  const providers = record(data["providers"])
  // The backend lists only the providers it offers for chat (RON_CHAT_PROVIDERS); true/false is key presence.
  return Object.fromEntries(PROVIDERS.filter(({ id }) => id in providers).map(({ id }) => [id, providers[id] === true]))
}

function parseEfforts(raw: unknown): string[] {
  const data = record(raw)
  if (!Array.isArray(data["efforts"]) || data["efforts"].some((effort) => typeof effort !== 'string' || !effort)) {
    throw new Error('Reasoning capabilities returned an invalid response.')
  }
  return [...new Set(data["efforts"] as string[])]
}

// Results are keyed by both URL and retry generation. A previous model's
// capabilities can never be used during the render before effect cleanup.
// The same URL's last answer stays in view while it is asked again.
function useResource<T>(url: string | null, parse: (raw: unknown) => T) {
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<{ key: string; url: string; data?: T; error?: string }>()
  const controller = useRef<AbortController | null>(null)
  const key = `${url ?? ''}:${revision}`
  const refresh = useCallback(() => {
    controller.current?.abort()
    setRevision((current) => current + 1)
  }, [])
  useEffect(() => {
    if (!url) return
    const request = new AbortController()
    controller.current = request
    void (async () => {
      try {
        const response = await fetch(url, { credentials: 'include', signal: request.signal })
        if (!response.ok) throw new Error(`Request failed (HTTP ${response.status}). Please retry.`)
        const data = parse(await response.json())
        if (!request.signal.aborted) setResult({ key, url, data })
      } catch (error) {
        if (!request.signal.aborted) setResult({ key, url, error: error instanceof Error ? error.message : 'Request failed. Please retry.' })
      }
    })()
    return () => request.abort()
  }, [url, key, parse])
  const current = result?.key === key ? result : undefined
  const data = current ? current.data : result?.url === url ? result.data : undefined
  return { data, error: current?.error ?? '', loading: Boolean(url && !current), refresh }
}

/** A picker's catalogue with the owner's ElevenLabs agents first: every agent conversation offers them. */
export function withElevenLabs<T extends { providers: Record<string, boolean>; models: AgentModelOption[] }>(catalogue: T): T {
  return { ...catalogue, providers: { [ELEVENLABS_PROVIDER]: true, ...catalogue.providers },
    models: [{ id: ELEVENLABS_MODEL, provider: ELEVENLABS_PROVIDER }, ...catalogue.models] }
}

/** A picker's starting selection: the backend's default (Mistral 5 Flash, Tim 2026-12-17); ElevenLabs stays a choice. */
export const DEFAULT_SELECTION: AgentModelSelection = { model: DEFAULT_AGENT_MODEL, provider: '', effort: '' }

export function useAgentModels() {
  // Configuration must remain independent: a catalogue outage must not hide
  // which providers are configured, and catalogue entries never imply a key.
  const catalogue = useResource(`${API}/models`, parseCatalogue)
  const config = useResource(`${API}/config`, parseProviders)
  const refresh = useCallback(() => { catalogue.refresh(); config.refresh() }, [catalogue.refresh, config.refresh])
  // Automatic defaults outlast a catalogue that failed.
  const [defaults, setDefaults] = useState({ defaultModel: DEFAULT_AGENT_MODEL, defaultProvider: '' })
  useEffect(() => {
    if (catalogue.data) setDefaults({ defaultModel: catalogue.data.defaultModel, defaultProvider: catalogue.data.defaultProvider })
  }, [catalogue.data])
  return {
    ...defaults,
    /** Each provider's own default model, by provider. */
    defaults: catalogue.data?.defaults ?? {},
    models: catalogue.data?.models ?? [],
    providerErrors: catalogue.data?.providerErrors ?? {},
    modelsLoading: catalogue.loading,
    modelsError: catalogue.error,
    providers: config.data ?? {},
    providersLoading: config.loading,
    providersError: config.error,
    refresh,
  }
}

export function useModelEfforts(modelId: string, provider = '', enabled = false) {
  const url = enabled && modelId
    ? `${API}/models/${encodeURIComponent(modelId)}/efforts?provider=${encodeURIComponent(provider)}` : null
  const resource = useResource(url, parseEfforts)
  return { efforts: resource.data ?? [], loading: resource.loading, error: resource.error,
    ready: resource.data !== undefined && Boolean(url), refresh: resource.refresh }
}
