/**
 * A sheet's rows as an app, after AppSheet's views (https://support.google.com/appsheet/answer/10106772): a card per
 * row or another of the views the sheet's data gives it (`GridViews`), a row with its previous and next, and a form
 * that adds a row or changes one. A column's type (`gridColumns`) decides how a cell shows, what a tap on it starts
 * (a call, a text, an email, its link, its place on a map, as AppSheet's external actions do:
 * https://support.google.com/appsheet/answer/10107706) and which input the form gives it. A row also has the sheet's
 * buttons (`GridAction`), Ask Oubli, which opens Oubli with the row attached, and Make an issue; the same buttons work on
 * every row picked at once.
 */
import { useEffect, useId, useMemo, useRef, useState, type SubmitEvent, type ReactNode, type RefObject } from 'react'
import type { IWorkbookData } from '@univerjs/core'
import {
  ArrowLeft, CalendarPlus, ChevronDown, ChevronLeft, ChevronRight, Contact, Copy, ExternalLink, FileText, ListChecks, Loader2, LocateFixed, Mail, MapPin, MessageSquare, Pencil, Phone, Plus, Search,
  SlidersHorizontal, Sparkles, Star, Table2, Trash2, Upload, X, Zap,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useAgentUi } from '@/context/AgentUiContext'
import { useTabPane } from '@/context/TabPaneContext'
import {
  GRID_TEMPLATES, cellChanges, cellDay, csvRows, dayNumber, durationDays, durationText, fold, gridColumns, isChoice, isDay, isFormula, isYesNo, labelColumn, movedDay, nextId, personOf, pushed, rowEvent, rowMatches,
  rowTones, rowViews, sheetStats, tagsOf, temporalSerial, temporalText,
  type CellChange, type CellTone, type ColumnType, type Grid, type GridAction, type GridCell, type GridChart, type GridColumn, type GridDisplaySheet, type GridField,
  type GridSheet, type RowView,
} from '@/lib/grid'
import { saveFile } from '@/lib/project-documents'
import type { PromptAttachment } from '@/lib/prompt-attachments'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/authStore'
import { useProjectsStore } from '@/stores/projectsStore'
import { ActionForm, BotForm, FieldForm, RuleForm, SheetFilters, SliceForm } from './GridFilters'
import {
  BAR, Board, Calendar, Cell, Charts, Chip, Gallery, GroupHead, ICON, Places, ROW_VIEWS, RowCard, STARS, STEP, Stats, Timeline, Workload, toneClass,
  type RowGroup, type SheetRows,
} from './GridViews'

declare global {
  /** The Contact Picker API (https://developer.mozilla.org/en-US/docs/Web/API/Contact_Picker_API), where a phone has it. */
  interface Navigator {
    contacts?: { select: (properties: string[]) => Promise<{ name?: string[]; tel?: string[]; email?: string[] }[]> }
  }
}

/** What an open spreadsheet holds: its grid, each cell's value and what each shows by sheet, and the sheet in view. */
export interface GridRowsValue { grid: Grid; values: GridCell[][][]; display: GridDisplaySheet[]; active: number; workbook: IWorkbookData }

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
const CARDS = 'grid auto-rows-min gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'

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

export function GridRows({ value, view, editable, leave, onShow, onWrite, onSheet, onGrid }: {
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
  /** Open the spreadsheet again with `sheet` in place of the one in view: a sheet with no rows starts from a ready one or a file. */
  onGrid: (sheet: GridSheet) => void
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
  // The column picked here to group the rows by, which a sheet that can be changed keeps (`group`), and the groups folded away.
  const [grouped, setGrouped] = useState<{ sheet: string; by: string } | null>(null)
  const [folded, setFolded] = useState<readonly string[]>([])
  // A row a report found, to open once its sheet is the one in view.
  const [wanted, setWanted] = useState<{ sheet: number; row: number } | null>(null)

  // A row and the form are steps in the tab's history, as the open spreadsheet is, so Back leaves them first.
  const { isSplitPane } = useTabPane()
  const [steps, setSteps] = useState<Step[]>([])
  const step = steps.at(-1)
  const enter = (next: Step) => {
    if (!isSplitPane) window.history.pushState(null, '')
    setSteps((all) => [...all, next])
  }
  const stepBack = () => {
    if (isSplitPane) setSteps((all) => all.slice(0, -1))
    else window.history.back()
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
  useEffect(() => {
    if (wanted?.sheet !== value.active) return
    setWanted(null)
    enter({ kind: 'row', row: wanted.row })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- opened once the row's sheet is in view
  }, [wanted, value.active])

  // The rows in groups by a column's cells, after Smartsheet's grouping (https://help.smartsheet.com/articles/2482080-group-and-summarize-data-in-reports).
  // A board is always by a column of choices, each with a group even when empty: the one picked, or the sheet's first.
  const choices = columns.filter((column) => isChoice(column.type))
  const chosen = grouped?.sheet === sheet?.name ? grouped?.by : sheet?.group
  const by = columns.findIndex((column) => column.name === (view === 'board' && !choices.some((choice) => choice.name === chosen) ? choices[0]?.name : chosen))
  const groups: RowGroup[] = by < 0 || !sheet ? [] : [...new Set([...(view === 'board' ? columns[by]?.options ?? [] : []), ...rows.map((r) => text(r, by))])].map((key) => {
    const theirs = rows.filter((r) => text(r, by) === key)
    return { key, name: columns[by]?.type === 'person' ? personOf(key).name : key, rows: theirs, stats: sheetStats(sheet, columns, theirs, sheetRows.value, today) }
  })
  const group = (name: string) => {
    setGrouped({ sheet: sheet?.name ?? '', by: name })
    if (!open || !sheet) return
    const { group: _, ...rest } = sheet
    onSheet(name ? { ...rest, group: name } : rest)
  }
  const build = (charts: GridChart[]) => {
    if (!sheet) return
    const { charts: _, ...rest } = sheet
    onSheet(charts.length > 0 ? { ...rest, charts } : rest)
  }
  // The rows tucked under another (its name in their parent cell), after Smartsheet's hierarchy
  // (https://help.smartsheet.com/articles/504734-hierarchy-indenting-outdenting-rows); rows that name each other in a ring stay level.
  const parent = columns.findIndex((column) => column.type === 'parent')
  const named = new Map(parent < 0 ? [] : rows.map((r) => [title(r), r]))
  const above = (r: number) => [named.get(text(r, parent))].find((over) => over !== r)
  const ringed = (r: number) => {
    let over = above(r)
    for (const _ of rows) {
      if (over === undefined || over === r) break
      over = above(over)
    }
    return over !== undefined
  }
  const under = new Map<number, number[]>()
  const level = rows.filter((r) => {
    const over = ringed(r) ? undefined : above(r)
    if (over !== undefined) under.set(over, [...(under.get(over) ?? []), r])
    return over === undefined
  })

  /** The days a row runs from and to, by the sheet's first two columns of days, for its calendar event; null without a first. */
  const days = (r: number): [string, string] | null => {
    const [from, to] = columns.flatMap((column, c) => (isDay(column.type) ? [cellDay(results?.[r]?.[c])] : []))
    return from ? [from, to && to > from ? to : from] : null
  }
  /** A row as Oubli and an issue read it: a line per cell. */
  const lines = (r: number) => columns.flatMap((column, c) => (text(r, c) ? [`${column.name}: ${text(r, c)}`] : [])).join('\n')
  /** A row as a card in Oubli's composer, as Ask Oubli on a selection attaches one (`sendToAgentPanel`). */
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
    if (action.move && top.current?.kind === 'row') stepBack()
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
    if (!(field.type === 'ref' ? field.sheet === sheet?.name : (field.type === 'parent' || field.type === 'after') && other === sheet)) return []
    const theirs = gridColumns(other, value.values[s])
    const at = theirs.findIndex((column) => column.name === name)
    const cells = value.display[s]?.rows ?? []
    const found = cells.flatMap((row, index) => (index > 0 && row[at] === title(r) ? [index] : []))
    return found.length === 0 ? [] : [
      <section key={`${s} ${name}`} className="border-b border-surface-200 px-4 py-3 dark:border-surface-800">
        <h3 className="mb-2 text-[12px] leading-5 text-muted-foreground">{field.type === 'parent' ? 'Under this row' : field.type === 'after' ? 'Starts after this row' : other.name} · {found.length}</h3>
        <Stats stats={sheetStats(other, theirs, found, (row, c) => value.values[s]?.[row]?.[c], today)} />
        <ul className="space-y-1 text-[14px] leading-5">{found.map((index) => <li key={index} className="truncate">{cells[index]?.[labelColumn(theirs)]}</li>)}</ul>
      </section>,
    ]
  }))
  // A row turns to the one before or after it among those the view shows.
  const order = (row: number) => (rows.includes(row) ? rows : all)

  /** Move a row on the timeline by whole days; the rows that start after it make room (`pushed`). A formula keeps its cell. */
  const move = (r: number, days: number) => {
    const [from = -1, to = -1] = columns.flatMap((column, c) => (isDay(column.type) ? [c] : []))
    const after = columns.findIndex((column) => column.type === 'after')
    const tasks = all.flatMap((row) => {
      const was = dayNumber(results?.[row]?.[from])
      const start = (was ?? 0) + (row === r ? days : 0)
      return was === null ? [] : [{ row, was, name: title(row), start, end: start + Math.max(0, (dayNumber(results?.[row]?.[to]) ?? was) - was), after: after < 0 ? '' : text(row, after) }]
    })
    pushed(tasks).filter((task) => task.start !== task.was).reduce((done, task) => done.then(() => onWrite(task.row, columns.map((_, c) => (
      (c === from || c === to) && !isFormula(written[task.row]?.[c]) ? movedDay(results?.[task.row]?.[c], task.start - task.was) : undefined
    )))), Promise.resolve()).catch(failed)
  }
  const line = (column: GridColumn, shown: string, held: GridCell | undefined, tint?: string) => (
    <><span className="shrink-0 text-muted-foreground">{column.name}</span><span className={cn('min-w-0 truncate', tint)}><Cell column={column} text={shown} value={held} /></span></>
  )
  const card = (r: number) => (
    <RowCard title={title(r)} tone={tone(r, label)} picture={image < 0 ? undefined : text(r, image)} picked={picking?.includes(r)} onOpen={() => show(r)}
      lines={summary.flatMap((c) => {
        const column = columns[c]
        return column && c !== by && text(r, c) ? [line(column, text(r, c), results?.[r]?.[c], tone(r, c))] : []
      })} />
  )
  /** A group's line, which a tap folds away and brings back. */
  const head = (key: string, each: Omit<RowGroup, 'key'>) => (
    <button type="button" aria-expanded={!folded.includes(key)} className="block w-full text-left"
      onClick={() => setFolded(folded.includes(key) ? folded.filter((one) => one !== key) : [...folded, key])}>
      <GroupHead group={each}><ChevronDown className={cn('size-4 shrink-0 text-muted-foreground transition-transform duration-150', folded.includes(key) && '-rotate-90')} /></GroupHead>
    </button>
  )
  /** Rows as cards, each with the rows under it tucked beneath and added up. */
  const outline = (list: readonly number[]): ReactNode => <ul aria-label={sheet?.name} className={CARDS}>
    {list.map((r) => {
      const theirs = under.get(r)
      return <li key={r} className={cn('min-w-0', theirs && 'col-span-full')}>
        {theirs && sheet ? <>
          <div className="sm:max-w-sm">{card(r)}</div>
          <div className="ml-3 mt-2 space-y-2 border-l border-surface-200 pl-3 dark:border-surface-800">
            {head(`under ${r}`, { name: `Under ${title(r)}`, rows: theirs, stats: sheetStats(sheet, columns, theirs, sheetRows.value, today) })}
            {!folded.includes(`under ${r}`) && outline(theirs)}
          </div>
        </> : card(r)}
      </li>
    })}
  </ul>

  const body = (each: RowView): ReactNode => {
    switch (each) {
      case 'cards':
        return by < 0 ? outline(level) : <div className="space-y-4">
          {groups.map((one) => (
            <section key={one.key} className="space-y-2">
              {head(`group ${one.key}`, one)}
              {!folded.includes(`group ${one.key}`) && <ul aria-label={one.key || 'None'} className={CARDS}>{one.rows.map((r) => <li key={r}>{card(r)}</li>)}</ul>}
            </section>
          ))}
        </div>
      case 'board':
        return <Board groups={groups} card={card} onMove={open ? (r, to) => { onWrite(r, columns.map((_, c) => (c === by ? to || null : undefined))).catch(failed) } : undefined} />
      case 'timeline':
        return <Timeline sheet={sheetRows} onMove={open ? move : undefined} />
      case 'workload':
        return <Workload sheet={sheetRows} />
      case 'chart':
        return <Charts sheet={sheetRows} built={sheet?.charts} onBuilt={open ? build : undefined} />
      case 'calendar':
        return <Calendar sheet={sheetRows} />
      case 'map':
        return <Places sheet={sheetRows} />
      case 'gallery':
        return <Gallery sheet={sheetRows} />
      case 'dashboard':
        return <div className="space-y-6">
          {rowViews(columns).filter((part) => part !== 'cards' && part !== 'board' && part !== 'dashboard').map((part) => (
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
      {search === null && count > 0 && (view === 'cards' || view === 'board') && (
        <select aria-label="Group rows by" value={columns[by]?.name ?? ''} onChange={(event) => group(event.target.value)}
          className="h-8 max-w-32 shrink-0 truncate rounded-full bg-transparent px-1 text-[12.5px] font-medium text-ink-secondary outline-none dark:text-ink-inverse-secondary">
          {view === 'cards' && <option value="">No groups</option>}
          {(view === 'board' ? choices : columns).map((column) => <option key={column.name} value={column.name}>By {column.name}</option>)}
        </select>
      )}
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
    {slice?.all
      // A slice of every sheet is a report: each sheet's rows that pass its tests, under the sheet's name.
      ? <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
        {value.grid.sheets.map((other, s) => {
          const theirs = gridColumns(other, value.values[s], value.grid.sheets)
          const known = labelColumn(theirs)
          const cells = value.display[s]?.rows ?? []
          const held = (r: number, c: number) => value.values[s]?.[r]?.[c]
          const found = cells.flatMap((row, r) => (r > 0 && rowMatches(slice.where, theirs, (c) => held(r, c), (c) => row[c] ?? '') ? [r] : []))
          return found.length > 0 && <section key={other.name} className="space-y-2">
            <GroupHead group={{ name: other.name, rows: found, stats: sheetStats(other, theirs, found, held, today) }} />
            <ul aria-label={other.name} className={CARDS}>
              {found.map((r) => <li key={r}>
                <RowCard title={cells[r]?.[known] || `Row ${r}`} onOpen={() => { setWanted({ sheet: s, row: r }); if (s !== value.active) onShow(s) }}
                  lines={theirs.flatMap((column, c) => (c !== known && cells[r]?.[c] ? [line(column, cells[r]?.[c] ?? '', held(r, c))] : [])).slice(0, 3)} />
              </li>)}
            </ul>
          </section>
        })}
      </div>
      : rows.length > 0
      ? <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">{stats.length > 0 && <Stats stats={stats} />}{body(view)}</div>
      : <div className="min-h-0 flex-1 overflow-y-auto px-4 py-10 text-center text-[13px] text-muted-foreground">
        {count > 0 ? 'No rows match.' : !open ? (columns.length > 0 ? 'This sheet has no rows yet.' : 'This sheet is empty.') : <>
          <p className="font-display text-2xl font-medium tracking-tight text-ink dark:text-ink-inverse">Start with a ready sheet</p>
          <p className="mt-1.5">Or bring in a file, add a row, or ask Oubli to build it.</p>
        </>}
        {count === 0 && open && (
          <div className="mx-auto mt-6 grid max-w-2xl grid-cols-1 gap-2 text-left min-[420px]:grid-cols-2 sm:grid-cols-3">
            {GRID_TEMPLATES.map((each) => (
              <button key={each.sheet.name} type="button" onClick={() => onGrid(each.sheet)}
                className="flex items-start gap-2.5 rounded-xl border border-surface-200 p-3 text-left transition-colors duration-150 hover:border-blurple-600 hover:bg-blurple-50/50 dark:border-surface-800 dark:hover:border-blurple-400/40 dark:hover:bg-blurple-400/5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-blurple-50 text-blurple-600 dark:bg-blurple-400/10 dark:text-blurple-300"><Table2 className="size-4" /></span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold text-ink dark:text-ink-inverse">{each.sheet.name}</span>
                  <span className="mt-0.5 block text-[12px] leading-4">{each.about}</span>
                </span>
              </button>
            ))}
            <label className="col-span-full flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-surface-300 text-[13px] font-medium text-ink-secondary transition-colors duration-150 hover:border-blurple-600 hover:text-blurple-700 dark:border-surface-700 dark:text-ink-inverse-secondary dark:hover:text-blurple-300">
              <Upload className="size-4" />Bring in a CSV file
              <input type="file" hidden accept=".csv,.tsv,.txt" onChange={(event) => {
                const file = event.target.files?.[0]
                file?.text().then((text) => onGrid({ name: file.name.replace(/\.[^.]+$/, ''), rows: csvRows(text) }), failed)
              }} />
            </label>
          </div>
        )}
      </div>}
    {step?.kind === 'row' && (
      <Row key={step.row} columns={columns} title={title(step.row)} picture={image < 0 ? '' : text(step.row, image)} text={(c) => text(step.row, c)}
        value={(c) => results?.[step.row]?.[c]}
        changes={(c) => cellChanges(value.workbook, sheet?.name ?? '', step.row, c)}
        tone={(c) => tone(step.row, c)} order={order(step.row)} row={step.row} editable={open} onTurn={(row) => turn({ kind: 'row', row })}
        linked={linked(step.row)}
        buttons={<>
          {buttons.map((action, index) => (
            <Button key={index} type="button" size="sm" variant="outline" className={PILL} disabled={!open && !!(action.set || action.to)}
              onClick={() => { run(action, step.row).catch(failed) }}><Zap />{action.name}</Button>
          ))}
          <Button type="button" size="sm" variant="outline" className={PILL} onClick={() => sendToAgentPanel('', [attached(step.row)])}><Sparkles />Ask Oubli</Button>
          <Button type="button" size="sm" variant="outline" className={PILL}
            onClick={() => sendToAgentPanel('Write the document this row calls for (an invoice, a quote or a letter) as a new page in my Documents, and give me its link.', [attached(step.row)])}>
            <FileText />Make a document
          </Button>
          {days(step.row) && (
            <Button type="button" size="sm" variant="outline" className={PILL}
              onClick={() => saveFile(`${title(step.row)}.ics`, new Blob([rowEvent(title(step.row), lines(step.row), ...(days(step.row) ?? ['', '']))], { type: 'text/calendar' }))}>
              <CalendarPlus />Add to calendar
            </Button>
          )}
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
        onBack={stepBack}
        onRemove={async () => {
          await onWrite(step.row, null)
          if (top.current === step) stepBack()
        }} />
    )}
    {step?.kind === 'form' && (
      <RowForm columns={columns} chosen={sheet?.fields ?? {}} who={who} written={written} results={results ?? []} shown={shown} row={step.row} from={step.from}
        onCancel={stepBack}
        onSave={async (cells) => {
          // A changed row is the step under the form. A new row goes under the last one, filled down from it (a
          // sheet's first row of data is typed in whole), and takes the form's place.
          if (step.row !== null) {
            await onWrite(step.row, cells)
            if (top.current === step) stepBack()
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
        onChange={onSheet} onBack={stepBack} />
    )}
    {step?.kind === 'action' && sheet && (
      <ActionForm columns={columns} sheets={value.grid.sheets.flatMap((each) => (each === sheet ? [] : [each.name]))} actions={buttons} index={step.index} onCancel={stepBack} onSave={(made) => {
        const old = step.index === null ? undefined : buttons[step.index]
        onSheet({ ...sheet, actions: old ? buttons.map((one) => (one === old ? made : one)) : [...buttons, made] })
        stepBack()
      }} />
    )}
    {step?.kind === 'field' && sheet && (
      <FieldForm columns={columns} fields={sheet.fields ?? {}} index={step.index} onCancel={stepBack} onSave={(fields) => {
        onSheet({ ...sheet, fields })
        stepBack()
      }} />
    )}
    {step?.kind === 'slice' && sheet && (
      <SliceForm columns={columns} slices={slices} index={step.index} onCancel={stepBack} onSave={(made) => {
        const old = step.index === null ? undefined : slices[step.index]
        onSheet({ ...sheet, slices: old ? slices.map((each) => (each === old ? made : each)) : [...slices, made] })
        // The rows show the slice just made, or keep showing the one just changed.
        if (!old || picked === old.name) setPicked(made.name)
        stepBack()
      }} />
    )}
    {step?.kind === 'rule' && sheet && (
      <RuleForm columns={columns} rules={rules} index={step.index} onCancel={stepBack} onSave={(made) => {
        const old = step.index === null ? undefined : rules[step.index]
        onSheet({ ...sheet, rules: old ? rules.map((each) => (each === old ? made : each)) : [...rules, made] })
        stepBack()
      }} />
    )}
    {step?.kind === 'bot' && sheet && (
      <BotForm slices={slices} bots={bots} index={step.index} onCancel={stepBack} onSave={(made) => {
        const old = step.index === null ? undefined : bots[step.index]
        onSheet({ ...sheet, bots: old ? bots.map((each) => (each === old ? made : each)) : [...bots, made] })
        stepBack()
      }} />
    )}
  </>
}

/** One row over the whole screen: every cell with what a tap on it starts, the rows before and after it, and what can be done to it. */
/** A change as the person reads it: "Was 900 · Dec 12, 2026, 2:10 AM · Ana". */
const said = ({ was, by, at }: CellChange) =>
  `Was ${was === null ? 'empty' : was === true ? 'yes' : was === false ? 'no' : was} · ${new Date(at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}${by && ` · ${by}`}`

function Row({ columns, title, picture, text, value, changes, tone, order, row, editable, buttons, linked, onTurn, onEdit, onCopy, onBack, onRemove }: {
  columns: readonly GridColumn[]
  title: string
  picture: string
  text: (column: number) => string
  value: (column: number) => GridCell | undefined
  /** What a cell held before, who changed it and when, the last change first. */
  changes: (column: number) => readonly CellChange[]
  /** The classes a cell takes from the sheet's color rules. */
  tone: (column: number) => string | undefined
  /** The rows it turns through, in order. */
  order: readonly number[]
  row: number
  editable: boolean
  /** What one tap does with the row: the sheet's buttons, Ask Oubli and Make an issue. */
  buttons: ReactNode
  /** The rows of other sheets that name this one. */
  linked: ReactNode
  onTurn: (row: number) => void
  onEdit: () => void
  onCopy: () => void
  onBack: () => void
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
      <button type="button" aria-label="Back" className={ICON} onClick={onBack}><ArrowLeft /></button>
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
          const [last, ...earlier] = changes(c)
          return <div key={c} className="flex items-center gap-1 border-b border-surface-200 py-2 pl-4 pr-2 dark:border-surface-800">
            <div className="min-w-0 flex-1">
              <dt className="text-[12px] leading-5 text-muted-foreground">{column.name}</dt>
              <dd className={cn('min-h-5 whitespace-pre-wrap break-words text-[14px] leading-5', tone(c))}>
                <Cell column={column} text={shown} value={value(c)} />
              </dd>
              {last && (
                <details className="mt-1 text-[12px] leading-5 text-muted-foreground">
                  <summary className={earlier.length > 0 ? 'cursor-pointer' : 'list-none'}>{said(last)}</summary>
                  {earlier.map((each) => <p key={each.at} className="pl-3.5 text-[12px] leading-5">{said(each)}</p>)}
                </details>
              )}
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
function RowForm({ columns, chosen, who, written, results, shown, row, from, onCancel, onSave }: {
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
  onCancel: () => void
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

  const save = (event: SubmitEvent) => {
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
      <button type="button" aria-label="Cancel" className={ICON} disabled={busy} onClick={onCancel}><ArrowLeft /></button>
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
