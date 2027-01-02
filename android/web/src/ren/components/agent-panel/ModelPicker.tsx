/**
 * The model picker's screen: the providers along the top, a provider's models under whoever makes them, and beside them
 * the model in use with its reasoning, its speed and its backups. Everything counts as it is picked.
 *
 * ElevenLabs' models are the ones its own list names for the owner's two agents, for typing (Chat) and for talking
 * (Voice, with its realtime models first); their picks live in `elevenLabsStore`. Every other provider's come from the
 * host's catalogue (`useAgentModels`).
 */
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { ModelSelectorLogo } from '@/components/ai-elements/model-selector'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  BACKUP_WAIT, backupsFor, backupsOf, ELEVENLABS_MODEL, ELEVENLABS_PROVIDER, levelsOf, modelInUse, REALTIME_MODELS, sameSettings, withBackup, withModel,
  type ElevenLabsAgent, type ElevenLabsKind, type ElevenLabsSettings,
} from '@/lib/elevenlabs-agents'
import { byMaker, contextSize, levelName, makerOf, readableModelName, type ModelMaker } from '@/lib/model-names'
import { useAuthStore } from '@/stores/authStore'
import { useElevenLabsStore } from '@/stores/elevenLabsStore'
import { cn } from '@/utils/cn'
import { Dial } from './Dial'
import { modelOptionValue, nameOf, providerLabel, useModelEfforts, type AgentModelOption, type AgentModelSelection } from './useAgentModels'

const MUTED = 'text-ink-muted dark:text-ink-inverse-muted'
const SOFT = 'text-ink-secondary dark:text-ink-inverse-secondary'
const RULE = 'border-surface-200 dark:border-surface-800'
/** The main mark of the view: flat ink on paper, bone on obsidian. */
const INK = 'bg-ink text-surface-0 dark:bg-ink-inverse dark:text-ink'
const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blurple-600 dark:focus-visible:ring-blurple-400'
const QUIET = cn('rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors duration-150', FOCUS)

export interface ModelPickerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  value: string
  provider: string
  effort?: string | undefined
  models?: readonly AgentModelOption[] | undefined
  providers?: Record<string, boolean> | undefined
  /** Each provider's own default model, and the default of them all, in use until something is picked. */
  defaults?: Record<string, string> | undefined
  defaultModel?: string | undefined
  defaultProvider?: string | undefined
  loading?: boolean | undefined
  error?: string | undefined
  providerErrors?: Record<string, string> | undefined
  onChange: (modelId: string, provider: string, effort: string) => void
  onRetry?: (() => void) | undefined
  /** Under the model in use: Squad's research depth, and only Squad's. */
  footer?: ReactNode
  /** Opens on what the ElevenLabs agents talk with. */
  voice?: boolean | undefined
  /** What opens it. */
  children?: ReactNode
}

export function ModelPicker({ open, onOpenChange, children, ...screen }: ModelPickerProps) {
  // What each provider was left on, so going back to one brings it back.
  const left = useRef<Partial<Record<string, AgentModelSelection>>>({})
  return <Dialog open={open} onOpenChange={onOpenChange}>
    {children && <DialogTrigger asChild>{children}</DialogTrigger>}
    <DialogContent aria-describedby={undefined} showCloseButton={false} overlayClassName="z-[220] bg-surface-900/50 backdrop-blur-sm"
      onOpenAutoFocus={(event) => {
        // Straight into the search, where it is in view.
        const search = event.target instanceof HTMLElement ? event.target.querySelector<HTMLInputElement>('[cmdk-input]') : null
        if (search?.offsetParent) { event.preventDefault(); search.focus() }
      }}
      className={cn('z-[230] flex h-[min(728px,calc(100%-24px))] max-h-[calc(100%-24px)] w-[calc(100%-24px)] max-w-[960px] flex-col gap-0 overflow-hidden rounded-[20px] bg-surface-0 p-0 text-ink shadow-float [container-type:inline-size] max-sm:has-[[data-side=card]]:h-auto sm:rounded-[20px] dark:bg-surface-900 dark:text-ink-inverse', RULE)}>
      <DialogTitle className="sr-only">Choose a model</DialogTitle>
      <Screen {...screen} left={left} onDone={() => onOpenChange(false)} />
    </DialogContent>
  </Dialog>
}

/** A model to pick, whoever lists it. */
interface Choice { provider: string; id: string; name: string; maker: ModelMaker; /** What sets it apart, in a few words. */ about: string }
interface Group { id: string; name: string; maker: ModelMaker | null; choices: Choice[] }

/**
 * ElevenLabs' models for an agent, newest version first and fixed releases last; a voice's realtime models lead them. Only
 * a model it runs itself can be a backup (elevenlabs.io/docs/eleven-agents/customization/llm/llm-cascading#custom-llms).
 */
function elevenLabsGroups({ models, realtime }: ElevenLabsAgent, kind: ElevenLabsKind | 'backup'): Group[] {
  const version = (name: string) => Number(/\d+(\.\d+)?/.exec(name)?.[0] ?? Infinity)
  const llms = models.filter((model) => kind !== 'backup' || !model.billed_by).map((model) => ({
    provider: ELEVENLABS_PROVIDER, id: model.llm, name: readableModelName(model.llm), maker: makerOf(model.llm), about: contextSize(model.max_context_limit), fixed: model.is_checkpoint,
  })).sort((a, b) => Number(a.fixed) - Number(b.fixed) || Math.sign(version(b.name) - version(a.name) || 0))
  const live = realtime.map((id) => ({
    provider: ELEVENLABS_PROVIDER, id, name: REALTIME_MODELS[id]?.name ?? readableModelName(id), maker: makerOf(id), about: REALTIME_MODELS[id]?.about ?? '',
  }))
  return [...kind === 'voice' && live.length ? [{ id: 'realtime', name: 'Realtime', maker: makerOf('elevenlabs'), choices: live }] : [], ...makerGroups(llms)]
}

/** Under their makers, where at least two have several. */
function makerGroups(choices: Choice[]): Group[] {
  const groups = byMaker(choices)
  return groups.filter(({ maker }) => maker).length < 2 ? [{ id: 'all', name: '', maker: null, choices }]
    : groups.map(({ maker, models }) => ({ id: maker?.id ?? 'more', name: maker?.name ?? 'More', maker, choices: models }))
}

/** Every word of a search somewhere in a model's name, id, maker or provider. */
const found = (words: readonly string[]) => ({ id, name, maker, provider }: Choice) => {
  const text = `${id} ${name} ${maker.name} ${providerLabel(provider)}`.toLowerCase()
  return words.every((word) => text.includes(word))
}

function Screen({ value, provider, effort = '', models = [], providers = {}, defaults = {}, defaultModel = '', defaultProvider = '', loading = false,
  error = '', providerErrors = {}, onChange, onRetry, footer, voice = false, left, onDone,
}: Omit<ModelPickerProps, 'open' | 'onOpenChange' | 'children'> & { left: RefObject<Partial<Record<string, AgentModelSelection>>>; onDone: () => void }) {
  const inUse: AgentModelSelection = value ? { model: value, provider, effort } : { model: defaultModel, provider: defaultProvider, effort }
  const userId = useAuthStore((state) => state.user?.id || 'default')
  const [kind, setKind] = useState<ElevenLabsKind>(voice ? 'voice' : 'text')
  const agent = useElevenLabsStore((state) => state.userId === userId ? state.agents[kind] : undefined)
  const agentError = useElevenLabsStore((state) => state.errors[kind]) ?? ''
  const { load, save } = useElevenLabsStore.getState()
  const offered = providers[ELEVENLABS_PROVIDER] === true
  useEffect(() => { if (offered) void load(kind, userId) }, [offered, load, kind, userId])

  const [tab, setTab] = useState(inUse.provider)
  // Beside the model in use: the models, or those that step in for it. A narrow screen shows one at a time.
  const [side, setSide] = useState<'card' | 'models' | 'backups'>('card')
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('')
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => { if (query || group) list.current?.scrollTo({ top: 0 }) }, [query, group])

  const eleven = inUse.provider === ELEVENLABS_PROVIDER
  const used = eleven ? agent ? modelInUse(agent.mine) : '' : inUse.model
  const backing = side === 'backups' && agent
  const groupsOf = (id: string): Group[] => id === ELEVENLABS_PROVIDER ? !agent ? [] : elevenLabsGroups(agent, backing ? 'backup' : kind)
    : makerGroups(models.filter((model) => model.provider === id)
      .map((model) => ({ provider: id, id: model.id, name: nameOf(model), maker: makerOf(model.id, model.owned_by || id), about: '' })))
  const listed = Object.keys(providers).filter((id) => providers[id] === true)
  const tabs = listed.includes(tab) || !tab ? listed : [tab, ...listed]
  const size = (groups: readonly Group[]) => groups.reduce((count, { choices }) => count + choices.length, 0)
  const own = groupsOf(tab)
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const shown: Group[] = words.length
    // A search goes through every provider, the one in view first.
    ? (backing ? [tab] : [tab, ...listed.filter((id) => id !== tab)]).map((id) => ({
        id: `provider:${id}`, name: providerLabel(id), maker: makerOf(providerLabel(id)), choices: groupsOf(id).flatMap(({ choices }) => choices).filter(found(words)),
      })).filter(({ choices }) => choices.length)
    : own.filter(({ id }) => !group || id === group)

  const usual = (choice: Choice) => choice.id === (choice.provider === ELEVENLABS_PROVIDER ? agent && modelInUse(agent.default) : defaults[choice.provider])
  const set = (settings: ElevenLabsSettings) => { void save(kind, userId, settings) }

  // Each side starts on its whole list, at what is picked there.
  const turn = (next: typeof side) => { setSide(next); setGroup(''); setQuery('') }
  const pickProvider = (id: string) => {
    left.current[inUse.provider] = inUse
    setTab(id)
    turn('card')
    const back = left.current[id]
    const first = back?.model || (id === ELEVENLABS_PROVIDER ? ELEVENLABS_MODEL : defaults[id] || models.find((model) => model.provider === id)?.id)
    if (first && id !== inUse.provider) onChange(first, id, back?.effort ?? '')
  }
  const pick = (choice: Choice) => {
    if (backing) { set(withBackup(agent.mine, choice.id)); return }
    // The model already in use: nothing left to pick.
    if (choice.provider === inUse.provider && choice.id === used) { onDone(); return }
    if (choice.provider !== ELEVENLABS_PROVIDER) onChange(choice.id, choice.provider, '')
    else if (agent) {
      set(withModel(agent, kind, choice.id))
      if (!eleven) onChange(ELEVENLABS_MODEL, ELEVENLABS_PROVIDER, '')
    }
    if (choice.provider !== tab) { setTab(choice.provider); turn('card') } else setSide('card')
  }
  const trouble = tab === ELEVENLABS_PROVIDER ? agentError : providerErrors[tab] || error
  const retry = tab === ELEVENLABS_PROVIDER ? () => void load(kind, userId) : onRetry
  const waiting = tab === ELEVENLABS_PROVIDER ? !agent && !agentError : loading && !own.length

  return <Tabs value={tab} onValueChange={pickProvider} activationMode="manual" data-side={side} className="flex min-h-0 flex-1 flex-col">
    <ProviderTabs tabs={tabs.map((id) => ({ id, count: size(groupsOf(id)), failed: Boolean(id === ELEVENLABS_PROVIDER ? agentError : providerErrors[id]) }))} active={tab} />
    <TabsContent value={tab} className="mt-0 flex min-h-0 flex-1 focus-visible:ring-0 focus-visible:ring-offset-0">
      <Command key={[tab, kind, side, waiting].join()} shouldFilter={false} loop label={backing ? 'Search backups' : 'Search models'}
        defaultValue={modelOptionValue({ id: backing ? backupsOf(agent.mine)[0] ?? '' : used, provider: inUse.provider })}
        className={cn('w-auto min-w-0 flex-1 rounded-none bg-transparent text-inherit [&_[cmdk-input-wrapper]]:h-[52px] [&_[cmdk-input-wrapper]]:shrink-0 [&_[cmdk-input-wrapper]]:px-5 [@container_(min-width:640px)]:flex',
          '[&_[cmdk-input-wrapper]]:border-surface-200 dark:[&_[cmdk-input-wrapper]]:border-surface-800', side === 'card' ? 'hidden' : 'flex')}>
        {backing ? <BackupRules agent={agent} kind={kind} onChange={set} onDone={() => turn('card')} />
          : <button type="button" onClick={() => turn('card')} className={cn('flex h-11 shrink-0 items-center gap-1 border-b px-4 text-[13px] font-medium [@container_(min-width:640px)]:hidden', RULE, FOCUS)}>
            <ChevronLeft aria-hidden className="size-4" />{used ? nameOfChoice(used) : 'Back'}
          </button>}
        <CommandInput value={query} onValueChange={setQuery} placeholder={backing ? 'Search backups' : 'Search every model'} className="h-full rounded-none py-0 text-[14px] focus-visible:ring-0 focus-visible:ring-offset-0" />
        {!words.length && own.length > 1 && <MakerPills groups={own} value={group} onChange={setGroup} />}
        <CommandList ref={list} className="max-h-none min-h-0 flex-1 px-3 pb-4 scrollbar-thin [&_[cmdk-group-items]]:grid [&_[cmdk-group-items]]:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] [&_[cmdk-group-items]]:gap-x-1 [&_[cmdk-group-items]]:gap-y-0.5">
          {trouble && !own.length && <Trouble message={trouble} onRetry={retry} />}
          {waiting && <p role="status" className={cn('px-2 py-6 text-[13px]', MUTED)}>Loading models…</p>}
          {!waiting && !trouble && <CommandEmpty className={cn('px-2 py-6 text-[13px]', MUTED)}>{words.length ? 'No models match.' : 'No models here.'}</CommandEmpty>}
          {shown.map((item) => <CommandGroup key={item.id} className={cn('overflow-visible p-0 text-inherit [&_[cmdk-group-heading]]:p-0 [&_[cmdk-group-heading]]:text-inherit', !item.name && 'pt-3')}
            heading={item.name ? <GroupHeading group={item} /> : undefined}>
            {item.choices.map((choice, _, [first]) => {
              const key = modelOptionValue(choice)
              const order = backing ? backupsOf(agent.mine).indexOf(choice.id) + 1 : 0
              const current = choice.provider === inUse.provider && choice.id === used
              return <ModelRow key={key} value={key} choice={choice} on={backing ? order > 0 : current} order={order} disabled={Boolean(backing) && current}
                note={backing ? current ? 'In use' : '' : usual(choice) ? 'Default' : ''} logo={item.choices.some(({ maker }) => maker.id !== (item.maker ?? first?.maker)?.id)} onSelect={() => pick(choice)} />
            })}
          </CommandGroup>)}
        </CommandList>
      </Command>
      <div className={cn('min-h-0 w-full flex-col gap-5 overflow-y-auto p-4 scrollbar-thin [@container_(min-width:640px)]:flex [@container_(min-width:640px)]:w-[clamp(320px,39%,372px)] [@container_(min-width:640px)]:shrink-0 [@container_(min-width:640px)]:border-l', RULE,
        side === 'card' ? 'flex' : 'hidden')}>
        {eleven && <Segments label="What the model is for" options={[['text', 'Chat'], ['voice', 'Voice']] as const} value={kind} onChange={(next) => { setKind(next); turn('card') }} />}
        {eleven ? <ElevenLabsCard agent={agent} kind={kind} onChange={set} more={<MoreModels count={size(own)} onClick={() => turn('models')} />} />
          : <ProviderCard inUse={inUse} usual={defaults[inUse.provider] ?? ''} option={models.find((model) => model.id === inUse.model && model.provider === inUse.provider)} onChange={onChange}
            more={<MoreModels count={size(own)} onClick={() => turn('models')} />} />}
        {footer}
        {/* A pick that was refused; a list that didn't come is told in its place, where that is in view. */}
        {trouble && <div className={own.length ? '' : '[@container_(min-width:640px)]:hidden'}><Trouble message={trouble} onRetry={retry} /></div>}
        {eleven && agent && <Backups settings={agent.mine} editing={Boolean(backing)} onEdit={() => turn('backups')} onChange={set} />}
      </div>
    </TabsContent>
  </Tabs>
}

const nameOfChoice = (id: string) => REALTIME_MODELS[id]?.name ?? readableModelName(id)

/** A maker's mark. `on` is for the mark on an ink ground. */
function Logo({ maker, on = false, className }: { maker: ModelMaker; on?: boolean; className?: string }) {
  return <ModelSelectorLogo aria-hidden provider={maker.id} className={cn('size-4 shrink-0 overflow-hidden text-[0px]', on && 'invert dark:invert-0', className)} />
}

function ProviderTabs({ tabs, active }: { tabs: { id: string; count: number; failed: boolean }[]; active: string }) {
  const reduced = useReducedMotion()
  const current = useRef<HTMLButtonElement>(null)
  useEffect(() => { current.current?.scrollIntoView({ block: 'nearest', inline: 'center' }) }, [active])
  return <div className={cn('flex shrink-0 items-stretch border-b', RULE)}>
    <TabsList aria-label="Model provider" className="h-auto min-w-0 flex-1 items-stretch justify-start gap-1 overflow-x-auto overflow-y-hidden rounded-none bg-transparent p-0 px-3 text-inherit scrollbar-none [mask-image:linear-gradient(to_right,transparent,black_20px,black_calc(100%-20px),transparent)]">
      {tabs.map(({ id, count, failed }) => <TabsTrigger key={id} ref={id === active ? current : undefined} value={id}
        className={cn('relative h-[52px] shrink-0 gap-2 rounded-none bg-transparent px-2 py-0 text-[14px] shadow-none transition-colors duration-150 data-[state=active]:bg-transparent data-[state=active]:text-inherit data-[state=active]:shadow-none',
          id === active ? '' : cn(MUTED, 'hover:text-ink dark:hover:text-ink-inverse'), FOCUS)}>
        {providerLabel(id)}
        {failed ? <span className="size-1.5 rounded-full bg-danger"><span className="sr-only">, failed</span></span>
          : count > 0 && <span className="font-mono text-[11px] tabular-nums opacity-60">{count}</span>}
        {id === active && <motion.span layoutId="model-provider" transition={reduced ? { duration: 0 } : { duration: 0.22, ease: [0.19, 1, 0.22, 1] }}
          className="absolute inset-x-2 bottom-0 h-[2px] bg-ink dark:bg-ink-inverse" />}
      </TabsTrigger>)}
    </TabsList>
    <DialogClose aria-label="Close" className={cn('mx-3 my-auto flex size-8 shrink-0 items-center justify-center rounded-full transition-colors duration-150 hover:bg-surface-100 dark:hover:bg-surface-800', SOFT, FOCUS)}>
      <X aria-hidden className="size-4" />
    </DialogClose>
  </div>
}

function MakerPills({ groups, value, onChange }: { groups: readonly Group[]; value: string; onChange: (id: string) => void }) {
  return <div className={cn('shrink-0 border-b', RULE)}>
    <div role="radiogroup" aria-label="Who makes it" className="flex gap-1.5 overflow-x-auto py-3 pl-5 pr-8 scrollbar-none [mask-image:linear-gradient(to_right,black_calc(100%-32px),transparent)]">
      {[{ id: '', name: 'All', maker: null }, ...groups].map(({ id, name, maker }) => {
        const on = id === value
        return <button key={id} type="button" role="radio" aria-checked={on} onClick={() => onChange(id)}
          className={cn('inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-medium transition-colors duration-150', FOCUS,
            on ? cn(INK, 'border-transparent') : cn('border-surface-200 hover:bg-surface-100 dark:border-surface-700 dark:hover:bg-surface-800', SOFT))}>
          {maker && <Logo maker={maker} on={on} className="size-3" />}{name}
        </button>
      })}
    </div>
  </div>
}

function GroupHeading({ group: { name, maker, choices } }: { group: Group }) {
  return <span className="flex items-center gap-2 px-2.5 pb-1.5 pt-[18px]">
    {maker && <Logo maker={maker} className="size-3.5" />}
    <span className="font-display text-[16px] font-medium tracking-[-0.015em]">{name}</span>
    <span aria-hidden className="h-px flex-1 bg-surface-200 dark:bg-surface-800" />
    <span className={cn('font-mono text-[11px] tabular-nums', MUTED)}>{choices.length}</span>
  </span>
}

function ModelRow({ value, choice: { id, name, maker, about }, on, order, disabled, note, logo, onSelect }: {
  value: string; choice: Choice; on: boolean; /** Its place among the backups. */ order: number; disabled: boolean; note: string; logo: boolean; onSelect: () => void
}) {
  // A sentence needs a line of its own; a size stands at the end of the name's.
  const sentence = about.includes(' ')
  return <CommandItem value={value} title={id} aria-checked={on} disabled={disabled} onSelect={onSelect}
    className={cn('min-h-10 rounded-[10px] px-2.5 py-2 text-[13.5px] transition-colors duration-150 data-[selected=true]:bg-surface-100 data-[selected=true]:text-inherit dark:data-[selected=true]:bg-surface-800',
      on && cn(INK, 'data-[selected=true]:bg-ink data-[selected=true]:text-surface-0 dark:data-[selected=true]:bg-ink-inverse dark:data-[selected=true]:text-ink'), sentence && 'items-start')}>
    {logo && <Logo maker={maker} on={on} className="size-3.5" />}
    <span className="min-w-0 flex-1">
      <span className="block truncate font-medium">{name}</span>
      {sentence && <span className="mt-0.5 block text-[12px] leading-snug opacity-65">{about}</span>}
    </span>
    {note && <span className="text-[11px] font-medium opacity-65">{note}</span>}
    {order > 0 ? <span className="font-mono text-[12px] tabular-nums">{order}</span>
      : !sentence && about && <span className="font-mono text-[11px] tabular-nums opacity-55">{about}</span>}
  </CommandItem>
}

function Segments<T extends string>({ label, options, value, onChange, onInk = false }: {
  label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (value: T) => void; onInk?: boolean
}) {
  return <div role="radiogroup" aria-label={label} className={cn('flex h-9 shrink-0 gap-0.5 rounded-full p-0.5 text-[13px]', onInk ? 'bg-white/10 dark:bg-ink/10' : 'bg-surface-100 dark:bg-surface-800')}>
    {options.map(([id, name]) => <button key={id} type="button" role="radio" aria-checked={id === value} onClick={() => onChange(id)}
      className={cn('min-w-0 flex-1 truncate rounded-full px-3 font-medium transition-colors duration-150', FOCUS,
        id !== value ? 'opacity-65 hover:opacity-100' : onInk ? 'bg-surface-0 text-ink dark:bg-ink dark:text-surface-0' : 'bg-surface-0 text-ink shadow-subtle dark:bg-surface-700 dark:text-ink-inverse')}>{name}</button>)}
  </div>
}

/** On a narrow screen, the way from the model in use to the others. */
function MoreModels({ count, onClick }: { count: number; onClick: () => void }) {
  return <button type="button" onClick={onClick}
    className={cn('mt-4 flex h-9 w-full items-center justify-between rounded-full bg-white/10 pl-4 pr-3 text-[13px] font-medium dark:bg-ink/10 [@container_(min-width:640px)]:hidden', FOCUS)}>
    {count > 0 ? `All ${count} models` : 'All models'}<ChevronRight aria-hidden className="size-4" />
  </button>
}

/** The model in use, in the view's largest type. */
function Card({ maker, name, facts, picked, onReset, more, children }: {
  maker: ModelMaker; name: string; facts: string; /** Something else than the default; undefined where none is known. */ picked: boolean | undefined; onReset: () => void
  more: ReactNode; children?: ReactNode
}) {
  return <section aria-label="Model in use" className={cn('shrink-0 rounded-[20px] p-5', INK)}>
    <div className="flex items-center gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-[11px] bg-surface-0 dark:bg-white"><Logo maker={maker} className="size-5 dark:invert-0" /></span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-[14px] font-medium">{maker.name}</span>
        {picked !== undefined && <span className="mt-0.5 block text-[12px] opacity-60">{picked ? 'Your pick' : 'Default'}</span>}
      </span>
      {picked && <button type="button" onClick={onReset} className={cn(QUIET, '-mr-1.5 opacity-65 hover:opacity-100')}>Reset</button>}
    </div>
    <h2 className="mt-6 font-display text-[32px] font-medium leading-[1] tracking-[-0.035em]">{name}</h2>
    {facts && <span className="mt-2.5 block text-pretty text-[12.5px] leading-snug opacity-65">{facts}</span>}
    {more}
    {children}
  </section>
}

function ProviderCard({ inUse: { model, provider, effort }, usual, option, onChange, more }: {
  inUse: AgentModelSelection; usual: string; option: AgentModelOption | undefined; onChange: ModelPickerProps['onChange']; more: ReactNode
}) {
  const levels = useModelEfforts(model, provider, Boolean(model && provider))
  const maker = makerOf(model, option?.owned_by || provider)
  const home = makerOf(providerLabel(provider))
  return <>
    <Card maker={maker} name={model ? nameOf(option ?? { id: model }) : 'Default model'} facts={model && home.id !== maker.id ? `On ${providerLabel(provider)}` : ''}
      picked={usual ? model !== usual || Boolean(effort) : undefined} onReset={() => onChange(usual, provider, '')} more={more}>
      <Dial className="mt-7" label="Reasoning" needle="bg-ember-400 dark:bg-ember-600" value={effort} onChange={(level) => onChange(model, provider, level)}
        stops={[{ id: '', label: 'Auto' }, ...levels.efforts.map((level) => ({ id: level, label: levelName(level) }))]} />
    </Card>
    {levels.error && <Trouble message={`Reasoning levels unavailable. ${levels.error}`} onRetry={levels.refresh} />}
  </>
}

function ElevenLabsCard({ agent, kind, onChange, more }: { agent: ElevenLabsAgent | undefined; kind: ElevenLabsKind; onChange: (settings: ElevenLabsSettings) => void; more: ReactNode }) {
  if (!agent) return <Card maker={makerOf('elevenlabs')} name={ELEVENLABS_MODEL} facts="" picked={undefined} onReset={() => {}} more={more} />
  const { mine } = agent
  const id = modelInUse(mine)
  const model = agent.models.find(({ llm }) => llm === id)
  const levels = levelsOf(model)
  const facts = mine.realtime_model ? [REALTIME_MODELS[id]?.about, 'ElevenLabs sets its reasoning and speed.']
    : [model && `${contextSize(model.max_context_limit)} context`, model?.supports_image_input && 'Sees images', model?.billed_by && `Billed by ${model.billed_by}`]
  return <Card maker={makerOf(id)} name={nameOfChoice(id)} facts={facts.filter(Boolean).join(mine.realtime_model ? ' ' : ' · ')} more={more}
    picked={!sameSettings(mine, agent.default)} onReset={() => onChange(agent.default)}>
    {levels.length > 0 && !mine.realtime_model && <Dial className="mt-7" label="Reasoning" needle="bg-ember-400 dark:bg-ember-600" value={mine.reasoning_effort ?? ''}
      stops={levels.map((level) => ({ id: level, label: levelName(level) }))} onChange={(level) => onChange({ ...mine, reasoning_effort: level })} />}
    {model && model.available_service_tiers.length > 1 && !mine.realtime_model && <div className="mt-6 flex items-center justify-between gap-4">
      <span className="text-[13px] font-medium opacity-65">Speed</span>
      <div className="w-[190px]"><Segments onInk label={`Speed for ${kind === 'voice' ? 'voice' : 'chat'}`} value={mine.service_tier} onChange={(tier) => onChange({ ...mine, service_tier: tier })}
        options={model.available_service_tiers.map((tier) => [tier, levelName(tier)] as const)} /></div>
    </div>}
  </Card>
}

/** What steps in when the model in use doesn't answer, and how long it has before they do. */
function Backups({ settings, editing, onEdit, onChange }: { settings: ElevenLabsSettings; editing: boolean; onEdit: () => void; onChange: (settings: ElevenLabsSettings) => void }) {
  const order = backupsOf(settings)
  const { preference } = settings.backup_llm_config
  const seconds = Array.from({ length: BACKUP_WAIT.max - BACKUP_WAIT.min + 1 }, (_, index) => String(BACKUP_WAIT.min + index))
  return <section aria-label="Backups" className="px-1 pb-1">
    <div className="flex items-baseline justify-between gap-3">
      <h3 className="font-display text-[18px] font-medium leading-none tracking-[-0.02em]">Backups</h3>
      {!editing && <button type="button" onClick={onEdit} className={cn(QUIET, '-mr-2.5', SOFT, 'hover:bg-surface-100 hover:text-ink dark:hover:bg-surface-800 dark:hover:text-ink-inverse')}>Edit</button>}
    </div>
    {order.length > 0 ? <ol className="mt-1.5">
      {order.map((id, index) => <li key={id} className={cn('flex h-10 items-center gap-2.5 border-b text-[13.5px] font-medium', RULE)}>
        <span className={cn('w-4 font-mono text-[11px] tabular-nums', MUTED)}>{index + 1}</span>
        <Logo maker={makerOf(id)} className="size-3.5" /><span className="min-w-0 flex-1 truncate">{readableModelName(id)}</span>
      </li>)}
    </ol> : <span className={cn('mt-2.5 block text-pretty text-[12.5px] leading-relaxed', MUTED)}>
      {preference === 'disabled' ? 'Off. If the model fails, the answer stops.' : 'ElevenLabs picks them.'}
    </span>}
    {preference !== 'disabled' && !settings.realtime_model && <Dial ends className="mt-5" label="Step in after" value={String(settings.cascade_timeout_seconds)}
      stops={seconds.map((id) => ({ id, label: `${id} seconds` }))} onChange={(id) => onChange({ ...settings, cascade_timeout_seconds: Number(id) })} />}
  </section>
}

/** Who picks the backups. */
function BackupRules({ agent: { models, default: owners, mine }, kind, onChange, onDone }: { agent: ElevenLabsAgent; kind: ElevenLabsKind; onChange: (settings: ElevenLabsSettings) => void; onDone: () => void }) {
  // The person's own order outlasts a look at the others.
  const order = useRef(backupsOf(mine))
  if (mine.backup_llm_config.preference === 'override') order.current = mine.backup_llm_config.order
  // ElevenLabs picks none for a model it doesn't run itself.
  const automatic = !models.find(({ llm }) => llm === mine.llm)?.billed_by
  return <div className={cn('flex shrink-0 flex-col gap-4 border-b px-5 py-4', RULE)}>
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="font-display text-[22px] font-medium leading-none tracking-[-0.025em]">Backups for {kind === 'voice' ? 'voice' : 'chat'}</h2>
      <button type="button" onClick={onDone} className={cn(QUIET, INK, 'px-3.5')}>Done</button>
    </div>
    <Segments label="Backups" value={mine.backup_llm_config.preference} options={[['override', 'My order'], ...automatic ? [['default', 'Automatic']] as const : [], ['disabled', 'Off']] as const}
      onChange={(next) => onChange({ ...mine, backup_llm_config: next === 'override' ? { preference: next, order: backupsFor(modelInUse(mine), order.current.length ? order.current : backupsOf(owners)) } : { preference: next } })} />
  </div>
}

export function Trouble({ message, onRetry }: { message: string; onRetry?: (() => void) | undefined }) {
  return <div className="m-1 rounded-xl bg-amber-50 px-3 py-2.5 text-[12.5px] leading-snug text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
    <span role="alert" className="block break-words">{message}</span>
    {onRetry && <button type="button" onClick={onRetry} className={cn('mt-1 rounded font-semibold underline underline-offset-2', FOCUS)}>Retry</button>}
  </div>
}
