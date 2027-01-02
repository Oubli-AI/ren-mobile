import { useEffect, useMemo, useState, type ReactNode, type Ref } from 'react'
import { CheckIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline'
import type { LucideIcon } from 'lucide-react'
import {
  ModelSelectorEmpty as AiModelSelectorEmpty,
  ModelSelectorGroup as AiModelSelectorGroup,
  ModelSelectorInput as AiModelSelectorInput,
  ModelSelectorItem as AiModelSelectorItem,
  ModelSelectorList as AiModelSelectorList,
  ModelSelectorLogo,
  ModelSelectorName as AiModelSelectorName,
  ModelSelectorSeparator as AiModelSelectorSeparator,
} from '@/components/ai-elements/model-selector'
import { Command } from '@/components/ui/command'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/utils/cn'
import { ELEVENLABS_PROVIDER, modelInUse } from '@/lib/elevenlabs-agents'
import { levelName, makerOf, readableModelName } from '@/lib/model-names'
import { useAuthStore } from '@/stores/authStore'
import { useElevenLabsStore } from '@/stores/elevenLabsStore'
import { ModelPicker } from './ModelPicker'
import { modelOptionValue, nameOf, providerLabel, useModelEfforts, type AgentModelOption } from './useAgentModels'

export * from './useAgentModels'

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
  /** Each provider's own default model, and the default in use until something is picked. */
  defaults?: Record<string, string> | undefined
  defaultModel?: string | undefined
  defaultProvider?: string | undefined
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
  /** Under the model in use: Squad's research depth, and only Squad's. */
  footer?: ReactNode
  /** What is being made, picked before the model (Vibe). */
  choices?: ModelChoices | undefined
  /** Models that make something rather than reason: every one under its provider's heading, and a pick closes the picker. */
  makers?: boolean | undefined
  triggerRef?: Ref<HTMLButtonElement> | undefined
}

const TRIGGER = cn('inline-flex h-9 min-w-0 items-center gap-1.5 rounded-xl border border-surface-200/80 bg-white/70 px-2.5 text-xs font-semibold text-ink shadow-sm transition-colors hover:border-blurple-600 dark:hover:border-blurple-400 dark:border-surface-700 dark:bg-surface-850/80 dark:text-ink-inverse disabled:cursor-not-allowed disabled:opacity-60', focus)

/** The button in a prompt box that names the model in use and opens its picker: Oubli's (`ModelPicker`), or Vibe's menu. */
export function ModelSelector(props: ModelSelectorProps) {
  return props.choices || props.makers ? <MakingMenu {...props} /> : <ChatModel {...props} />
}

function ChatModel({ value, provider = '', effort = '', models, providers, defaults, defaultModel = '', defaultProvider = '', providersLoading = false,
  providersError = '', modelsLoading = false, modelsError = '', providerErrors, disabled = false, className, onChange, onOpen, footer, triggerRef }: ModelSelectorProps) {
  const [open, setOpen] = useState(false)
  useEffect(() => { if (disabled) setOpen(false) }, [disabled])
  const id = value || defaultModel
  const home = value ? provider : defaultProvider
  const eleven = home === ELEVENLABS_PROVIDER
  const userId = useAuthStore((state) => state.user?.id || 'default')
  // The model the ElevenLabs text agent answers this person with. Both agents' picks may have been changed on the phone.
  const mine = useElevenLabsStore((state) => eleven && state.userId === userId ? state.agents.text?.mine : undefined)
  const { load } = useElevenLabsStore.getState()
  useEffect(() => { if (eleven) { void load('text', userId); void load('voice', userId) } }, [eleven, load, userId])
  const option = models.find((model) => model.id === id && model.provider === home)
  const name = mine ? readableModelName(modelInUse(mine)) : id ? nameOf(option ?? { id }) : 'Default model'
  const level = mine ? mine.reasoning_effort : effort
  const summary = [name, level && levelName(level)].filter(Boolean).join(' · ')
  return <ModelPicker open={open && !disabled} onOpenChange={(next) => { if (next) onOpen?.(); setOpen(next) }} value={value} provider={provider} effort={effort}
    models={models} providers={providers} defaults={defaults} defaultModel={defaultModel} defaultProvider={defaultProvider} loading={providersLoading || modelsLoading}
    error={providersError || modelsError} providerErrors={providerErrors} onChange={onChange} onRetry={onOpen} footer={footer}>
    <button ref={triggerRef} type="button" disabled={disabled} className={cn(TRIGGER, className)}
      title={`${providerLabel(home)}${id ? ` · ${mine ? modelInUse(mine) : id}` : ''}${disabled ? '\nLocked for this conversation' : ''}`}
      aria-label={`Model: ${summary}${disabled ? '. Locked for this conversation' : ''}`}>
      {id && <ModelSelectorLogo aria-hidden provider={(eleven ? makerOf(ELEVENLABS_PROVIDER) : makerOf(id, option?.owned_by || home)).id} className="size-3.5 shrink-0 overflow-hidden text-[0px]" />}
      <span className="min-w-0 flex-1 truncate text-left">{summary}</span>
      <ChevronDownIcon aria-hidden="true" className="h-3.5 w-3.5 shrink-0 opacity-60" />
    </button>
  </ModelPicker>
}

/**
 * Vibe's menu on the prompt box, as the composer's context menu is. It opens on what to make (`choices`), then drills
 * into that choice's models, by provider or, for models that make it themselves (`makers`), all at once; the chosen
 * model's reasoning levels (`GET /models/{id}/efforts`) stand along the bottom. Picking a model applies it at once with
 * the provider's default reasoning ("Auto"); picking a level applies it and closes. A locked conversation lists only its
 * own model, since what to make can still change.
 */
function MakingMenu({ value, provider = '', effort = '', models, providers = {}, providersLoading = false,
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
  const named = value ? nameOf(current ?? { id: value }) : 'Default model'
  const level = effort && (!capabilities.ready || capabilities.efforts.includes(effort)) ? effort : ''
  const summary = choices && !picked ? choices.heading
    : [picked?.label, (value || !makers) && named, level && capitalize(level)].filter(Boolean).join(' · ')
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

  return <Popover open={open && !disabled} onOpenChange={(next) => {
    if (next && disabled) return
    if (next) { setSearch(''); setSelectedProvider(null); setChoosing(Boolean(choices)); onOpen?.() }
    setOpen(next)
  }}>
    <PopoverTrigger asChild>
      <button ref={triggerRef} type="button" disabled={disabled}
        title={choices && !picked ? choices.heading : `${providerLabel(provider)}${value ? ` · ${value}` : ''}${locked ? '\nLocked for this conversation' : ''}`}
        aria-label={choices && !picked ? choices.heading : `Model: ${summary}${locked ? '. Locked for this conversation' : ''}`}
        className={cn(TRIGGER, className,
          choices && !picked && 'border-ink bg-ink text-surface-0 transition-opacity hover:opacity-85 dark:border-ink-inverse dark:bg-ink-inverse dark:text-ink')}>
        {picked && <picked.icon aria-hidden className="h-3.5 w-3.5 shrink-0" />}
        <span className="min-w-0 flex-1 truncate text-left">{summary}</span>
        <ChevronDownIcon aria-hidden="true" className="h-3.5 w-3.5 shrink-0 opacity-60" />
      </button>
    </PopoverTrigger>
    <PopoverContent side="top" align="start" sideOffset={8} aria-label={choosing && choices ? choices.heading : 'Choose a model'}
      className="z-[100] flex max-h-[var(--radix-popover-content-available-height)] w-[340px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-xl border-surface-200 bg-white p-0 text-ink shadow-xl dark:border-surface-700 dark:bg-surface-900 dark:text-ink-inverse">
      <Command tabIndex={0} className="min-h-0 bg-transparent text-inherit outline-none">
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
        <span className="min-w-0 flex-1 truncate">{named}</span>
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
              {item.id === choices.value && value && <span className={cn('truncate text-[10px] font-normal', muted)}>{named}</span>}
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
      {capabilities.efforts.length > 0 && <div role="radiogroup" aria-label={`Reasoning for ${named}`}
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
      </Command>
    </PopoverContent>
  </Popover>
}

function RequestError({ message, onRetry }: { message: string; onRetry?: (() => void) | undefined }) {
  return <div className="m-1 rounded-lg bg-amber-50 px-2.5 py-2 text-[11px] text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
    <p role="alert" className="break-words">{message}</p>
    {onRetry && <button type="button" onClick={onRetry} className={cn('mt-1 rounded font-semibold underline underline-offset-2', focus)}>Retry</button>}
  </div>
}
