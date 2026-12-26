import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react'
import { CheckIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline'
import type { LucideIcon } from 'lucide-react'
import {
  ModelSelector as AiModelSelector,
  ModelSelectorContent as AiModelSelectorContent,
  ModelSelectorEmpty as AiModelSelectorEmpty,
  ModelSelectorGroup as AiModelSelectorGroup,
  ModelSelectorInput as AiModelSelectorInput,
  ModelSelectorItem as AiModelSelectorItem,
  ModelSelectorList as AiModelSelectorList,
  ModelSelectorName as AiModelSelectorName,
  ModelSelectorSeparator as AiModelSelectorSeparator,
  ModelSelectorTrigger as AiModelSelectorTrigger,
} from '@/components/ai-elements/model-selector'
import { Command } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { API_BASE_URL } from '@/lib/api-base'
import { cn } from '@/utils/cn'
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

function providerLabel(provider: string): string {
  return PROVIDERS.find((item) => item.id === provider)?.label ?? provider
}

export function modelOptionValue(model: Pick<AgentModelOption, 'id' | 'provider'>): string {
  return model.provider ? `${model.provider}::${model.id}` : model.id
}

export function parseModelOptionValue(value: string): { provider: string; id: string } {
  const sep = value.indexOf('::')
  return sep <= 0 ? { provider: '', id: value } : { provider: value.slice(0, sep), id: value.slice(sep + 2) }
}

const SPECIAL_WORDS: Record<string, string> = {
  deepseek: 'DeepSeek',
  gpt: 'GPT',
  glm: 'GLM',
  ttv: 'TTV',
}

function readableModelName(id: string): string {
  const rawName = id.includes('/') ? id.split('/').slice(1).join('/') : id
  // ElevenLabs writes its ids with underscores ("music_v2_5").
  const words = rawName.replace(/(\d)_(?=\d)/g, '$1.').split(/[-_]/)
  const formatted: string[] = []
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index] ?? ''
    const special = SPECIAL_WORDS[word.toLowerCase()]
    if (/^\d+$/.test(word) && /^\d+$/.test(words[index + 1] ?? '')) {
      const numericParts = [word]
      while (/^\d+$/.test(words[index + 1] ?? '')) numericParts.push(words[++index] ?? '')
      formatted.push(numericParts.join('.'))
    } else if (special) formatted.push(special)
    else formatted.push(word.charAt(0).toUpperCase() + word.slice(1))
  }
  return formatted.join(' ')
}

const nameOf = (model: AgentModelOption): string => model.name || readableModelName(model.id)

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

function parseCatalogue(raw: unknown) {
  const data = record(raw)
  return {
    models: normalizeModels(data["data"]),
    defaultModel: typeof data["default_model"] === 'string' ? data["default_model"] : '',
    defaultProvider: typeof data["default_provider"] === 'string' ? data["default_provider"] : '',
    providerErrors: Object.fromEntries(Object.entries(record(data["errors"])).filter((entry): entry is [string, string] => typeof entry[1] === 'string')),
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
function useResource<T>(url: string | null, parse: (raw: unknown) => T) {
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState<{ key: string; data?: T; error?: string }>()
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
        if (!request.signal.aborted) setResult({ key, data })
      } catch (error) {
        if (!request.signal.aborted) setResult({ key, error: error instanceof Error ? error.message : 'Request failed. Please retry.' })
      }
    })()
    return () => request.abort()
  }, [url, key, parse])
  const current = result?.key === key ? result : undefined
  return { data: current?.data, error: current?.error ?? '', loading: Boolean(url && !current), refresh }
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
  // Retain automatic defaults across retries, but never retain stale inventory.
  const [defaults, setDefaults] = useState({ defaultModel: DEFAULT_AGENT_MODEL, defaultProvider: '' })
  useEffect(() => {
    if (catalogue.data) setDefaults({ defaultModel: catalogue.data.defaultModel, defaultProvider: catalogue.data.defaultProvider })
  }, [catalogue.data])
  return {
    ...defaults,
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

const muted = 'text-ink-muted dark:text-ink-inverse-muted'
const focus = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blurple-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-surface-900'
const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** A level above the providers: what is being made in Vibe. Each choice brings its own models. */
export interface ModelChoices {
  /** The level's heading, and what the trigger asks until a choice is picked. */
  heading: string
  items: readonly { id: string; label: string; icon: LucideIcon }[]
  value: string
  onPick: (id: string) => void
}

export interface ModelSelectorProps {
  value: string
  provider?: string | undefined
  effort?: string | undefined
  models: AgentModelOption[]
  providers?: Record<string, boolean> | undefined
  providersLoading?: boolean | undefined
  providersError?: string | undefined
  modelsLoading?: boolean | undefined
  modelsError?: string | undefined
  providerErrors?: Record<string, string> | undefined
  disabled?: boolean | undefined
  className?: string | undefined
  onChange: (modelId: string, provider: string, effort: string) => void
  onOpen?: (() => void) | undefined
  /** A last row under the reasoning levels: Squad's research depth, and only Squad's. */
  footer?: ReactNode
  /** What is being made, picked before the model (Vibe). */
  choices?: ModelChoices | undefined
  /** Models that make something rather than reason: every one under its provider's heading, and a pick closes the picker. */
  makers?: boolean | undefined
  triggerRef?: Ref<HTMLButtonElement> | undefined
}

/**
 * The model picker: opens with the configured providers, drills into a provider's models on click (or searches
 * across all models when typing), and shows the chosen model's reasoning levels along the bottom. Picking a model
 * applies it at once with the provider's default reasoning ("Auto"); picking a level applies it and closes. The
 * levels are whatever `GET /models/{id}/efforts` reports for the chosen model, and the row is absent for a model
 * with none. With `choices` (Vibe) it opens one level higher, on what to make, and drills into that choice's models;
 * a locked conversation then lists only its own model, since what to make can still change. Vibe's is a menu on the
 * prompt box, as the composer's context menu is; the panel's is a dialog.
 */
export function ModelSelector({ value, provider = '', effort = '', models, providers = {}, providersLoading = false,
  providersError = '', modelsLoading = false, modelsError = '', providerErrors = {}, disabled: locked, className, onChange, onOpen, footer,
  choices, makers = false, triggerRef }: ModelSelectorProps) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [choosing, setChoosing] = useState(false)
  const [selectedProvider, setSelectedProvider] = useState<string | null>(null)
  const disabled = Boolean(locked && !choices)
  const picked = choices?.items.find((item) => item.id === choices.value)
  const capabilities = useModelEfforts(value, provider,
    open && !locked && !choosing && !makers && Boolean(value && provider) && provider !== ELEVENLABS_PROVIDER)
  const current = models.find((model) => model.id === value && model.provider === provider)
  const modelName = value ? nameOf(current ?? { id: value }) : 'Default model'
  const level = effort && (!capabilities.ready || capabilities.efforts.includes(effort)) ? effort : ''
  const summary = choices && !picked ? choices.heading
    : [picked?.label, (value || !makers) && modelName, level && capitalize(level)].filter(Boolean).join(' · ')
  const loading = providersLoading || modelsLoading
  const failure = providersError || modelsError
  const query = search.trim().toLowerCase()
  const sections = useMemo(() => {
    // In the order the host gives them.
    return Object.keys(providers).filter((id) => providers[id] === true).map((id) => ({
      id, label: providerLabel(id),
      error: providerErrors[id] ?? '',
      models: models.filter((model) => model.provider === id && (!locked || (model.id === value && id === provider)) &&
        (!query || `${model.id} ${nameOf(model)} ${providerLabel(id)}`.toLowerCase().includes(query))),
    })).filter((section) => section.models.length || (section.error && !query && !locked))
  }, [models, providers, providerErrors, query, locked, value, provider])

  const activeSection = selectedProvider ? sections.find((section) => section.id === selectedProvider) ?? null : null
  const showModels = Boolean(selectedProvider || query || makers || locked)
  const visibleSections = selectedProvider ? (activeSection ? [activeSection] : []) : sections

  useEffect(() => {
    if (disabled) setOpen(false)
  }, [disabled])

  const menu = Boolean(choices || makers)
  const Picker = menu ? Popover : AiModelSelector
  const Trigger = menu ? PopoverTrigger : AiModelSelectorTrigger
  return <Picker open={open && !disabled} onOpenChange={(next) => {
    if (next && disabled) return
    if (next) { setSearch(''); setSelectedProvider(null); setChoosing(Boolean(choices)); onOpen?.() }
    setOpen(next)
  }}>
    <Trigger asChild>
      <button ref={triggerRef} type="button" disabled={disabled}
        title={choices && !picked ? choices.heading : `${providerLabel(provider)}${value ? ` · ${value}` : ''}${locked ? '\nLocked for this conversation' : ''}`}
        aria-label={choices && !picked ? choices.heading : `Model: ${summary}${locked ? '. Locked for this conversation' : ''}`}
        className={cn('inline-flex h-9 min-w-0 items-center gap-1.5 rounded-xl border border-surface-200/80 bg-white/70 px-2.5 text-xs font-semibold text-ink shadow-sm transition-colors hover:border-blurple-600 dark:hover:border-blurple-400 dark:border-surface-700 dark:bg-surface-850/80 dark:text-ink-inverse disabled:cursor-not-allowed disabled:opacity-60', focus, className,
          choices && !picked && 'border-ink bg-ink text-surface-0 transition-opacity hover:opacity-85 dark:border-ink-inverse dark:bg-ink-inverse dark:text-ink')}>
        {picked && <picked.icon aria-hidden className="h-3.5 w-3.5 shrink-0" />}
        <span className="min-w-0 flex-1 truncate text-left">{summary}</span>
        <ChevronDownIcon aria-hidden="true" className="h-3.5 w-3.5 shrink-0 opacity-60" />
      </button>
    </Trigger>
    <PickerContent menu={menu} title={choosing && choices ? choices.heading : 'Choose a model'}>
      {!choosing && <AiModelSelectorInput
        value={search}
        onValueChange={setSearch}
        aria-label="Search models"
        placeholder={selectedProvider ? `Search ${providerLabel(selectedProvider)} models…` : 'Search models…'}
      />}

      {(selectedProvider || (choices && !choosing)) && <div className="border-b border-surface-200 px-2 py-1 dark:border-surface-700">
        <button type="button"
          onClick={() => { if (selectedProvider) setSelectedProvider(null); else setChoosing(true); setSearch('') }}
          className={cn('flex w-full items-center gap-1.5 rounded-lg px-2 py-1 text-left text-xs font-medium transition-colors hover:bg-surface-100 dark:hover:bg-surface-800', muted, focus)}>
          <ChevronLeftIcon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
          <span>{selectedProvider ? 'All providers' : picked?.label}</span>
        </button>
      </div>}

      {/* The model in use leads the list, so it is in view however long the catalogue is. */}
      {value && !query && !selectedProvider && !choosing && !makers && !locked && <div title={value} className="mx-2 mt-2 flex items-center gap-2 rounded-lg bg-blurple-50 px-2.5 py-1.5 text-xs font-semibold text-blurple-700 dark:bg-blurple-950/40 dark:text-blurple-300">
        <span className="min-w-0 flex-1 truncate">{modelName}</span>
        <span className="shrink-0 text-[10px] font-medium opacity-70">{providerLabel(provider)}</span>
        <CheckIcon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
      </div>}

      {!choosing && loading && !sections.length && <p role="status" className={cn('px-3 py-2 text-xs', muted)}>Loading models…</p>}
      {!choosing && failure && <RequestError message={failure} onRetry={onOpen} />}
      {selectedProvider && providerErrors[selectedProvider] && (
        <RequestError message={providerErrors[selectedProvider]} onRetry={onOpen} />
      )}

      <AiModelSelectorList className={cn('min-h-0 p-1', choosing ? 'max-h-[440px]' : 'max-h-[280px]')}>
        {!choosing && !loading && !failure && !(selectedProvider && providerErrors[selectedProvider]) && (
          <AiModelSelectorEmpty className={cn('py-4 text-center text-xs', muted)}>
            {query ? 'No models match.' : 'No model provider is configured.'}
          </AiModelSelectorEmpty>
        )}
        {choosing && choices ? (
          <AiModelSelectorGroup heading={choices.heading}>
            {choices.items.map((item) => <AiModelSelectorItem key={item.id} value={item.label}
              onSelect={() => { choices.onPick(item.id); setChoosing(false); setSearch('') }}
              className={cn('flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium',
                item.id === choices.value && 'bg-blurple-50/70 font-semibold text-blurple-700 dark:bg-blurple-950/30 dark:text-blurple-300')}>
              <item.icon aria-hidden className="h-4 w-4 shrink-0" />
              <AiModelSelectorName>{item.label}</AiModelSelectorName>
              {item.id === choices.value && value && <span className={cn('truncate text-[10px] font-normal', muted)}>{modelName}</span>}
              <ChevronRightIcon aria-hidden="true" className="h-3.5 w-3.5 shrink-0 opacity-60" />
            </AiModelSelectorItem>)}
          </AiModelSelectorGroup>
        ) : !showModels ? (
          <AiModelSelectorGroup heading="Providers">
            {sections.map((section) => {
              const isCurrentProvider = section.id === provider
              return (
                <AiModelSelectorItem
                  key={section.id}
                  value={`${section.id} ${section.label}`}
                  onSelect={() => { setSelectedProvider(section.id); setSearch('') }}
                  className={cn('flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium',
                    isCurrentProvider && 'bg-blurple-50/70 font-semibold text-blurple-700 dark:bg-blurple-950/30 dark:text-blurple-300')}
                >
                  <AiModelSelectorName>{section.label}</AiModelSelectorName>
                  <span className={cn('shrink-0 text-[10px] font-normal', muted)}>
                    {section.error && !section.models.length ? 'Error' : section.models.length}
                  </span>
                  <ChevronRightIcon aria-hidden="true" className="h-3.5 w-3.5 shrink-0 opacity-60" />
                </AiModelSelectorItem>
              )
            })}
          </AiModelSelectorGroup>
        ) : visibleSections.filter((section) => section.models.length > 0 || makers).map((section, idx) => (
          <div key={section.id}>
            {idx > 0 && <AiModelSelectorSeparator />}
            <AiModelSelectorGroup heading={section.label}>
              {makers && section.error && <RequestError message={section.error} onRetry={onOpen} />}
              {section.models.map((model) => {
                const current = model.id === value && model.provider === provider
                return (
                  <AiModelSelectorItem
                    key={modelOptionValue(model)}
                    value={`${model.id} ${nameOf(model)} ${section.label}`}
                    title={model.id}
                    onSelect={() => { if (!current) onChange(model.id, section.id, ''); if (makers) setOpen(false) }}
                    className={cn('flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs',
                      current && 'bg-blurple-50 font-semibold text-blurple-700 dark:bg-blurple-950/40 dark:text-blurple-300')}
                  >
                    <AiModelSelectorName>{nameOf(model)}</AiModelSelectorName>
                    {current && <CheckIcon aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />}
                  </AiModelSelectorItem>
                )
              })}
            </AiModelSelectorGroup>
          </div>
        ))}
      </AiModelSelectorList>

      {capabilities.error && <RequestError message={`Reasoning levels unavailable. ${capabilities.error}`} onRetry={capabilities.refresh} />}
      {capabilities.efforts.length > 0 && <div role="radiogroup" aria-label={`Reasoning for ${modelName}`}
        className="flex shrink-0 flex-wrap items-center gap-1 border-t border-surface-200 px-2 py-2 dark:border-surface-700">
        <span className={cn('mr-auto px-1.5 text-[10px] font-semibold uppercase tracking-wider', muted)}>Reasoning</span>
        {['', ...capabilities.efforts].map((option) => <button type="button" key={option} role="radio" aria-checked={level === option}
          onClick={() => { onChange(value, provider, option); setOpen(false) }}
          className={cn('rounded-md px-2 py-1 text-[11px] font-medium transition-colors hover:bg-surface-100 dark:hover:bg-surface-800', focus,
            level === option && 'bg-blurple-600 dark:bg-blurple-400 text-white dark:text-ink hover:bg-blurple-600 dark:hover:bg-blurple-400')}>
          {option ? capitalize(option) : 'Auto'}
        </button>)}
      </div>}
      {footer}
    </PickerContent>
  </Picker>
}

function PickerContent({ menu, title, children }: { menu: boolean; title: string; children: ReactNode }) {
  const className = 'z-[100] w-[340px] max-w-[calc(100vw-24px)] overflow-hidden rounded-xl bg-white text-ink shadow-xl dark:bg-surface-900 dark:text-ink-inverse'
  return menu ? <PopoverContent side="top" align="start" sideOffset={8} aria-label={title}
    className={cn(className, 'flex max-h-[var(--radix-popover-content-available-height)] flex-col border-surface-200 p-0 dark:border-surface-700')}>
    <Command tabIndex={0} className="min-h-0 bg-transparent text-inherit outline-none">{children}</Command>
  </PopoverContent> : <AiModelSelectorContent title={title} showCloseButton={false} className={className}>{children}</AiModelSelectorContent>
}

function RequestError({ message, onRetry }: { message: string; onRetry?: (() => void) | undefined }) {
  return <div className="m-1 rounded-lg bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
    <p role="alert" className="break-words">{message}</p>
    {onRetry && <button type="button" onClick={onRetry} className={cn('mt-1 rounded font-semibold underline underline-offset-2', focus)}>Retry</button>}
  </div>
}
