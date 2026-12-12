/**
 * A sheet's rows as an app, after AppSheet's views (https://support.google.com/appsheet/answer/10106772): a card per
 * row or another of the views the sheet's data gives it (`GridViews`), a row with its previous and next, and a form
 * that adds a row or changes one. A column's type (`gridColumns`) decides how a cell shows, what a tap on it starts
 * (a call, a text, an email, its link, its place on a map, as AppSheet's external actions do:
 * https://support.google.com/appsheet/answer/10107706) and which input the form gives it. A row also has the sheet's
 * buttons (`GridAction`), Ask Ren, which opens Ren with the row attached, and Make an issue; the same buttons work on
 * every row picked at once.
 */
import { useId, useMemo, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react'
import {
  ArrowLeft, ChevronLeft, ChevronRight, Contact, Copy, ExternalLink, ListChecks, Loader2, LocateFixed, Mail, MapPin, MessageSquare, Pencil, Phone, Plus, Search,
  SlidersHorizontal, Sparkles, Star, Trash2, X, Zap,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useAgentUi } from '@/context/AgentUiContext'
import {
  durationDays, durationText, fold, gridColumns, isFormula, isYesNo, labelColumn, nextId, personOf, rowMatches, rowTones, rowViews, sheetStats, tagsOf,
  temporalSerial, temporalText,
  type CellTone, type ColumnType, type Grid, type GridAction, type GridCell, type GridColumn, type GridDisplaySheet, type GridField, type GridSheet, type RowView,
} from '@/lib/grid'
import type { PromptAttachment } from '@/lib/prompt-attachments'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/authStore'
import { useProjectsStore } from '@/stores/projectsStore'
import { ActionForm, BotForm, FieldForm, RuleForm, SheetFilters, SliceForm } from './GridFilters'
import { BAR, Calendar, Cell, Charts, Chip, Gallery, ICON, Places, ROW_VIEWS, RowCard, STARS, STEP, Stats, toneClass, type SheetRows } from './GridViews'

declare global {
  /** The Contact Picker API (https://developer.mozilla.org/en-US/docs/Web/API/Contact_Picker_API), where a phone has it. */
  interface Navigator {
    contacts?: { select: (properties: string[]) => Promise<{ name?: string[]; tel?: string[]; email?: string[] }[]> }
  }
}

/** What an open spreadsheet holds: its grid, each cell's value and what each shows by sheet, and the sheet in view. */
export interface GridRowsValue { grid: Grid; values: GridCell[][][]; display: GridDisplaySheet[]; active: number }

/** A row's cells for `GridEngine.write`: undefined keeps what a cell holds. */
type RowCells = readonly (GridCell | undefined)[]

/**
 * What lies over the cards: a row, the form on a row (null for a new one) filled from a row (null for an empty form),
 * the sheet's columns, slices, color rules, bots and buttons, the form on one of them (null for a new one), or the one
 * on when a column is asked for.
 */
type Step =
  | { kind: 'row'; row: number } | { kind: 'form'; row: number | null; from: number | null }
  | { kind: 'filters' } | { kind: 'slice' | 'rule' | 'bot' | 'action'; index: number | null } | { kind: 'field'; index: number }

const NUMBER = /^-?\d+(?:\.\d+)?$/

/** The input a form gives a column, where it isn't a line of text. */
const INPUT: Partial<Record<ColumnType, string>> = {
  number: 'number', price: 'number', percent: 'number', date: 'date', datetime: 'datetime-local', time: 'time',
  email: 'email', phone: 'tel', url: 'url', image: 'url', color: 'color',
}

/** The columns the form fills in itself: on a new row only, or on every save. */
const AUTO: Partial<Record<ColumnType, 'new' | 'save'>> = { autoid: 'new', created: 'new', createdby: 'new', changed: 'save', changedby: 'save' }
const PILL = 'h-8 shrink-0 gap-1.5 rounded-full'

/** What a tap on a cell starts, by its column's type. */
function actions(type: ColumnType, text: string): { label: string; href: string; icon: ReactNode; tab?: true }[] {
  if (type === 'person') {
    const { contact } = personOf(text)
    return contact ? actions(contact.includes('@') ? 'email' : 'phone', contact) : []
  }
  if (type === 'email') return [{ label: `Email ${text}`, href: `mailto:${text}`, icon: <Mail /> }]
  if (type === 'phone') {
    const number = text.replace(/[^\d+]/g, '')
    return [{ label: `Call ${text}`, href: `tel:${number}`, icon: <Phone /> }, { label: `Text ${text}`, href: `sms:${number}`, icon: <MessageSquare /> }]
  }
  if (type === 'url' || type === 'image') return [{ label: 'Open the link', href: text, icon: <ExternalLink />, tab: true }]
  // Google's Maps URLs (https://developers.google.com/maps/documentation/urls/get-started#search-action).
  if (type === 'address' || type === 'latlong') return [{ label: 'Open the map', href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(text)}`, icon: <MapPin />, tab: true }]
  return []
}

/** What a form field starts with: the cell as its input takes it. */
function entered(column: GridColumn, cell: GridCell | undefined): string | boolean {
  if (isYesNo(column.type)) return cell === true
  if (cell === null || cell === undefined) return ''
  if (typeof cell !== 'number') return column.type === 'datetime' ? String(cell).replace(' ', 'T') : String(cell)
  if (column.type === 'percent') return String(Number((cell * 100).toPrecision(12)))
  if (column.type === 'duration') return durationText(cell)
  return column.type === 'date' || column.type === 'datetime' || column.type === 'time' ? temporalText(column.type, cell) : String(cell)
}

/** The sheets of a spreadsheet, or a sheet's slices, as tabs. */
export function SheetTabs({ label, names, active, onShow }: { label: string; names: readonly string[]; active: number; onShow: (index: number) => void }) {
  return <div role="tablist" aria-label={label} className="flex shrink-0 gap-1 overflow-x-auto border-b border-surface-200 px-2 py-1.5 scrollbar-none dark:border-surface-800">
    {names.map((name, index) => (
      <button key={name} type="button" role="tab" aria-selected={index === active} onClick={() => onShow(index)}
        className={cn('h-7 shrink-0 rounded-md px-2.5 text-[12px] font-medium transition-colors duration-150',
          index === active
            ? 'bg-surface-100 text-ink dark:bg-surface-800 dark:text-ink-inverse'
            : 'text-ink-muted hover:text-ink dark:text-ink-inverse-muted dark:hover:text-ink-inverse')}>
        {name}
      </button>
    ))}
  </div>
}

export function GridRows({ value, view, editable, leave, onShow, onWrite, onSheet }: {
  value: GridRowsValue
  /** How the rows show. */
  view: RowView
  /** Whether rows can be added, changed and removed. */
  editable: boolean
  /** Set here to what Back does while a row or the form is open: it leaves that step and answers true. */
  leave: RefObject<() => boolean>
  /** Bring another sheet into view. */
  onShow: (sheet: number) => void
  /** Write a row of the sheet in view, or of the one at `sheet` (`GridEngine.write`), and read the spreadsheet again. */
  onWrite: (row: number, cells: RowCells | null, fill?: boolean, sheet?: number) => Promise<void>
  /** Keep the sheet in view with other fields, slices, color rules, bots or buttons. */
  onSheet: (sheet: GridSheet) => void
}) {
  const sheet = value.grid.sheets[value.active]
  const written = sheet?.rows ?? []
  const shown = value.display[value.active]?.rows ?? []
  const results = value.values[value.active]
  const columns = useMemo(() => (sheet ? gridColumns(sheet, results, value.grid.sheets) : []), [sheet, results, value.grid.sheets])
  const label = labelColumn(columns)
  const image = columns.findIndex((column) => column.type === 'image')
  const summary = columns.flatMap((column, c) => (c === label || c === image || column.type === 'longtext' ? [] : [c])).slice(0, 3)
  const count = Math.max(0, written.length - 1)
  const slices = sheet?.slices ?? []
  const rules = sheet?.rules ?? []
  const bots = sheet?.bots ?? []
  const buttons = sheet?.actions ?? []
  const open = editable && !sheet?.locked
  const { sendToAgentPanel } = useAgentUi()
  const { projects, createIssue } = useProjectsStore()
  const who = useAuthStore((state) => state.user?.name ?? '')
  // The rows being picked to do one thing to all of them, or null while a tap opens a row.
  const [picking, setPicking] = useState<readonly number[] | null>(null)
  const [sure, setSure] = useState(false)
  const [note, setNote] = useState('')
  // The rows show in every view as the slice picked has them, and as a search finds them.
  const [picked, setPicked] = useState<string | null>(null)
  const slice = slices.find((each) => each.name === picked)
  const [search, setSearch] = useState<string | null>(null)

  // A row and the form are steps in the tab's history, as the open spreadsheet is, so Back leaves them first.
  const [steps, setSteps] = useState<Step[]>([])
  const step = steps.at(-1)
  const enter = (next: Step) => {
    window.history.pushState(null, '')
    setSteps((all) => [...all, next])
  }
  const turn = (next: Step) => setSteps((all) => [...all.slice(0, -1), next])
  leave.current = () => {
    if (steps.length === 0) return false
    setSteps((all) => all.slice(0, -1))
    return true
  }
  // What a save does once it is written depends on its step still being the one in view: Back may have left it.
  const top = useRef(step)
  top.current = step

  const text = (r: number, c: number): string => {
    const cell = shown[r]?.[c] ?? ''
    const type = columns[c]?.type
    return !type || !isYesNo(type) ? cell : cell === 'TRUE' ? 'Yes' : cell === 'FALSE' ? 'No' : cell
  }
  const title = (r: number) => text(r, label) || `Row ${r}`
  const valueOf = (r: number) => (c: number) => results?.[r]?.[c]
  const all = written.slice(1).map((_, index) => index + 1)
  // A search is text-based, without case or accents, over every column, as AppSheet's (https://support.google.com/appsheet/answer/15299637).
  const query = fold(search ?? '').trim()
  const rows = all.filter((r) => (!slice || rowMatches(slice.where, columns, valueOf(r), (c) => text(r, c)))
    && (!query || columns.some((_, c) => fold(text(r, c)).includes(query))))
  const tones = new Map(rules.length > 0 ? all.map((r): [number, (CellTone | null)[]] => [r, rowTones(rules, columns, valueOf(r), (c) => text(r, c))]) : [])
  const tone = (r: number, c: number) => toneClass(tones.get(r)?.[c] ?? null)
  const show = (row: number) => {
    if (picking) return setPicking(picking.includes(row) ? picking.filter((each) => each !== row) : [...picking, row])
    setNote('')
    enter({ kind: 'row', row })
  }
  const sheetRows: SheetRows = { columns, label, rows, value: (r, c) => results?.[r]?.[c], text, title, tone, open: show }
  const today = new Date().toLocaleDateString('en-CA')
  const stats = sheet ? sheetStats(sheet, columns, rows, sheetRows.value, today) : []

  /** A row as Ren and an issue read it: a line per cell. */
  const lines = (r: number) => columns.flatMap((column, c) => (text(r, c) ? [`${column.name}: ${text(r, c)}`] : [])).join('\n')
  /** A row as a card in Ren's composer, as Ask Ren on a selection attaches one (`sendToAgentPanel`). */
  const attached = (r: number): PromptAttachment => (
    { id: crypto.randomUUID(), kind: 'document', title: title(r), text: lines(r), source: `${sheet?.name ?? ''} in ${value.grid.title}` }
  )
  const failed = () => setNote('That could not be done.')

  /** Do what a button does with a row (`GridAction`). */
  const run = async (action: GridAction, r: number) => {
    const set = action.set ?? {}
    const held = (c: number) => {
      const name = columns[c]?.name ?? ''
      return name in set ? set[name] : results?.[r]?.[c]
    }
    // A cell that starts a link is the address itself; further in, it is a part of one.
    const filled = (template: string, link: boolean) => template.replace(/\{([^{}]+)\}/g, (whole, name: string, at: number) => {
      const c = columns.findIndex((column) => fold(column.name) === fold(name))
      return c < 0 ? whole : link && at > 0 ? encodeURIComponent(text(r, c)) : text(r, c)
    })
    if (action.set) await onWrite(r, columns.map((column) => (column.name in set ? set[column.name] : undefined)))
    const to = value.grid.sheets.findIndex((each) => each.name === action.to)
    const target = value.grid.sheets[to]
    if (target) {
      // The row goes under the other sheet's last one, each cell under the header it has here; the rest are filled down.
      await onWrite(Infinity, (target.rows[0] ?? []).map((name) => {
        const c = columns.findIndex((column) => column.name === String(name))
        return c < 0 ? undefined : held(c) ?? null
      }), true, to)
      if (action.move) await onWrite(r, null)
    }
    if (action.link) {
      const url = filled(action.link, true)
      if (/^https?:/i.test(url)) window.open(url, '_blank', 'noopener,noreferrer')
      else window.location.assign(url)
    }
    if (action.ask) sendToAgentPanel(filled(action.ask, false), [attached(r)])
    if (action.move && top.current?.kind === 'row') window.history.back()
  }
  /** Do one thing to every row picked, from the last up, so a row that leaves doesn't move the ones still to do. */
  const each = (act: (r: number) => Promise<void>) => {
    const picked = [...(picking ?? [])].sort((a, b) => b - a)
    setPicking(null)
    picked.reduce((done, r) => done.then(() => act(r)), Promise.resolve()).catch(failed)
  }
  const issue = async (projectId: string, r: number) => {
    const made = await createIssue({ projectId, title: title(r), type: 'task', description: lines(r) })
    const project = projects.find((one) => one.id === projectId)
    setNote(made.issue && project ? `Made ${project.key}-${made.issue.number}.` : made.error ?? 'The issue could not be made.')
  }
  /** The rows of other sheets that name this one in a ref, sheet by sheet, with their key numbers. */
  const linked = (r: number) => value.grid.sheets.flatMap((other, s) => Object.entries(other.fields ?? {}).flatMap(([name, field]) => {
    if (field.type !== 'ref' || field.sheet !== sheet?.name) return []
    const theirs = gridColumns(other, value.values[s])
    const at = theirs.findIndex((column) => column.name === name)
    const cells = value.display[s]?.rows ?? []
    const found = cells.flatMap((row, index) => (index > 0 && row[at] === title(r) ? [index] : []))
    return found.length === 0 ? [] : [
      <section key={`${s} ${name}`} className="border-b border-surface-200 px-4 py-3 dark:border-surface-800">
        <h3 className="mb-2 text-[12px] leading-5 text-muted-foreground">{other.name} · {found.length}</h3>
        <Stats stats={sheetStats(other, theirs, found, (row, c) => value.values[s]?.[row]?.[c], today)} />
        <ul className="space-y-1 text-[14px] leading-5">{found.map((index) => <li key={index} className="truncate">{cells[index]?.[labelColumn(theirs)]}</li>)}</ul>
      </section>,
    ]
  }))
  // A row turns to the one before or after it among those the view shows.
  const order = (row: number) => (rows.includes(row) ? rows : all)

  const body = (each: RowView): ReactNode => {
    switch (each) {
      case 'cards':
        return <ul aria-label={sheet?.name} className="grid auto-rows-min gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {sheetRows.rows.map((r) => (
            <li key={r}>
              <RowCard title={title(r)} tone={tone(r, label)} picture={image < 0 ? undefined : text(r, image)} picked={picking?.includes(r)} onOpen={() => show(r)}
                lines={summary.flatMap((c) => {
                  const column = columns[c]
                  return column && text(r, c)
                    ? [<><span className="shrink-0 text-muted-foreground">{column.name}</span><span className={cn('min-w-0 truncate', tone(r, c))}><Cell column={column} text={text(r, c)} value={results?.[r]?.[c]} /></span></>]
                    : []
                })} />
            </li>
          ))}
        </ul>
      case 'chart':
        return <Charts sheet={sheetRows} />
      case 'calendar':
        return <Calendar sheet={sheetRows} />
      case 'map':
        return <Places sheet={sheetRows} />
      case 'gallery':
        return <Gallery sheet={sheetRows} />
      case 'dashboard':
        return <div className="space-y-6">
          {rowViews(columns).filter((part) => part !== 'cards' && part !== 'dashboard').map((part) => (
            <section key={part} aria-label={ROW_VIEWS[part].label} className="space-y-2">
              <h3 className="px-1 text-[12px] font-semibold text-muted-foreground">{ROW_VIEWS[part].label}</h3>
              {body(part)}
            </section>
          ))}
        </div>
    }
  }

  return <>
    {value.grid.sheets.length > 1 && <SheetTabs label="Sheets" names={value.grid.sheets.map((each) => each.name)} active={value.active} onShow={onShow} />}
    {picking ? (
      <div className="flex h-11 shrink-0 items-center gap-1.5 overflow-x-auto pl-4 pr-2 scrollbar-none">
        <p className="shrink-0 pr-1 text-[12.5px] font-medium">{picking.length} picked</p>
        {open && picking.length > 0 && <>
          {buttons.map((action, index) => <Button key={index} type="button" size="sm" variant="outline" className={PILL} onClick={() => each((r) => run(action, r))}><Zap />{action.name}</Button>)}
          <Button type="button" size="sm" variant={sure ? 'destructive' : 'ghost'} className={PILL} onClick={() => (sure ? each((r) => onWrite(r, null)) : setSure(true))}>
            <Trash2 />{sure ? `Delete ${picking.length}?` : 'Delete'}
          </Button>
        </>}
        <button type="button" aria-label="Stop picking rows" className={cn(ICON, 'ml-auto')} onClick={() => setPicking(null)}><X /></button>
      </div>
    ) : <div className="flex h-11 shrink-0 items-center gap-1 pl-4 pr-2">
      {search === null
        ? <p className="min-w-0 flex-1 truncate text-[12.5px] text-muted-foreground">{rows.length === count ? '' : `${rows.length} of `}{count} {count === 1 ? 'row' : 'rows'}</p>
        : <input autoFocus aria-label="Search rows" placeholder="Search rows" value={search} onChange={(event) => setSearch(event.target.value)}
            className="h-8 min-w-0 flex-1 rounded-full bg-surface-100 px-3 text-[13px] outline-none dark:bg-surface-800" />}
      {count > 0 && (
        <button type="button" aria-label={search === null ? 'Search rows' : 'Close the search'} className={ICON} onClick={() => setSearch(search === null ? '' : null)}>
          {search === null ? <Search /> : <X />}
        </button>
      )}
      {count > 0 && (
        <button type="button" aria-label="Pick rows" className={ICON} onClick={() => { setSure(false); setPicking([]) }}><ListChecks /></button>
      )}
      {editable && columns.length > 0 && <>
        <button type="button" aria-label="Columns, slices, color rules, bots and buttons" className={ICON} onClick={() => enter({ kind: 'filters' })}><SlidersHorizontal /></button>
        {open && <Button type="button" size="sm" className={cn(PILL, 'ml-1')} onClick={() => enter({ kind: 'form', row: null, from: null })}><Plus />Add row</Button>}
      </>}
    </div>}
    {slices.length > 0 && (
      <SheetTabs label="Slices" names={['All', ...slices.map((each) => each.name)]} active={slice ? slices.indexOf(slice) + 1 : 0}
        onShow={(index) => setPicked(slices[index - 1]?.name ?? null)} />
    )}
    {rows.length > 0
      ? <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">{stats.length > 0 && <Stats stats={stats} />}{body(view)}</div>
      : <p className="min-h-0 flex-1 px-4 py-10 text-center text-[13px] text-muted-foreground">
        {count > 0 ? 'No rows match.' : columns.length > 0 ? 'This sheet has no rows yet.' : 'This sheet is empty.'}
      </p>}
    {step?.kind === 'row' && (
      <Row key={step.row} columns={columns} title={title(step.row)} picture={image < 0 ? '' : text(step.row, image)} text={(c) => text(step.row, c)}
        value={(c) => results?.[step.row]?.[c]}
        tone={(c) => tone(step.row, c)} order={order(step.row)} row={step.row} editable={open} onTurn={(row) => turn({ kind: 'row', row })}
        linked={linked(step.row)}
        buttons={<>
          {buttons.map((action, index) => (
            <Button key={index} type="button" size="sm" variant="outline" className={PILL} disabled={!open && !!(action.set || action.to)}
              onClick={() => { run(action, step.row).catch(failed) }}><Zap />{action.name}</Button>
          ))}
          <Button type="button" size="sm" variant="outline" className={PILL} onClick={() => sendToAgentPanel('', [attached(step.row)])}><Sparkles />Ask Ren</Button>
          {projects.length > 0 && (
            <select aria-label="Make an issue" value="" onChange={(event) => { issue(event.target.value, step.row).catch(failed) }}
              className="h-8 shrink-0 rounded-full border border-input bg-transparent px-3 text-[13px] font-medium outline-none">
              <option value="">Make an issue…</option>
              {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
            </select>
          )}
          {note && <p role="status" className="shrink-0 text-[12.5px] text-muted-foreground">{note}</p>}
        </>}
        onEdit={() => enter({ kind: 'form', row: step.row, from: step.row })}
        onCopy={() => enter({ kind: 'form', row: null, from: step.row })}
        onRemove={async () => {
          await onWrite(step.row, null)
          if (top.current === step) window.history.back()
        }} />
    )}
    {step?.kind === 'form' && (
      <RowForm columns={columns} chosen={sheet?.fields ?? {}} who={who} written={written} results={results ?? []} shown={shown} row={step.row} from={step.from}
        onSave={async (cells) => {
          // A changed row is the step under the form. A new row goes under the last one, filled down from it (a
          // sheet's first row of data is typed in whole), and takes the form's place.
          if (step.row !== null) {
            await onWrite(step.row, cells)
            if (top.current === step) window.history.back()
          } else {
            await onWrite(written.length, cells, written.length > 1)
            if (top.current === step) turn({ kind: 'row', row: written.length })
          }
        }} />
    )}
    {step?.kind === 'filters' && sheet && (
      <SheetFilters sheet={sheet} columns={columns} sheets={value.grid.sheets.flatMap((each) => (each === sheet ? [] : [each.name]))}
        onSlice={(index) => enter({ kind: 'slice', index })} onRule={(index) => enter({ kind: 'rule', index })}
        onBot={(index) => enter({ kind: 'bot', index })} onAction={(index) => enter({ kind: 'action', index })} onField={(index) => enter({ kind: 'field', index })}
        onChange={onSheet} />
    )}
    {step?.kind === 'action' && sheet && (
      <ActionForm columns={columns} sheets={value.grid.sheets.flatMap((each) => (each === sheet ? [] : [each.name]))} actions={buttons} index={step.index} onSave={(made) => {
        const old = step.index === null ? undefined : buttons[step.index]
        onSheet({ ...sheet, actions: old ? buttons.map((one) => (one === old ? made : one)) : [...buttons, made] })
        window.history.back()
      }} />
    )}
    {step?.kind === 'field' && sheet && (
      <FieldForm columns={columns} fields={sheet.fields ?? {}} index={step.index} onSave={(fields) => {
        onSheet({ ...sheet, fields })
        window.history.back()
      }} />
    )}
    {step?.kind === 'slice' && sheet && (
      <SliceForm columns={columns} slices={slices} index={step.index} onSave={(made) => {
        const old = step.index === null ? undefined : slices[step.index]
        onSheet({ ...sheet, slices: old ? slices.map((each) => (each === old ? made : each)) : [...slices, made] })
        // The rows show the slice just made, or keep showing the one just changed.
        if (!old || picked === old.name) setPicked(made.name)
        window.history.back()
      }} />
    )}
    {step?.kind === 'rule' && sheet && (
      <RuleForm columns={columns} rules={rules} index={step.index} onSave={(made) => {
        const old = step.index === null ? undefined : rules[step.index]
        onSheet({ ...sheet, rules: old ? rules.map((each) => (each === old ? made : each)) : [...rules, made] })
        window.history.back()
      }} />
    )}
    {step?.kind === 'bot' && sheet && (
      <BotForm slices={slices} bots={bots} index={step.index} onSave={(made) => {
        const old = step.index === null ? undefined : bots[step.index]
        onSheet({ ...sheet, bots: old ? bots.map((each) => (each === old ? made : each)) : [...bots, made] })
        window.history.back()
      }} />
    )}
  </>
}

/** One row over the whole screen: every cell with what a tap on it starts, the rows before and after it, and what can be done to it. */
function Row({ columns, title, picture, text, value, tone, order, row, editable, buttons, linked, onTurn, onEdit, onCopy, onRemove }: {
  columns: readonly GridColumn[]
  title: string
  picture: string
  text: (column: number) => string
  value: (column: number) => GridCell | undefined
  /** The classes a cell takes from the sheet's color rules. */
  tone: (column: number) => string | undefined
  /** The rows it turns through, in order. */
  order: readonly number[]
  row: number
  editable: boolean
  /** What one tap does with the row: the sheet's buttons, Ask Ren and Make an issue. */
  buttons: ReactNode
  /** The rows of other sheets that name this one. */
  linked: ReactNode
  onTurn: (row: number) => void
  onEdit: () => void
  onCopy: () => void
  onRemove: () => Promise<void>
}) {
  const at = order.indexOf(row)
  const previous = at > 0 ? order[at - 1] : undefined
  const next = order[at + 1]
  const [removing, setRemoving] = useState<'asked' | 'busy' | null>(null)
  const [error, setError] = useState('')
  const remove = () => {
    setRemoving('busy')
    onRemove().catch(() => {
      setRemoving(null)
      setError('The row could not be deleted.')
    })
  }

  return <div role="dialog" aria-modal="true" aria-label={title} className={STEP}>
    <div className={BAR}>
      <button type="button" aria-label="Back" className={ICON} onClick={() => window.history.back()}><ArrowLeft /></button>
      <p className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</p>
      <p className="shrink-0 text-[12px] tabular-nums text-muted-foreground">{at + 1} of {order.length}</p>
      <button type="button" aria-label="Previous row" className={ICON} disabled={previous === undefined} onClick={() => previous !== undefined && onTurn(previous)}><ChevronLeft /></button>
      <button type="button" aria-label="Next row" className={ICON} disabled={next === undefined} onClick={() => next !== undefined && onTurn(next)}><ChevronRight /></button>
    </div>
    <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-surface-200 px-3 py-2 scrollbar-none dark:border-surface-800">{buttons}</div>
    <div className="min-h-0 flex-1 overflow-y-auto">
      {picture && <img src={picture} alt="" className="max-h-72 w-full object-cover" />}
      <dl className="mx-auto max-w-2xl">
        {columns.map((column, c) => {
          const shown = text(c)
          return <div key={c} className="flex items-center gap-1 border-b border-surface-200 py-2 pl-4 pr-2 dark:border-surface-800">
            <div className="min-w-0 flex-1">
              <dt className="text-[12px] leading-5 text-muted-foreground">{column.name}</dt>
              <dd className={cn('min-h-5 whitespace-pre-wrap break-words text-[14px] leading-5', tone(c))}>
                <Cell column={column} text={shown} value={value(c)} />
              </dd>
            </div>
            {shown && actions(column.type, shown).map((action) => (
              <a key={action.href} href={action.href} aria-label={action.label} title={action.label} className={ICON}
                {...(action.tab ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                {action.icon}
              </a>
            ))}
          </div>
        })}
      </dl>
      <div className="mx-auto max-w-2xl">{linked}</div>
    </div>
    {editable && (
      <div className="flex shrink-0 items-center gap-2 border-t border-surface-200 p-2 dark:border-surface-800">
        {removing
          ? <>
            <p className="min-w-0 flex-1 truncate px-2 text-[13px]">Delete this row?</p>
            <Button type="button" size="sm" variant="ghost" className="h-9 rounded-full" disabled={removing === 'busy'} onClick={() => setRemoving(null)}>Keep</Button>
            <Button type="button" size="sm" variant="destructive" className="h-9 gap-1.5 rounded-full" disabled={removing === 'busy'} onClick={remove}>
              {removing === 'busy' ? <Loader2 className="animate-spin" /> : <Trash2 />}Delete
            </Button>
          </>
          : <>
            <Button type="button" size="sm" className="h-9 gap-1.5 rounded-full" onClick={onEdit}><Pencil />Edit</Button>
            <Button type="button" size="sm" variant="outline" className="h-9 gap-1.5 rounded-full" onClick={onCopy}><Copy />Copy</Button>
            {error && <p role="alert" className="min-w-0 flex-1 truncate text-[12px] text-red-600 dark:text-red-400">{error}</p>}
            <Button type="button" size="sm" variant="ghost" className="ml-auto h-9 gap-1.5 rounded-full text-red-600 hover:text-red-600 dark:text-red-400 dark:hover:text-red-400" onClick={() => setRemoving('asked')}><Trash2 />Delete</Button>
          </>}
      </div>
    )}
  </div>
}

/**
 * The form over the whole screen: an input per column by its type. A cell that is a formula shows its result and
 * isn't asked for, and a new row gets the formulas of the row above it. A column the form fills in itself (`AUTO`)
 * isn't shown, and one with tests (`GridField.when`) is asked for only while what is entered passes them, as
 * AppSheet's Show_If does (https://support.google.com/appsheet/answer/10106435).
 */
function RowForm({ columns, chosen, who, written, results, shown, row, from, onSave }: {
  columns: readonly GridColumn[]
  /** What the person chose for each column, by its header. */
  chosen: Readonly<Record<string, GridField>>
  /** The signed-in person's name, for a column of who added or changed a row. */
  who: string
  written: readonly (readonly GridCell[])[]
  results: readonly (readonly GridCell[])[]
  shown: readonly (readonly string[])[]
  /** The row being changed, or null for a new one. */
  row: number | null
  /** The row the form starts from, or null for an empty form. */
  from: number | null
  onSave: (cells: RowCells) => Promise<void>
}) {
  const id = useId()
  // A new row is filled down from the last one, so it is calculated where that row is.
  const model = row ?? written.length - 1
  const calculated = (c: number) => model > 0 && isFormula(written[model]?.[c])
  const [fields, setFields] = useState(() => columns.map((column, c) => entered(column, from === null ? null : written[from]?.[c])))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (c: number, field: string | boolean) => setFields((all) => all.map((each, index) => (index === c ? field : each)))

  /** A field as the cell its column keeps: a number where the column's cells are numbers, text where they are text. */
  const cell = (column: GridColumn, c: number): GridCell | undefined => {
    if (calculated(c)) return undefined
    const auto = AUTO[column.type]
    if (auto === 'new' && row !== null) return undefined
    if (auto) return column.type === 'autoid' ? nextId(written.slice(1).map((each) => each[c])) : column.type.endsWith('by') ? who || null : new Date().toLocaleString('sv').slice(0, 16)
    const field = fields[c]
    if (typeof field === 'boolean') return field
    const typed = (field ?? '').trim()
    if (!typed) return null
    const kept = results.slice(1).map((each) => each[c]).find((value) => value !== null && value !== undefined && value !== '')
    switch (column.type) {
      case 'number':
      case 'price':
      case 'rating':
        return Number.isFinite(Number(typed)) ? Number(typed) : null
      case 'duration':
        return durationDays(typed)
      case 'percent':
        return Number.isFinite(Number(typed)) ? Number(typed) / 100 : null
      case 'date':
      case 'datetime':
      case 'time':
        if (typeof kept === 'number') return temporalSerial(column.type, typed)
        return typeof kept === 'string' && kept.includes(' ') ? typed.replace('T', ' ') : typed
      case 'text':
        // A number typed into a column of text is a number, as in a spreadsheet, unless the column keeps numbers as text.
        return NUMBER.test(typed) && !written.some((each, r) => r > 0 && typeof each[c] === 'string' && NUMBER.test(each[c])) ? Number(typed) : typed
      default:
        return typed
    }
  }

  const asked = (column: GridColumn) => {
    const when = chosen[column.name]?.when
    return !when || rowMatches(when, columns, (c) => {
      const tested = columns[c]
      return tested && cell(tested, c)
    }, (c) => String(fields[c] ?? ''))
  }

  const save = (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    onSave(columns.map(cell)).catch(() => {
      setBusy(false)
      setError('The row could not be saved.')
    })
  }

  return <form role="dialog" aria-modal="true" aria-label={row === null ? 'New row' : 'Edit row'} className={STEP} onSubmit={save}>
    <div className={BAR}>
      <button type="button" aria-label="Cancel" className={ICON} disabled={busy} onClick={() => window.history.back()}><ArrowLeft /></button>
      <p className="min-w-0 flex-1 truncate text-sm font-semibold">{row === null ? 'New row' : 'Edit row'}</p>
      {error && <p role="alert" className="min-w-0 truncate text-[12px] text-red-600 dark:text-red-400">{error}</p>}
      <Button type="submit" size="sm" className="mr-1 h-8 gap-1.5 rounded-full" disabled={busy}>{busy && <Loader2 className="animate-spin" />}Save</Button>
    </div>
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
      {columns.map((column, c) => {
        const field = fields[c]
        const name = `${id}-${c}`
        if (AUTO[column.type] || !asked(column)) return null
        const tags = tagsOf(typeof field === 'string' ? field : '')
        return <div key={c}>
          <label htmlFor={name} className="mb-1 block text-[12px] font-medium text-muted-foreground">{column.name}{column.type === 'percent' ? ' (%)' : ''}</label>
          {calculated(c)
            ? <p id={name} className="min-h-9 rounded-md bg-surface-100 px-3 py-2 text-[14px] leading-5 text-ink-secondary dark:bg-surface-850 dark:text-ink-inverse-secondary">{row === null ? 'Calculated' : shown[row]?.[c]}</p>
            : typeof field === 'boolean'
              ? <Switch id={name} checked={field} onCheckedChange={(checked) => set(c, checked)} />
              : column.type === 'longtext'
                ? <Textarea id={name} rows={4} value={field ?? ''} onChange={(event) => set(c, event.target.value)} />
                : column.type === 'rating'
                  ? <div id={name} role="radiogroup" className="flex gap-1">
                    {STARS.map((star) => (
                      <button key={star} type="button" role="radio" aria-checked={Number(field) === star} aria-label={`${star} of 5`} className={ICON}
                        onClick={() => set(c, Number(field) === star ? '' : String(star))}>
                        <Star className={cn(Number(field) >= star && 'fill-amber-400 text-amber-400')} />
                      </button>
                    ))}
                  </div>
                  : <>
                    <Input id={name} type={INPUT[column.type] ?? 'text'} value={field ?? ''} onChange={(event) => set(c, event.target.value)}
                      {...(INPUT[column.type] === 'number' ? { step: 'any', inputMode: 'decimal' as const } : {})}
                      {...(column.type === 'duration' ? { placeholder: 'Hours:minutes' } : {})}
                      {...(column.type !== 'tags' && column.options.length > 0 ? { list: `${name}-options`, autoComplete: 'off' } : {})} />
                    {column.type === 'tags'
                      ? <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {column.options.map((tag) => (
                          <Chip key={tag} pressed={tags.includes(tag)} label={tag}
                            onClick={() => set(c, (tags.includes(tag) ? tags.filter((each) => each !== tag) : [...tags, tag]).join(', '))} />
                        ))}
                      </div>
                      : column.options.length > 0 && <datalist id={`${name}-options`}>{column.options.map((option) => <option key={option} value={option} />)}</datalist>}
                    {column.type === 'latlong' && 'geolocation' in navigator && (
                      <Button type="button" size="sm" variant="outline" className={cn(PILL, 'mt-1.5')}
                        onClick={() => navigator.geolocation.getCurrentPosition(({ coords }) => set(c, `${coords.latitude}, ${coords.longitude}`))}>
                        <LocateFixed />Use my location
                      </Button>
                    )}
                    {column.type === 'person' && navigator.contacts && (
                      <Button type="button" size="sm" variant="outline" className={cn(PILL, 'mt-1.5')}
                        onClick={() => void navigator.contacts?.select(['name', 'tel', 'email']).then(([picked]) => {
                          const contact = picked?.tel?.[0] ?? picked?.email?.[0]
                          if (picked) set(c, `${picked.name?.[0] ?? ''}${contact ? ` <${contact}>` : ''}`.trim())
                        })}>
                        <Contact />Pick a contact
                      </Button>
                    )}
                  </>}
        </div>
      })}
    </div>
  </form>
}
