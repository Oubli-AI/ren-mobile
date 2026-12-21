/**
 * A sheet's columns, slices, color rules, bots and buttons, after AppSheet's (slices: https://support.google.com/appsheet/answer/10106592,
 * format rules: https://support.google.com/appsheet/answer/10106703, bots: https://support.google.com/appsheet/answer/11998993):
 * a slice shows only the rows that pass its tests, in every view; a color rule colors the cells of the rows that pass
 * its tests; a bot hands Oubli rows to work on (`agent/api/core/grid_bots.py`); a button does something with a row at
 * one tap (`GridAction`). A test names a column, a comparison its type allows and a value, which the form takes with the
 * input of the column's type.
 */
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, ListFilter, Pencil, Plus, Trash2, X } from 'lucide-react'
import { projectInputClass } from '@/components/projects/ProjectFieldInput'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { WEEKDAYS, cadenceLabel, defaultCadence, type AgentCadence, type ScheduleEvery } from '@/lib/context-api'
import {
  BOT_EVENTS, COLUMN_TYPES, RULE_COLORS, fold, isChoice, isYesNo, temporalText,
  type BotEvent, type ColumnType, type ConditionOp, type GridAction, type GridBot, type GridColumn, type GridCondition, type GridField, type GridRule,
  type GridSheet, type GridSlice, type RuleColor,
} from '@/lib/grid'
import { cn } from '@/lib/utils'
import { BAR, CARD, Chip, ICON, STEP, TONES } from './GridViews'

/** A column's type, in words. */
const TYPES: Record<ColumnType, string> = {
  text: 'Text', longtext: 'Long text', number: 'Number', price: 'Price', percent: 'Percent', rating: 'Rating', duration: 'Duration', date: 'Date',
  datetime: 'Date and time', time: 'Time', yesno: 'Yes or no', flag: 'Flag', enum: 'Choice', status: 'Status light', tags: 'Tags', color: 'Color',
  email: 'Email', phone: 'Phone', person: 'Person', url: 'Link', image: 'Picture', address: 'Address', latlong: 'Map point', ref: 'Link to',
  parent: 'Parent row', after: 'Starts after',
  autoid: 'ID, numbered for you', created: 'Added on', createdby: 'Added by', changed: 'Changed on', changedby: 'Changed by',
}
const NUMBERS: readonly ColumnType[] = ['number', 'price', 'percent']
const DATES: readonly ColumnType[] = ['date', 'datetime']
/** The comparisons of an order: as numbers read them, and as dates do. */
const ORDER: readonly (readonly [ConditionOp, string, string])[] = [
  ['>', 'is more than', 'is after'], ['>=', 'is at least', 'is on or after'], ['<', 'is less than', 'is before'], ['<=', 'is at most', 'is on or before'],
]
const TAKES_NO_VALUE: readonly ConditionOp[] = ['empty', 'filled']
/** The days a test counts from today, as `compare` reads them. */
const COUNTED: readonly (readonly [string, string])[] = [
  ['today', 'Today'], ['today+1', 'Tomorrow'], ['today+7', 'In 7 days'], ['today+30', 'In 30 days'], ['today-1', 'Yesterday'], ['today-7', '7 days ago'], ['today-30', '30 days ago'],
]

/** The comparisons a column's type allows, in words. */
function comparisons(type: ColumnType | undefined): [ConditionOp, string][] {
  const date = type !== undefined && DATES.includes(type)
  const kept: [ConditionOp, string][] = [['=', 'is'], ['!=', 'is not']]
  if (date || (type !== undefined && NUMBERS.includes(type))) kept.push(...ORDER.map(([op, number, day]): [ConditionOp, string] => [op, date ? day : number]))
  else kept.push(['contains', 'contains'])
  kept.push(['empty', 'is empty'], ['filled', 'is not empty'])
  return kept
}

const columnOf = (columns: readonly GridColumn[], name: string) => columns.find((column) => fold(column.name) === fold(name))

/** A test's value as its column shows it: a date as its day, a share as a percentage, yes or no. */
function shownValue(type: ColumnType | undefined, value: GridCondition['value']): string {
  if (value === undefined) return ''
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (typeof value !== 'number') return COUNTED.find(([counted]) => counted === value)?.[1].toLowerCase() ?? value
  if (type !== undefined && DATES.includes(type)) return temporalText('date', value)
  return type === 'percent' ? String(Number((value * 100).toPrecision(12))) : String(value)
}

/** A slice's or a rule's tests in words. */
function describe(columns: readonly GridColumn[], where: readonly GridCondition[]): string {
  if (where.length === 0) return 'Every row'
  return where.map(({ column, op, value }) => {
    const type = columnOf(columns, column)?.type
    const said = comparisons(type).find(([each]) => each === op)?.[1] ?? op
    const shown = shownValue(type, value)
    return `${column} ${said}${TAKES_NO_VALUE.includes(op) ? '' : ` ${shown}${type === 'percent' ? '%' : ''}`}`
  }).join(' and ')
}

const missing = (test: GridCondition) => !TAKES_NO_VALUE.includes(test.op) && (test.value === undefined || test.value === '')

/** When a bot runs: on rows a save adds or changes, or as often as a scheduled agent can. */
type When = BotEvent | ScheduleEvery
const WHEN: readonly (readonly [When, string])[] = [
  ['added', 'When rows are added'], ['changed', 'When rows are changed'], ['added or changed', 'When rows are added or changed'],
  ['hours', 'Every few hours'], ['day', 'Every day'], ['weekdays', 'Every weekday'], ['week', 'Every week'],
]
const isEvent = (when: When): when is BotEvent => BOT_EVENTS.some((each) => each === when)

/** When a bot runs and the rows it hands Oubli, in words. */
function botLine(bot: GridBot): string {
  const when = bot.schedule ? cadenceLabel(bot.schedule) : WHEN.find(([each]) => each === bot.on)?.[1] ?? ''
  return `${when} · ${bot.slice ? `Slice ${bot.slice}` : 'Every row'}`
}

/** What a button does, in words. */
function actionLine(action: GridAction): string {
  return [
    ...Object.entries(action.set ?? {}).map(([column, value]) => `Sets ${column} to ${shownValue(undefined, value ?? '') || 'nothing'}`),
    ...(action.to ? [`${action.move ? 'Moves' : 'Copies'} the row to ${action.to}`] : []), ...(action.link ? ['Opens a link'] : []), ...(action.ask ? ['Asks Oubli'] : []),
  ].join(' · ')
}

/**
 * A sheet's columns, each with its type to pick and when a form asks for it, and its slices, color rules, bots and
 * buttons, each with Edit and Delete, and a way to add one of each.
 */
export function SheetFilters({ sheet, columns, sheets, onSlice, onRule, onBot, onAction, onField, onChange, onBack }: {
  sheet: GridSheet
  columns: readonly GridColumn[]
  /** The spreadsheet's other sheets, by name: a column can link to one. */
  sheets: readonly string[]
  /** Open the form on a slice, or on a new one (null). */
  onSlice: (index: number | null) => void
  /** Open the form on a color rule, or on a new one (null). */
  onRule: (index: number | null) => void
  /** Open the form on a bot, or on a new one (null). */
  onBot: (index: number | null) => void
  /** Open the form on a button, or on a new one (null). */
  onAction: (index: number | null) => void
  /** Open the form on when a column is asked for. */
  onField: (index: number) => void
  onChange: (sheet: GridSheet) => void
  onBack?: (() => void) | undefined
}) {
  const slices = sheet.slices ?? []
  const rules = sheet.rules ?? []
  const bots = sheet.bots ?? []
  const actions = sheet.actions ?? []
  const item = (key: number, label: string, title: ReactNode, line: string, onEdit: () => void, onDelete: () => void) => (
    <li key={key} className={cn(CARD, 'flex items-center gap-1 py-2 pl-3 pr-1')}>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold">{title}</span>
        <span className="block text-[12.5px] leading-5 text-ink-secondary dark:text-ink-inverse-secondary">{line}</span>
      </span>
      <button type="button" aria-label={`Edit ${label}`} className={ICON} onClick={onEdit}><Pencil /></button>
      <button type="button" aria-label={`Delete ${label}`} className={ICON} onClick={onDelete}><Trash2 /></button>
    </li>
  )

  return <div role="dialog" aria-modal="true" aria-label="Columns, slices, color rules, bots and buttons" className={STEP}>
    <div className={BAR}>
      <button type="button" aria-label="Back" className={ICON} onClick={() => (onBack ? onBack() : window.history.back())}><ArrowLeft /></button>
      <p className="min-w-0 flex-1 truncate text-sm font-semibold">Columns, slices, color rules, bots and buttons</p>
    </div>
    <div className="mx-auto min-h-0 w-full max-w-2xl flex-1 space-y-6 overflow-y-auto p-4">
      <label className={cn(CARD, 'flex items-center gap-3 py-2.5 pl-3 pr-3')}>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold">Lock this sheet</span>
          <span className="block text-[12.5px] text-ink-secondary dark:text-ink-inverse-secondary">Nothing in it can be changed until you unlock it.</span>
        </span>
        <Switch checked={!!sheet.locked} onCheckedChange={(locked) => {
          const { locked: _, ...rest } = sheet
          onChange(locked ? { ...sheet, locked } : rest)
        }} />
      </label>
      <section className="space-y-2">
        <h3 className="text-[13px] font-semibold">Columns</h3>
        <p className="text-[12.5px] text-muted-foreground">What each column holds. It decides how a cell shows, what a tap on it starts and which views the sheet gets.</p>
        <ul className="space-y-2">
          {columns.map((column, index) => {
            const field = sheet.fields?.[column.name]
            return <li key={column.name} className={cn(CARD, 'flex items-center gap-1 py-1.5 pl-3 pr-1')}>
              <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{column.name}</span>
              {/* A link names its sheet after the type: "ref Clients". */}
              <select aria-label={`Type of ${column.name}`} className={cn(projectInputClass, 'w-44')} value={field?.sheet ? `ref ${field.sheet}` : column.type}
                onChange={(event) => {
                  const [picked, ...to] = event.target.value.split(' ')
                  const type = COLUMN_TYPES.find((each) => each === picked)
                  if (type) onChange({ ...sheet, fields: { ...sheet.fields, [column.name]: { type, ...(to.length > 0 ? { sheet: to.join(' ') } : {}), ...(field?.when ? { when: field.when } : {}) } } })
                }}>
                {COLUMN_TYPES.flatMap((type) => (type === 'ref'
                  ? sheets.map((name) => <option key={`ref ${name}`} value={`ref ${name}`}>{TYPES.ref} {name}</option>)
                  : [<option key={type} value={type}>{TYPES[type]}</option>]))}
              </select>
              <button type="button" aria-label={`When the form asks for ${column.name}`} title="When the form asks for it"
                className={cn(ICON, field?.when && 'text-blurple-600 dark:text-blurple-400')} onClick={() => onField(index)}><ListFilter /></button>
            </li>
          })}
        </ul>
      </section>
      <section className="space-y-2">
        <h3 className="text-[13px] font-semibold">Buttons</h3>
        <p className="text-[12.5px] text-muted-foreground">A button does something with a row at one tap: on the row, or on every row you pick.</p>
        <ul className="space-y-2">
          {actions.map((action, index) => item(index, `the button ${action.name}`, action.name, actionLine(action), () => onAction(index),
            () => onChange({ ...sheet, actions: actions.filter((_, i) => i !== index) })))}
        </ul>
        <Button type="button" size="sm" variant="outline" className="h-8 gap-1.5 rounded-full" onClick={() => onAction(null)}><Plus />New button</Button>
      </section>
      <section className="space-y-2">
        <h3 className="text-[13px] font-semibold">Slices</h3>
        <p className="text-[12.5px] text-muted-foreground">A slice shows only the rows that pass its tests, in every view. Pick one above the rows.</p>
        <ul className="space-y-2">
          {slices.map((slice, index) => item(index, `the slice ${slice.name}`, slice.name, describe(columns, slice.where), () => onSlice(index),
            () => onChange({ ...sheet, slices: slices.filter((_, i) => i !== index) })))}
        </ul>
        <Button type="button" size="sm" variant="outline" className="h-8 gap-1.5 rounded-full" onClick={() => onSlice(null)}><Plus />New slice</Button>
      </section>
      <section className="space-y-2">
        <h3 className="text-[13px] font-semibold">Color rules</h3>
        <p className="text-[12.5px] text-muted-foreground">A rule colors cells in the rows that pass its tests. Where two rules color a cell, the later one wins.</p>
        <ul className="space-y-2">
          {rules.map((rule, index) => {
            const formatted = rule.columns.length > 0 ? rule.columns.join(', ') : 'Every column'
            return item(index, `the color rule on ${formatted}`,
              <span className={cn(TONES[rule.color], rule.bold && 'font-bold')}>{formatted}</span>, describe(columns, rule.where), () => onRule(index),
              () => onChange({ ...sheet, rules: rules.filter((_, i) => i !== index) }))
          })}
        </ul>
        <Button type="button" size="sm" variant="outline" className="h-8 gap-1.5 rounded-full" onClick={() => onRule(null)}><Plus />New color rule</Button>
      </section>
      <section className="space-y-2">
        <h3 className="text-[13px] font-semibold">Bots</h3>
        <p className="text-[12.5px] text-muted-foreground">
          A bot hands Oubli rows to work on: the rows you add or change, or all of them on a schedule. Oubli's report comes as a notification.
          Bots run in Documents, for a signed-in account.
        </p>
        <ul className="space-y-2">
          {bots.map((bot, index) => item(index, `the bot ${bot.name}`, bot.name, botLine(bot), () => onBot(index),
            () => onChange({ ...sheet, bots: bots.filter((_, i) => i !== index) })))}
        </ul>
        <Button type="button" size="sm" variant="outline" className="h-8 gap-1.5 rounded-full" onClick={() => onBot(null)}><Plus />New bot</Button>
      </section>
    </div>
  </div>
}

/** A test's value, with the input of its column's type. */
function TestValue({ id, column, value, onChange }: {
  id: string
  column: GridColumn | undefined
  value: GridCondition['value']
  onChange: (value: GridCondition['value']) => void
}) {
  const type = column?.type
  if (type !== undefined && (isChoice(type) || isYesNo(type))) {
    const options: [string, string][] = isYesNo(type) ? [['true', 'Yes'], ['false', 'No']] : (column?.options ?? []).map((option) => [option, option])
    return <select id={id} aria-label="Value" className={projectInputClass} value={value === undefined ? '' : String(value)}
      onChange={(event) => onChange(event.target.value === '' ? undefined : isYesNo(type) ? event.target.value === 'true' : event.target.value)}>
      <option value="">Pick one</option>
      {options.map(([option, label]) => <option key={option} value={option}>{label}</option>)}
    </select>
  }
  const number = type !== undefined && NUMBERS.includes(type)
  const date = type !== undefined && DATES.includes(type)
  const counted = COUNTED.some(([each]) => each === value)
  if (date) {
    return <div className="flex gap-1">
      <select aria-label="Day" className={projectInputClass} value={counted ? String(value) : ''} onChange={(event) => onChange(event.target.value || undefined)}>
        <option value="">A date</option>
        {COUNTED.map(([each, label]) => <option key={each} value={each}>{label}</option>)}
      </select>
      {!counted && <input id={id} aria-label="Value" className={projectInputClass} type="date" value={shownValue(type, value)} onChange={(event) => onChange(event.target.value || undefined)} />}
    </div>
  }
  return <input id={id} aria-label="Value" className={projectInputClass} type={number ? 'number' : 'text'} value={shownValue(type, value)}
    placeholder={type === 'percent' ? '%' : undefined} {...(number ? { step: 'any', inputMode: 'decimal' as const } : {})}
    onChange={(event) => {
      const typed = event.target.value
      onChange(!typed ? undefined : !number ? typed : Number(typed) / (type === 'percent' ? 100 : 1))
    }} />
}

/** Tests a row must all pass: each a column, a comparison and a value. With `sets`, the cells a button sets instead: each a column and a value. */
function Tests({ columns, where, sets, onChange }: {
  columns: readonly GridColumn[]; where: readonly GridCondition[]; sets?: true; onChange: (where: GridCondition[]) => void
}) {
  const id = useId()
  const set = (index: number, test: GridCondition) => onChange(where.map((each, i) => (i === index ? test : each)))
  const first = columns[0]?.name ?? ''

  return <fieldset className="space-y-2">
    <legend className="mb-1 text-[12px] font-medium text-muted-foreground">{sets ? 'Set' : 'Rows where'}</legend>
    {where.map((test, index) => {
      const column = columnOf(columns, test.column)
      const allowed = comparisons(column?.type)
      return <div key={index} className={cn(CARD, 'space-y-2 p-2')}>
        <div className="flex items-center gap-1">
          <select aria-label="Column" className={projectInputClass} value={column?.name ?? test.column}
            onChange={(event) => set(index, { column: event.target.value, op: '=' })}>
            {!column && <option value={test.column}>{test.column} (not in this sheet)</option>}
            {columns.map((each) => <option key={each.name} value={each.name}>{each.name}</option>)}
          </select>
          <button type="button" aria-label="Remove this test" className={ICON} onClick={() => onChange(where.filter((_, i) => i !== index))}><X /></button>
        </div>
        <div className="flex gap-2">
          {!sets && <select aria-label="Comparison" className={projectInputClass} value={test.op}
            onChange={(event) => {
              const op = allowed.find(([each]) => each === event.target.value)?.[0]
              if (op) set(index, TAKES_NO_VALUE.includes(op) ? { column: test.column, op } : { ...test, op })
            }}>
            {allowed.map(([op, said]) => <option key={op} value={op}>{said}</option>)}
          </select>}
          {!TAKES_NO_VALUE.includes(test.op) && (
            <TestValue id={`${id}-${index}`} column={column} value={test.value}
              onChange={(value) => set(index, value === undefined ? { column: test.column, op: test.op } : { ...test, value })} />
          )}
        </div>
      </div>
    })}
    <Button type="button" size="sm" variant="outline" className="h-8 gap-1.5 rounded-full" onClick={() => onChange([...where, { column: first, op: '=' }])}>
      <Plus />{where.length > 0 ? 'And' : sets ? 'Set a cell' : 'Add a test'}
    </Button>
  </fieldset>
}

/** A form over the whole screen: its bar with Cancel and Save, and its fields. */
function Form({ title, error, onSave, onCancel, children }: {
  title: string; error: string; onSave: () => void; onCancel?: (() => void) | undefined; children: ReactNode
}) {
  const save = (event: FormEvent) => {
    event.preventDefault()
    onSave()
  }
  return <form role="dialog" aria-modal="true" aria-label={title} className={STEP} onSubmit={save}>
    <div className={BAR}>
      <button type="button" aria-label="Cancel" className={ICON} onClick={() => (onCancel ? onCancel() : window.history.back())}><ArrowLeft /></button>
      <p className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</p>
      {error && <p role="alert" className="min-w-0 truncate text-[12px] text-red-600 dark:text-red-400">{error}</p>}
      <Button type="submit" size="sm" className="mr-1 h-8 rounded-full">Save</Button>
    </div>
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">{children}</div>
  </form>
}

/** A slice: its name and its tests. */
export function SliceForm({ columns, slices, index, onSave, onCancel }: {
  columns: readonly GridColumn[]
  slices: readonly GridSlice[]
  /** The slice being changed, or null for a new one. */
  index: number | null
  onSave: (slice: GridSlice) => void
  onCancel?: (() => void) | undefined
}) {
  const id = useId()
  const editing = index === null ? undefined : slices[index]
  const [name, setName] = useState(editing?.name ?? '')
  const [where, setWhere] = useState<GridCondition[]>(editing?.where ?? [{ column: columns[0]?.name ?? '', op: '=' }])
  const [all, setAll] = useState(!!editing?.all)
  const [error, setError] = useState('')
  const save = () => {
    const named = name.trim().slice(0, 60).trim()
    if (!named) return setError('Give the slice a name.')
    if (slices.some((each, i) => i !== index && each.name.toLowerCase() === named.toLowerCase())) return setError('Another slice has that name.')
    if (where.some(missing)) return setError('Give every test a value.')
    onSave({ name: named, where, ...(all ? { all: true } : {}) })
  }

  return <Form title={editing ? 'Edit slice' : 'New slice'} error={error} onSave={save} onCancel={onCancel}>
    <div>
      <label htmlFor={id} className="mb-1 block text-[12px] font-medium text-muted-foreground">Name</label>
      <input id={id} className={projectInputClass} value={name} maxLength={60} onChange={(event) => setName(event.target.value)} />
    </div>
    <Tests columns={columns} where={where} onChange={setWhere} />
    <label className="flex items-center justify-between gap-3 text-[14px]">A report: rows from every sheet with these columns<Switch checked={all} onCheckedChange={setAll} /></label>
  </Form>
}

/** A color rule: its tests, its color, bold, and the columns it colors. */
export function RuleForm({ columns, rules, index, onSave, onCancel }: {
  columns: readonly GridColumn[]
  rules: readonly GridRule[]
  /** The rule being changed, or null for a new one. */
  index: number | null
  onSave: (rule: GridRule) => void
  onCancel?: (() => void) | undefined
}) {
  const id = useId()
  const editing = index === null ? undefined : rules[index]
  const [where, setWhere] = useState<GridCondition[]>(editing?.where ?? [{ column: columns[0]?.name ?? '', op: '=' }])
  const [color, setColor] = useState<RuleColor>(editing?.color ?? 'red')
  const [bold, setBold] = useState(editing?.bold ?? false)
  const [formatted, setFormatted] = useState<string[]>(editing?.columns ?? [])
  const [error, setError] = useState('')
  const save = () => {
    if (where.some(missing)) return setError('Give every test a value.')
    onSave({ where, columns: formatted, color, ...(bold ? { bold: true } : {}) })
  }
  const toggle = (name: string) => setFormatted((all) => (all.includes(name) ? all.filter((each) => each !== name) : [...all, name]))

  return <Form title={editing ? 'Edit color rule' : 'New color rule'} error={error} onSave={save} onCancel={onCancel}>
    <Tests columns={columns} where={where} onChange={setWhere} />
    <div>
      <p className="mb-1 text-[12px] font-medium text-muted-foreground">Color</p>
      <div role="radiogroup" aria-label="Color" className="flex flex-wrap gap-1">
        {RULE_COLORS.map((each) => (
          <button key={each} type="button" role="radio" aria-checked={each === color} aria-label={each} onClick={() => setColor(each)}
            className={cn('flex size-10 items-center justify-center rounded-full border-2', TONES[each], each === color ? 'border-current' : 'border-transparent')}>
            <span className="size-6 rounded-full bg-current" />
          </button>
        ))}
      </div>
    </div>
    <div className="flex items-center justify-between gap-3">
      <label htmlFor={id} className={cn('text-[14px] font-bold', TONES[color])}>Bold</label>
      <Switch id={id} checked={bold} onCheckedChange={setBold} />
    </div>
    <div>
      <p className="mb-1 text-[12px] font-medium text-muted-foreground">Columns it colors</p>
      <div className="flex flex-wrap gap-1.5">
        <Chip pressed={formatted.length === 0} label="Every column" onClick={() => setFormatted([])} />
        {columns.map((column) => <Chip key={column.name} pressed={formatted.includes(column.name)} label={column.name} onClick={() => toggle(column.name)} />)}
      </div>
    </div>
  </Form>
}

/** A bot: its name, when it runs, the rows it hands Oubli, and what Oubli does with them. */
export function BotForm({ slices, bots, index, onSave, onCancel }: {
  slices: readonly GridSlice[]
  bots: readonly GridBot[]
  /** The bot being changed, or null for a new one. */
  index: number | null
  onSave: (bot: GridBot) => void
  onCancel?: (() => void) | undefined
}) {
  const id = useId()
  const editing = index === null ? undefined : bots[index]
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const [name, setName] = useState(editing?.name ?? '')
  const [when, setWhen] = useState<When>(editing?.schedule?.every ?? editing?.on ?? 'added')
  // A schedule is kept in the time zone of whoever saves it last, as a scheduled agent's is.
  const [cadence, setCadence] = useState<AgentCadence>({ ...(editing?.schedule ?? defaultCadence(zone)), timezone: zone })
  const [slice, setSlice] = useState(editing?.slice ?? '')
  const [ask, setAsk] = useState(editing?.ask ?? '')
  const [error, setError] = useState('')
  const patch = (next: Partial<AgentCadence>) => setCadence((current) => ({ ...current, ...next }))
  const save = () => {
    const named = name.trim().slice(0, 60).trim()
    if (!named) return setError('Give the bot a name.')
    if (bots.some((each, i) => i !== index && each.name.toLowerCase() === named.toLowerCase())) return setError('Another bot has that name.')
    if (!ask.trim()) return setError('Say what Oubli does with the rows.')
    onSave({ name: named, ask: ask.trim().slice(0, 2000), ...(isEvent(when) ? { on: when } : { schedule: { ...cadence, every: when } }), ...(slice ? { slice } : {}) })
  }
  const label = 'mb-1 block text-[12px] font-medium text-muted-foreground'

  return <Form title={editing ? 'Edit bot' : 'New bot'} error={error} onSave={save} onCancel={onCancel}>
    <div>
      <label htmlFor={`${id}-name`} className={label}>Name</label>
      <input id={`${id}-name`} className={projectInputClass} value={name} maxLength={60} onChange={(event) => setName(event.target.value)} />
    </div>
    <div className="space-y-2">
      <label htmlFor={`${id}-when`} className={label}>When it runs</label>
      <select id={`${id}-when`} className={projectInputClass} value={when}
        onChange={(event) => {
          const picked = WHEN.find(([each]) => each === event.target.value)?.[0]
          if (picked) setWhen(picked)
        }}>
        {WHEN.map(([each, said]) => <option key={each} value={each}>{said}</option>)}
      </select>
      {when === 'hours' && (
        <input type="number" aria-label="Hours between runs" className={projectInputClass} min={1} max={168} value={cadence.hours}
          onChange={(event) => patch({ hours: Math.min(168, Math.max(1, Number(event.target.value) || 1)) })} />
      )}
      {when === 'week' && (
        <select aria-label="Day of the week" className={projectInputClass} value={cadence.weekday} onChange={(event) => patch({ weekday: Number(event.target.value) })}>
          {WEEKDAYS.map((day, each) => <option key={day} value={each}>{day}</option>)}
        </select>
      )}
      {(when === 'day' || when === 'weekdays' || when === 'week') && (
        <input type="time" aria-label="Time of day" required className={projectInputClass} value={cadence.time} onChange={(event) => patch({ time: event.target.value })} />
      )}
      <p className="text-[12px] text-muted-foreground">
        {isEvent(when) ? 'Oubli gets the rows when the page saves, after you close the spreadsheet.' : `Your time zone: ${cadence.timezone}`}
      </p>
    </div>
    <div>
      <label htmlFor={`${id}-rows`} className={label}>Rows</label>
      <select id={`${id}-rows`} className={projectInputClass} value={slice} onChange={(event) => setSlice(event.target.value)}>
        <option value="">Every row</option>
        {slice && !slices.some((each) => each.name === slice) && <option value={slice}>{slice} (not in this sheet)</option>}
        {slices.map((each) => <option key={each.name} value={each.name}>Slice {each.name}</option>)}
      </select>
    </div>
    <div>
      <label htmlFor={`${id}-ask`} className={label}>What Oubli does with them</label>
      <Textarea id={`${id}-ask`} rows={4} maxLength={2000} value={ask} placeholder="Find tickets for each new plan, with prices and links."
        onChange={(event) => setAsk(event.target.value)} />
    </div>
  </Form>
}

/** When a form asks for a column: on rows that pass every test, or always with none. */
export function FieldForm({ columns, fields, index, onSave, onCancel }: {
  columns: readonly GridColumn[]
  fields: Readonly<Record<string, GridField>>
  /** The column, by its place. */
  index: number
  onSave: (fields: Record<string, GridField>) => void
  onCancel?: (() => void) | undefined
}) {
  const name = columns[index]?.name ?? ''
  const { when, ...field } = fields[name] ?? {}
  const [where, setWhere] = useState<GridCondition[]>(when ?? [])
  const [error, setError] = useState('')
  const save = () => {
    if (where.some(missing)) return setError('Give every test a value.')
    const { [name]: _, ...rest } = fields
    const kept = { ...field, ...(where.length > 0 ? { when: where } : {}) }
    onSave(Object.keys(kept).length > 0 ? { ...rest, [name]: kept } : rest)
  }

  return <Form title={`When the form asks for ${name}`} error={error} onSave={save} onCancel={onCancel}>
    <p className="text-[12.5px] text-muted-foreground">The form asks for {name} only while what is entered passes every test. With no test, it always asks.</p>
    <Tests columns={columns} where={where} onChange={setWhere} />
  </Form>
}

/** A button: its name and what one tap does with a row. */
export function ActionForm({ columns, sheets, actions, index, onSave, onCancel }: {
  columns: readonly GridColumn[]
  /** The spreadsheet's other sheets, by name. */
  sheets: readonly string[]
  actions: readonly GridAction[]
  /** The button being changed, or null for a new one. */
  index: number | null
  onSave: (action: GridAction) => void
  onCancel?: (() => void) | undefined
}) {
  const id = useId()
  const editing = index === null ? undefined : actions[index]
  const [name, setName] = useState(editing?.name ?? '')
  const [set, setSet] = useState<GridCondition[]>(Object.entries(editing?.set ?? {}).map(([column, value]) => ({ column, op: '=', ...(value === null ? {} : { value }) })))
  const [to, setTo] = useState(editing?.to ?? '')
  const [move, setMove] = useState(editing?.move ?? false)
  const [link, setLink] = useState(editing?.link ?? '')
  const [ask, setAsk] = useState(editing?.ask ?? '')
  const [error, setError] = useState('')
  const save = () => {
    const named = name.trim().slice(0, 60).trim()
    if (!named) return setError('Give the button a name.')
    if (set.length === 0 && !to && !link.trim() && !ask.trim()) return setError('Say what the button does.')
    onSave({
      name: named, ...(set.length > 0 ? { set: Object.fromEntries(set.map((each) => [each.column, each.value ?? null])) } : {}),
      ...(to ? { to, ...(move ? { move: true as const } : {}) } : {}), ...(link.trim() ? { link: link.trim() } : {}), ...(ask.trim() ? { ask: ask.trim().slice(0, 2000) } : {}),
    })
  }
  const label = 'mb-1 block text-[12px] font-medium text-muted-foreground'

  return <Form title={editing ? 'Edit button' : 'New button'} error={error} onSave={save} onCancel={onCancel}>
    <div>
      <label htmlFor={`${id}-name`} className={label}>Name</label>
      <input id={`${id}-name`} className={projectInputClass} value={name} maxLength={60} placeholder="Mark done" onChange={(event) => setName(event.target.value)} />
    </div>
    <Tests sets columns={columns} where={set} onChange={setSet} />
    {(sheets.length > 0 || to) && <div className="space-y-2">
      <label htmlFor={`${id}-to`} className={label}>Copy the row to</label>
      <select id={`${id}-to`} className={projectInputClass} value={to} onChange={(event) => setTo(event.target.value)}>
        <option value="">No other sheet</option>
        {to && !sheets.includes(to) && <option value={to}>{to} (not in this spreadsheet)</option>}
        {sheets.map((each) => <option key={each} value={each}>{each}</option>)}
      </select>
      {to && <label className="flex items-center justify-between gap-3 text-[14px]">And take it out of this sheet<Switch checked={move} onCheckedChange={setMove} /></label>}
    </div>}
    <div>
      <label htmlFor={`${id}-link`} className={label}>Open a link</label>
      <input id={`${id}-link`} className={projectInputClass} value={link} placeholder="mailto:{Email}?subject=Hello {Name}" onChange={(event) => setLink(event.target.value)} />
      <p className="mt-1 text-[12px] text-muted-foreground">A column's name in braces stands for the row's cell. A link that starts with mailto: or sms: opens a message ready to send.</p>
    </div>
    <div>
      <label htmlFor={`${id}-ask`} className={label}>Ask Oubli</label>
      <Textarea id={`${id}-ask`} rows={3} maxLength={2000} value={ask} placeholder="Find the best price for {Name}." onChange={(event) => setAsk(event.target.value)} />
      <p className="mt-1 text-[12px] text-muted-foreground">Oubli gets this with the row, in the agent panel.</p>
    </div>
  </Form>
}
