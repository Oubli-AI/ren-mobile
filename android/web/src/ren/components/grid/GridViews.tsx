/**
 * A sheet's rows in AppSheet's views beside its cards (https://support.google.com/appsheet/answer/10106772): a chart
 * of each column of choices or numbers, the rows on a calendar by their date, their places on a map and their
 * pictures in a gallery; and in Smartsheet's (https://help.smartsheet.com/articles/2483459-sheet-settings-table-board-and-timeline-view):
 * a board, a timeline and who has how much. Each draws the rows of the sheet in view and opens a row where one is
 * tapped; `GridRows` shows one at a time, or all of them as a dashboard.
 */
import { useState, type ReactNode } from 'react'
import { Bar, BarChart, LabelList, Line, LineChart, Pie, PieChart, XAxis, YAxis } from 'recharts'
import {
  CalendarDays, ChartColumn, ChartGantt, ChevronLeft, ChevronRight, Circle, CircleCheck, Flag, ImageOff, Images, LayoutDashboard, LayoutList,
  Map as MapIcon, MapPin, Plus, SquareKanban, Star, Users, X, type LucideIcon,
} from 'lucide-react'
import { EMBED_ALLOW, EMBED_SANDBOX } from '@/components/board/task-detail/editor/extensions/blocks/EmbedBlock'
import { ChartCard } from '@/components/projects/dashboard/ChartFrame'
import { AXIS, CHART_HEIGHT, CHART_MARGIN, VIZ_VARS, formatNumber, plural } from '@/components/projects/dashboard/viz'
import { mapsEmbed } from '@/lib/editor-blocks'
import {
  CHART_KINDS, RULE_COLORS, cellDay, criticalChain, dayNumber, durationText, fold, isChoice, isDay, personOf, tagsOf,
  type CellTone, type GridCell, type GridChart, type GridColumn, type GridStat, type RowView, type RuleColor,
} from '@/lib/grid'
import { cn } from '@/lib/utils'

/** The rows of the sheet in view, as a view draws them. */
export interface SheetRows {
  columns: readonly GridColumn[]
  /** The column a row is known by. */
  label: number
  /** Each row of data by its place in the sheet, 1 being the row under the header. */
  rows: readonly number[]
  /** A cell's value: a formula's result. */
  value: (row: number, column: number) => GridCell | undefined
  /** What a cell shows. */
  text: (row: number, column: number) => string
  /** What a row is known by. */
  title: (row: number) => string
  /** The classes a cell takes from the sheet's color rules. */
  tone: (row: number, column: number) => string | undefined
  /** Open a row over the view. */
  open: (row: number) => void
}

export const ROW_VIEWS: Record<RowView, { label: string; icon: LucideIcon }> = {
  cards: { label: 'Cards', icon: LayoutList },
  board: { label: 'Board', icon: SquareKanban },
  timeline: { label: 'Timeline', icon: ChartGantt },
  workload: { label: 'Workload', icon: Users },
  chart: { label: 'Chart', icon: ChartColumn },
  calendar: { label: 'Calendar', icon: CalendarDays },
  map: { label: 'Map', icon: MapIcon },
  gallery: { label: 'Gallery', icon: Images },
  dashboard: { label: 'Dashboard', icon: LayoutDashboard },
}

/** A color rule's color as text, in Light and Dark. */
export const TONES: Record<RuleColor, string> = {
  red: 'text-red-600 dark:text-red-400',
  yellow: 'text-yellow-600 dark:text-yellow-400',
  green: 'text-green-600 dark:text-green-400',
  blue: 'text-blue-600 dark:text-blue-400',
  purple: 'text-blurple-600 dark:text-blurple-400',
  gray: 'text-ink-muted dark:text-ink-inverse-muted',
}

/** The classes the color rules give a cell. */
export const toneClass = (tone: CellTone | null): string | undefined => (tone ? cn(TONES[tone.color], tone.bold && 'font-bold') : undefined)

/** A step over the open spreadsheet (a row, a form) and its bar. */
export const STEP = 'absolute inset-0 z-10 flex flex-col bg-surface-0 font-sans text-ink dark:bg-surface-900 dark:text-ink-inverse'
export const BAR = 'flex h-12 shrink-0 items-center gap-1 border-b border-surface-200 px-2 dark:border-surface-800'
export const CARD = 'rounded-2xl border border-surface-200 bg-surface-0 transition duration-150 hover:border-surface-300 hover:shadow-soft dark:border-surface-800 dark:bg-surface-850 dark:hover:border-surface-700 dark:hover:shadow-none'
export const ICON = 'flex size-9 shrink-0 items-center justify-center rounded-lg text-ink-secondary transition-colors duration-150 hover:bg-surface-100 hover:text-ink disabled:pointer-events-none disabled:opacity-40 dark:text-ink-inverse-secondary dark:hover:bg-surface-850 dark:hover:text-ink-inverse [&_svg]:size-4'
const LINE = 'flex items-center justify-between gap-3 truncate text-[12.5px] leading-5 text-ink-secondary dark:text-ink-inverse-secondary'
const TITLE = 'block truncate text-[15px] font-semibold tracking-tight text-ink dark:text-ink-inverse'

/** A choice's chip, colored by the choice's place among its column's. */
const CHIPS = [
  'bg-blurple-100 text-blurple-700 dark:bg-blurple-400/15 dark:text-blurple-300', 'bg-green-100 text-green-700 dark:bg-green-400/15 dark:text-green-300',
  'bg-sky-100 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300', 'bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
  'bg-pink-100 text-pink-700 dark:bg-pink-400/15 dark:text-pink-300', 'bg-teal-100 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300',
]

const OFF = 'text-ink-ghost dark:text-surface-600'
export const STARS = [1, 2, 3, 4, 5]

/**
 * A cell as its column's type shows it: a choice or a tag as a chip, a status as a light, yes or no as a tick, a flag,
 * a rating as stars, a share as a bar, a color as a swatch, a person by name, a picture small, the rest as its text.
 */
export function Cell({ column, text, value }: { column: GridColumn; text: string; value: GridCell | undefined }) {
  if (!text) return null
  const chip = (choice: string) => (
    <span key={choice} className={cn('inline-block max-w-full truncate rounded-full px-2 py-px text-[12px] font-medium', CHIPS.at(column.options.indexOf(choice) % CHIPS.length))}>{choice}</span>
  )
  switch (column.type) {
    case 'enum':
      return chip(text)
    case 'tags':
      return <span className="inline-flex max-w-full flex-wrap gap-1">{tagsOf(text).map(chip)}</span>
    case 'status': {
      // A status that names a color shows in it, as Smartsheet's red, yellow and green lights do; another takes its place's.
      const color = RULE_COLORS.find((each) => each === fold(text)) ?? RULE_COLORS.at(column.options.indexOf(text) % RULE_COLORS.length)
      return <span className="inline-flex items-center gap-1.5"><span aria-hidden className={cn('size-2.5 shrink-0 rounded-full bg-current', color && TONES[color])} />{text}</span>
    }
    case 'yesno':
      return value === true
        ? <CircleCheck aria-label="Yes" className="inline size-[18px] text-green-600 dark:text-green-400" />
        : <Circle aria-label="No" className={cn('inline size-[18px]', OFF)} />
    case 'flag':
      return <Flag aria-label={value === true ? 'Flagged' : 'Not flagged'} className={cn('inline size-[18px]', value === true ? 'fill-red-500 text-red-500' : OFF)} />
    case 'rating':
      return <span role="img" aria-label={`${text} of 5`} className="inline-flex gap-0.5">
        {STARS.map((star) => <Star key={star} className={cn('size-4', Number(value) >= star ? 'fill-amber-400 text-amber-400' : OFF)} />)}
      </span>
    case 'duration':
      return typeof value === 'number' ? durationText(value) : text
    case 'color':
      return <span className="inline-flex items-center gap-1.5"><span aria-hidden className="size-4 shrink-0 rounded-full border border-surface-200 dark:border-surface-700" style={{ background: text }} />{text}</span>
    case 'person': {
      const { name } = personOf(text)
      return <span className="inline-flex max-w-full items-center gap-1.5">
        <span aria-hidden className="flex size-5 shrink-0 items-center justify-center rounded-full bg-blurple-100 text-[10px] font-bold text-blurple-700 dark:bg-blurple-400/15 dark:text-blurple-300">{name.charAt(0).toUpperCase()}</span>
        <span className="truncate">{name}</span>
      </span>
    }
    case 'percent':
      return <span className="inline-flex items-center gap-2 tabular-nums">
        {typeof value === 'number' && <span aria-hidden className="h-1.5 w-14 overflow-hidden rounded-full bg-surface-200 dark:bg-surface-700">
          <span className="block h-full rounded-full bg-blurple-600 dark:bg-blurple-400" style={{ width: `${Math.min(1, Math.max(0, value)) * 100}%` }} />
        </span>}
        {text}
      </span>
    case 'image':
      return <img src={text} alt="" loading="lazy" className="inline size-7 rounded-md object-cover" />
    default:
      return text
  }
}

/** A choice that is on or off. */
export function Chip({ pressed, label, onClick }: { pressed: boolean; label: string; onClick: () => void }) {
  return <button type="button" aria-pressed={pressed} onClick={onClick}
    className={cn('h-8 rounded-full border px-3 text-[12.5px] font-medium transition-colors duration-150',
      pressed
        ? 'border-blurple-600 bg-blurple-600 text-white dark:border-blurple-400 dark:bg-blurple-400 dark:text-ink'
        : 'border-surface-200 hover:border-surface-300 dark:border-surface-800 dark:hover:border-surface-700')}>
    {label}
  </button>
}

/** A row as a card: its picture as a cover, what it is known by (in `tone`, from a color rule) and a few of its cells. A tap opens it, or picks it while rows are being picked (`picked`). */
export function RowCard({ title, tone, picture, lines, picked, onOpen }: {
  title: string; tone?: string | undefined; picture?: string | undefined; lines: readonly ReactNode[]; picked?: boolean | undefined; onOpen: () => void
}) {
  return <button type="button" aria-pressed={picked} onClick={onOpen}
    className={cn(CARD, 'block w-full overflow-hidden text-left', picked && 'border-blurple-600 ring-2 ring-blurple-600 hover:border-blurple-600 dark:border-blurple-400 dark:ring-blurple-400 dark:hover:border-blurple-400')}>
    {picture && <img src={picture} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" />}
    <span className="block space-y-1 p-3.5">
      <span className={cn(TITLE, 'mb-1.5', tone)}>{title}</span>
      {lines.map((line, index) => <span key={index} className={LINE}>{line}</span>)}
    </span>
  </button>
}

/** A sheet's key numbers (`sheetStats`), side by side. */
export function Stats({ stats }: { stats: readonly GridStat[] }) {
  return <dl className="mb-3 flex gap-2 overflow-x-auto scrollbar-none">
    {stats.map((stat) => (
      <div key={stat.label} className={cn(CARD, 'min-w-32 flex-1 px-3.5 py-2.5')}>
        <dt className="whitespace-nowrap text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{stat.label}</dt>
        <dd className="font-display text-2xl font-medium tabular-nums tracking-tight">{stat.value}</dd>
      </div>
    ))}
  </dl>
}

/** The rows that share a cell (`key`) in the column they are grouped by, the `name` they go by, and their key numbers. */
export interface RowGroup { key: string; name: string; rows: readonly number[]; stats: readonly GridStat[] }

/** A group on one line: what comes before its name, its name, how many rows it has and their totals. */
export function GroupHead({ group, children }: { group: Omit<RowGroup, 'key'>; children?: ReactNode }) {
  return <div className="flex min-w-0 items-center gap-2 px-1 text-[12.5px] leading-7">
    {children}
    <span className="truncate font-semibold">{group.name || 'None'}</span>
    <span className="shrink-0 tabular-nums text-muted-foreground">{group.rows.length}</span>
    <span className="min-w-0 flex-1 truncate text-right text-muted-foreground">{group.stats.map((stat) => `${stat.label} ${stat.value}`).join(' · ')}</span>
  </div>
}

/** The groups side by side with a row's `card` in its own. Dropping a card on another group moves its row there, as Oubli's project board moves an issue (`ExecuteKanban`). */
export function Board({ groups, card, onMove }: { groups: readonly RowGroup[]; card: (row: number) => ReactNode; onMove?: ((row: number, to: string) => void) | undefined }) {
  const [over, setOver] = useState<string | null>(null)
  return <div className="flex min-h-full items-stretch gap-3 overflow-x-auto">
    {groups.map((group) => (
      <section key={group.key} aria-label={group.name || 'None'}
        onDragOver={onMove && ((event) => { event.preventDefault(); setOver(group.key) })}
        onDrop={onMove && ((event) => { setOver(null); onMove(Number(event.dataTransfer.getData('text/plain')), group.key) })}
        className={cn('flex w-64 shrink-0 flex-col gap-2 rounded-2xl bg-surface-50 p-2 dark:bg-surface-850', over === group.key && 'ring-2 ring-inset ring-blurple-600 dark:ring-blurple-400')}>
        <GroupHead group={group} />
        {group.rows.map((r) => (
          <div key={r} draggable={!!onMove} onDragStart={(event) => event.dataTransfer.setData('text/plain', String(r))} onDragEnd={() => setOver(null)}>{card(r)}</div>
        ))}
      </section>
    ))}
  </div>
}

const DAY = 86_400_000
const DAY_WIDTH = 26
const LANE = 36
const NAMES = 144
const shortDay = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })
const EMPTY = 'px-1 py-3 text-[13px] text-muted-foreground'

/**
 * The rows as bars from the sheet's first column of days to its second, a row without an end as a milestone: each
 * filled by the sheet's first share, joined to the row it starts after, and red where it is on the chain that sets
 * the finish (`criticalChain`). Dragging a bar moves its row by whole days (`onMove`).
 */
export function Timeline({ sheet, onMove }: { sheet: SheetRows; onMove?: ((row: number, days: number) => void) | undefined }) {
  const [from = -1, to = -1] = sheet.columns.flatMap((column, c) => (isDay(column.type) ? [c] : []))
  const share = sheet.columns.findIndex((column) => column.type === 'percent')
  const after = sheet.columns.findIndex((column) => column.type === 'after')
  const [drag, setDrag] = useState<{ row: number; x: number; days: number } | null>(null)
  const tasks = sheet.rows.flatMap((r) => {
    const start = dayNumber(sheet.value(r, from))
    const end = dayNumber(sheet.value(r, to))
    return start === null ? [] : [{ row: r, name: sheet.title(r), start, end: Math.max(start, end ?? start), after: after < 0 ? '' : sheet.text(r, after), point: end === null }]
  })
  if (tasks.length === 0) return <p className={EMPTY}>No rows have a start date.</p>
  const origin = Math.min(...tasks.map((task) => task.start)) - 1
  const days = Array.from({ length: Math.max(...tasks.map((task) => task.end)) - origin + 2 }, (_, index) => origin + index)
  const weeks = days.filter((day) => new Date(day * DAY).getUTCDay() === 1)
  const chain = criticalChain(tasks)
  const today = dayNumber(new Date().toLocaleDateString('en-CA')) ?? 0
  const x = (day: number) => (day - origin) * DAY_WIDTH
  const middle = (index: number) => index * LANE + LANE / 2

  return <div>
    <div className="overflow-x-auto">
      <div className="relative" style={{ width: NAMES + days.length * DAY_WIDTH }}>
        <div aria-hidden className="relative h-6 text-[11px] text-muted-foreground">
          {weeks.map((day) => <span key={day} className="absolute top-0 whitespace-nowrap" style={{ left: NAMES + x(day) }}>{shortDay.format(day * DAY)}</span>)}
        </div>
        <svg aria-hidden className="pointer-events-none absolute text-surface-300 dark:text-surface-700" style={{ left: NAMES, top: 24 }} width={days.length * DAY_WIDTH} height={tasks.length * LANE}>
          {weeks.map((day) => <line key={day} x1={x(day)} x2={x(day)} y2="100%" stroke="currentColor" strokeDasharray="2 4" />)}
          {days.includes(today) && <line x1={x(today) + DAY_WIDTH / 2} x2={x(today) + DAY_WIDTH / 2} y2="100%" className="text-blurple-600 dark:text-blurple-400" stroke="currentColor" />}
          {tasks.map((task, index) => {
            const before = tasks.findIndex((each) => each !== task && each.name === task.after)
            const first = tasks[before]
            return first && <path key={task.row} d={`M${x(first.end + 1)} ${middle(before)}h6V${middle(index)}H${x(task.start)}`} fill="none" stroke="currentColor" strokeWidth="1.5" className="text-ink-muted dark:text-ink-inverse-muted" />
          })}
        </svg>
        {tasks.map((task) => {
          const moved = drag?.row === task.row ? drag.days * DAY_WIDTH : 0
          const done = sheet.value(task.row, share)
          const critical = chain.includes(task)
          return <div key={task.row} className="flex items-center" style={{ height: LANE }}>
            <button type="button" onClick={() => sheet.open(task.row)} style={{ width: NAMES }}
              className={cn('sticky left-0 z-10 shrink-0 truncate bg-surface-0 pr-2 text-left text-[13px] font-medium dark:bg-surface-900', sheet.tone(task.row, sheet.label))}>
              {task.name}
            </button>
            <div className="relative h-full flex-1">
              <div title={`${task.name}: ${sheet.text(task.row, from)}${task.point ? '' : ` to ${sheet.text(task.row, to)}`}`}
                onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); setDrag({ row: task.row, x: event.clientX, days: 0 }) }}
                onPointerMove={(event) => { if (onMove && drag?.row === task.row) setDrag({ ...drag, days: Math.round((event.clientX - drag.x) / DAY_WIDTH) }) }}
                onPointerUp={() => {
                  setDrag(null)
                  if (drag?.days && onMove) onMove(task.row, drag.days)
                  else sheet.open(task.row)
                }}
                style={task.point ? { left: x(task.start) + moved + (DAY_WIDTH - 14) / 2 } : { left: x(task.start) + moved, width: (task.end - task.start + 1) * DAY_WIDTH }}
                className={cn('absolute cursor-pointer overflow-hidden', onMove && 'touch-none', task.point ? 'top-[11px] size-3.5 rotate-45 rounded-[2px]' : 'top-2 h-5 rounded-md',
                  critical ? 'bg-red-500' : 'bg-blurple-500')}>
                {typeof done === 'number' && !task.point && <div className="h-full bg-black/30" style={{ width: `${Math.min(1, Math.max(0, done)) * 100}%` }} />}
              </div>
            </div>
          </div>
        })}
      </div>
    </div>
    <p className="mt-2 px-1 text-[12px] text-muted-foreground">
      {[chain.length > 0 && 'Red bars set the finish date.', share >= 0 && `The dark part of a bar is its ${sheet.columns[share]?.name}.`, onMove && 'Drag a bar to move it. The rows that start after it make room.'].filter(Boolean).join(' ')}
    </p>
  </div>
}

/**
 * How many rows each person has in each week, from the sheet's first column of people and its days: darker with more,
 * and ringed where someone has the most. A tap lists that week's rows.
 */
export function Workload({ sheet }: { sheet: SheetRows }) {
  const who = sheet.columns.findIndex((column) => column.type === 'person')
  const [from = -1, to = -1] = sheet.columns.flatMap((column, c) => (isDay(column.type) ? [c] : []))
  const [picked, setPicked] = useState<{ name: string; at: number } | null>(null)
  // A week runs from Monday: 1970-01-01 was a Thursday.
  const week = (day: number) => Math.floor((day + 3) / 7)
  const load = new Map<string, Map<number, number[]>>()
  for (const r of sheet.rows) {
    const start = dayNumber(sheet.value(r, from))
    if (start === null) continue
    const name = personOf(sheet.text(r, who)).name || 'No one'
    const theirs = load.get(name) ?? new Map<number, number[]>()
    for (let at = week(start); at <= week(Math.max(start, dayNumber(sheet.value(r, to)) ?? start)); at += 1) theirs.set(at, [...(theirs.get(at) ?? []), r])
    load.set(name, theirs)
  }
  const busy = [...load.values()].flatMap((theirs) => [...theirs.keys()])
  if (busy.length === 0) return <p className={EMPTY}>No rows have a date.</p>
  const first = Math.min(...busy)
  const weeks = Array.from({ length: Math.max(...busy) - first + 1 }, (_, index) => first + index)
  const most = Math.max(...[...load.values()].flatMap((theirs) => [...theirs.values()].map((rows) => rows.length)))

  return <div className={VIZ_VARS}>
    <div className="overflow-x-auto">
      <table className="border-separate border-spacing-1 text-[12.5px]">
        <thead>
          <tr>
            <td />
            {weeks.map((at) => <th key={at} scope="col" className="whitespace-nowrap px-1 text-[11px] font-medium text-muted-foreground">{shortDay.format((at * 7 - 3) * DAY)}</th>)}
          </tr>
        </thead>
        <tbody>
          {[...load].map(([name, theirs]) => (
            <tr key={name}>
              <th scope="row" className="sticky left-0 z-10 max-w-36 truncate bg-surface-0 pr-2 text-left font-medium dark:bg-surface-900">{name}</th>
              {weeks.map((at) => {
                const rows = theirs.get(at) ?? []
                const on = picked?.name === name && picked.at === at
                return <td key={at}>
                  {rows.length > 0 && (
                    <button type="button" aria-pressed={on} aria-label={`${name}, week of ${shortDay.format((at * 7 - 3) * DAY)}: ${plural(rows.length, 'row')}`}
                      onClick={() => setPicked({ name, at })}
                      style={{ backgroundColor: `color-mix(in srgb, var(--viz-progress) ${Math.round((rows.length / most) * 100)}%, transparent)` }}
                      className={cn('h-9 w-full min-w-12 rounded-lg font-semibold tabular-nums', rows.length * 2 > most && 'text-white', rows.length === most && most > 1 && 'ring-2 ring-red-500', on && 'outline outline-2 outline-offset-1 outline-ink dark:outline-ink-inverse')}>
                      {rows.length}
                    </button>
                  )}
                </td>
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <ul className="mt-3 space-y-2">
      {(picked ? load.get(picked.name)?.get(picked.at) ?? [] : []).map((r) => <li key={r}><RowCard title={sheet.title(r)} tone={sheet.tone(r, sheet.label)} lines={[sheet.text(r, from)]} onOpen={() => sheet.open(r)} /></li>)}
    </ul>
  </div>
}

/** The rows as their pictures, from the sheet's first column of images. */
export function Gallery({ sheet }: { sheet: SheetRows }) {
  const image = sheet.columns.findIndex((column) => column.type === 'image')
  return <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
    {sheet.rows.map((r) => {
      const picture = sheet.text(r, image)
      return <li key={r}>
        <button type="button" onClick={() => sheet.open(r)} className={cn(CARD, 'block w-full overflow-hidden text-left')}>
          {picture
            ? <img src={picture} alt="" loading="lazy" className="aspect-square w-full object-cover" />
            : <span className="flex aspect-square w-full items-center justify-center bg-surface-100 text-muted-foreground dark:bg-surface-850"><ImageOff className="size-5" /></span>}
          <span className={cn(TITLE, 'px-2.5 py-2 text-[13px]', sheet.tone(r, sheet.label))}>{sheet.title(r)}</span>
        </button>
      </li>
    })}
  </ul>
}

const monthName = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })
const dayName = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'narrow', timeZone: 'UTC' })
/** The days of the week from Sunday, as 2023-01-01 was one. */
const WEEK = Array.from({ length: 7 }, (_, d) => weekday.format(Date.UTC(2023, 0, 1 + d)))
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** A month of days with the rows on each, by the sheet's first column of dates, and the rows of the day picked. */
export function Calendar({ sheet }: { sheet: SheetRows }) {
  const at = sheet.columns.findIndex((column) => isDay(column.type))
  const byDay = new Map<string, number[]>()
  for (const r of sheet.rows) {
    const day = cellDay(sheet.value(r, at))
    if (day) byDay.set(day, [...(byDay.get(day) ?? []), r])
  }
  const now = new Date()
  const today = isoDay(now.getTime() - now.getTimezoneOffset() * 60_000)
  // It opens on the next day with rows, or else the last one.
  const [picked, setPicked] = useState(() => {
    const days = [...byDay.keys()].sort()
    return days.find((day) => day >= today) ?? days.at(-1) ?? today
  })
  const [month, setMonth] = useState(() => Date.parse(`${picked.slice(0, 7)}-01`))
  const first = new Date(month)
  const length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate()
  const start = month - first.getUTCDay() * DAY
  const days = Array.from({ length: Math.ceil((first.getUTCDay() + length) / 7) * 7 }, (_, index) => isoDay(start + index * DAY))
  const shown = isoDay(month).slice(0, 7)
  const turn = (by: number) => setMonth(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + by, 1))
  const rows = byDay.get(picked) ?? []

  return <div>
    <div className="flex items-center gap-1">
      <p className="min-w-0 flex-1 truncate px-1 text-sm font-semibold">{monthName.format(month)}</p>
      <button type="button" aria-label="Previous month" className={ICON} onClick={() => turn(-1)}><ChevronLeft /></button>
      <button type="button" aria-label="Next month" className={ICON} onClick={() => turn(1)}><ChevronRight /></button>
    </div>
    <div className="grid grid-cols-7 text-center">
      {WEEK.map((name, index) => <span key={index} aria-hidden className="py-1 text-[11px] font-medium text-muted-foreground">{name}</span>)}
      {days.map((day) => {
        const count = byDay.get(day)?.length ?? 0
        const chosen = day === picked
        return <button key={day} type="button" aria-pressed={chosen} aria-label={`${dayName.format(Date.parse(day))}: ${plural(count, 'row')}`}
          onClick={() => setPicked(day)}
          className={cn('flex h-11 flex-col items-center justify-center gap-1 rounded-lg text-[13px] tabular-nums transition-colors duration-150',
            chosen
              ? 'bg-blurple-600 font-semibold text-white dark:bg-blurple-400 dark:text-ink'
              : cn('hover:bg-surface-100 dark:hover:bg-surface-850', day === today && 'font-semibold text-blurple-600 dark:text-blurple-400',
                day.slice(0, 7) !== shown && 'text-muted-foreground'))}>
          {Number(day.slice(8))}
          <span aria-hidden className={cn('size-1 rounded-full', count === 0 ? 'invisible' : chosen ? 'bg-white dark:bg-ink' : 'bg-blurple-600 dark:bg-blurple-400')} />
        </button>
      })}
    </div>
    <p className="mt-3 px-1 text-[12.5px] font-medium text-muted-foreground">{dayName.format(Date.parse(picked))}</p>
    {rows.length > 0
      ? <ul className="mt-2 space-y-2">
        {rows.map((r) => <li key={r}>
          <RowCard title={sheet.title(r)} tone={sheet.tone(r, sheet.label)} lines={[<span className={sheet.tone(r, at)}>{sheet.text(r, at)}</span>]} onOpen={() => sheet.open(r)} />
        </li>)}
      </ul>
      : <p className="px-1 py-3 text-[13px] text-muted-foreground">No rows on this day.</p>}
  </div>
}

/**
 * The rows with a place, from the sheet's first column of places, and the one picked on Google Maps' embedded map,
 * which needs no key (`mapsEmbed`, as an Embed tab's map).
 */
export function Places({ sheet }: { sheet: SheetRows }) {
  const at = sheet.columns.findIndex((column) => column.type === 'latlong' || column.type === 'address')
  const placed = sheet.rows.filter((r) => sheet.text(r, at))
  const [picked, setPicked] = useState<number | null>(null)
  const shown = picked !== null && placed.includes(picked) ? picked : placed[0]
  const map = shown === undefined ? null : mapsEmbed(sheet.text(shown, at))

  return <div>
    {shown !== undefined && map?.ok && (
      // A frame of its own for each place: a frame sent to another address adds to the tab's history, which Back walks.
      <iframe key={map.value.src} src={map.value.src} title={`${sheet.title(shown)} on Google Maps`} sandbox={EMBED_SANDBOX} allow={EMBED_ALLOW}
        referrerPolicy="strict-origin-when-cross-origin" className="block h-72 w-full rounded-xl border-0 bg-surface-100 dark:bg-surface-850" />
    )}
    <ul className="mt-2 space-y-2">
      {placed.map((r) => (
        <li key={r} className="flex items-center gap-1">
          <button type="button" aria-pressed={r === shown} onClick={() => setPicked(r)}
            className={cn(CARD, 'flex min-w-0 flex-1 items-center gap-3 p-3 text-left',
              r === shown && 'border-blurple-600 hover:border-blurple-600 dark:border-blurple-400 dark:hover:border-blurple-400')}>
            <MapPin className={cn('size-4 shrink-0', r === shown ? 'text-blurple-600 dark:text-blurple-400' : 'text-muted-foreground')} />
            <span className="min-w-0 flex-1">
              <span className={cn(TITLE, sheet.tone(r, sheet.label))}>{sheet.title(r)}</span>
              <span className={cn(LINE, sheet.tone(r, at))}>{sheet.text(r, at)}</span>
            </span>
          </button>
          <button type="button" aria-label={`Open ${sheet.title(r)}`} className={ICON} onClick={() => sheet.open(r)}><ChevronRight /></button>
        </li>
      ))}
    </ul>
  </div>
}

/** The most bars a chart of numbers shows: the rows with the highest. */
const TOP = 12
const BAR_HEIGHT = 30
const listed = new Intl.ListFormat('en', { type: 'conjunction' })

/** The bars level with the first, by name when there are three or fewer; null when the first stands alone. */
function tied(bars: { label: string; value: number }[], noun: string): string | null {
  const level = bars.filter((bar) => bar.value === bars[0]?.value)
  if (level.length < 2) return null
  return level.length > 3 ? plural(level.length, noun) : listed.format(level.map((bar) => bar.label))
}

const PICK = 'h-8 min-w-0 rounded-full border border-surface-200 bg-transparent px-2.5 text-[12.5px] font-medium outline-none dark:border-surface-800'
const MARK: Record<GridChart['kind'], string> = { bar: 'bar', line: 'point', pie: 'slice' }

/** Room above the tallest mark for its label. */
const ROOMY = { ...CHART_MARGIN, top: 20 }

/** A chart a person built: the total of a column of numbers, or the count of rows, for each cell of another, as bars, a line or a pie; what it draws changes as soon as it is picked (`onChange`; null takes the chart away). */
function BuiltChart({ sheet, chart, onChange }: { sheet: SheetRows; chart: GridChart; onChange?: ((chart: GridChart | null) => void) | undefined }) {
  const by = sheet.columns.findIndex((column) => column.name === chart.by)
  const of = sheet.columns.findIndex((column) => column.name === chart.of)
  const what = of < 0 ? 'Rows' : `Total ${chart.of}`
  const totals = new Map<string, number>()
  for (const r of sheet.rows) {
    const value = of < 0 ? 1 : sheet.value(r, of)
    const label = (sheet.columns[by]?.type === 'person' ? personOf(sheet.text(r, by)).name : sheet.text(r, by)) || 'None'
    if (typeof value === 'number') totals.set(label, (totals.get(label) ?? 0) + value)
  }
  const data = [...totals].map(([label, value], index) => ({
    label, value, shown: formatNumber(value), fill: `color-mix(in srgb, var(--viz-progress) ${Math.round(100 - (index * 75) / totals.size)}%, var(--viz-grid))`,
  }))
  const top = data.reduce<typeof data[number] | undefined>((most, each) => (!most || each.value > most.value ? each : most), undefined)
  const numbers = sheet.columns.filter((column) => column.type === 'number' || column.type === 'price' || column.type === 'duration' || column.type === 'rating')

  return <div className="space-y-2">
    {onChange && (
      <div className="flex items-center gap-1.5">
        <select aria-label="Chart type" className={PICK} value={chart.kind} onChange={(event) => onChange({ ...chart, kind: CHART_KINDS.find((kind) => kind === event.target.value) ?? 'bar' })}>
          <option value="bar">Bars</option><option value="line">Line</option><option value="pie">Pie</option>
        </select>
        <select aria-label="Number" className={PICK} value={chart.of ?? ''} onChange={(event) => onChange({ kind: chart.kind, by: chart.by, ...(event.target.value ? { of: event.target.value } : {}) })}>
          <option value="">Count of rows</option>
          {numbers.map((column) => <option key={column.name} value={column.name}>Total {column.name}</option>)}
        </select>
        <select aria-label="By" className={PICK} value={chart.by} onChange={(event) => onChange({ ...chart, by: event.target.value })}>
          {sheet.columns.map((column) => <option key={column.name} value={column.name}>by {column.name}</option>)}
        </select>
        <button type="button" aria-label="Remove the chart" className={cn(ICON, 'ml-auto')} onClick={() => onChange(null)}><X /></button>
      </div>
    )}
    <ChartCard title={`${what} by ${chart.by}`} question={`${what} for each ${chart.by}.`} empty={top ? null : 'No rows have a number here.'}
      takeaway={top ? `${top.label} has the most, ${top.shown}.` : ''} howToRead={`Each ${MARK[chart.kind]} is one ${chart.by}.`}
      table={{ caption: `${what} by ${chart.by}`, columns: [chart.by, what], rows: data.map((each) => [each.label, each.shown]) }}>
      {chart.kind === 'pie'
        ? <PieChart responsive style={{ width: '100%', height: CHART_HEIGHT }}>
          <Pie data={data} dataKey="value" nameKey="label" innerRadius="45%" isAnimationActive={false} stroke="var(--viz-surface, transparent)"
            label={({ x, y, textAnchor, name, value }) => <text x={x} y={y} textAnchor={textAnchor} dominantBaseline="central" fill="var(--viz-ink)" fontSize={11}>{name} {formatNumber(Number(value))}</text>} />
        </PieChart>
        : chart.kind === 'line'
          ? <LineChart data={data} responsive style={{ width: '100%', height: CHART_HEIGHT }} margin={ROOMY}>
            <XAxis dataKey="label" padding={{ left: 28, right: 28 }} {...AXIS} />
            <YAxis width={40} {...AXIS} />
            <Line dataKey="value" stroke="var(--viz-progress)" strokeWidth={2} isAnimationActive={false}><LabelList dataKey="shown" position="top" fill="var(--viz-ink)" fontSize={11} /></Line>
          </LineChart>
          : <BarChart data={data} responsive style={{ width: '100%', height: CHART_HEIGHT }} margin={ROOMY}>
            <XAxis dataKey="label" {...AXIS} />
            <YAxis width={40} {...AXIS} />
            <Bar dataKey="value" fill="var(--viz-progress)" maxBarSize={36} radius={[4, 4, 0, 0]} isAnimationActive={false}><LabelList dataKey="shown" position="top" fill="var(--viz-ink)" fontSize={11} /></Bar>
          </BarChart>}
    </ChartCard>
  </div>
}

/**
 * The charts a person built (`built`, kept with `onBuilt`), then a chart of each column of choices (how many rows
 * have each) and of numbers (each row's, highest first), with its table one tap away, as the project dashboard's
 * charts are.
 */
export function Charts({ sheet, built = [], onBuilt }: { sheet: SheetRows; built?: readonly GridChart[] | undefined; onBuilt?: ((charts: GridChart[]) => void) | undefined }) {
  const label = sheet.columns[sheet.label]?.name ?? ''
  const charts = sheet.columns.flatMap((column, c) => {
    if (isChoice(column.type)) {
      const bars = column.options.map((option) => {
        const count = sheet.rows.filter((r) => sheet.value(r, c) === option).length
        return { label: option, value: count, shown: formatNumber(count) }
      }).sort((a, b) => b.value - a.value)
      const total = bars.reduce((sum, bar) => sum + bar.value, 0)
      const [top] = bars
      const level = tied(bars, 'choice')
      return top && total > 0 ? [{
        c, column, bars, header: [column.name, 'Rows'],
        question: `How many rows have each ${column.name}?`,
        takeaway: level
          ? `${level} tie for the most, with ${plural(top.value, 'row')} each of ${formatNumber(total)}.`
          : `${top.label} is the most common, with ${plural(top.value, 'row')} of ${formatNumber(total)}.`,
        howToRead: `Each bar counts the rows with that ${column.name}.`,
      }] : []
    }
    if (column.type !== 'number' && column.type !== 'price' && column.type !== 'percent') return []
    const bars = sheet.rows.flatMap((r) => {
      const value = sheet.value(r, c)
      return typeof value === 'number' ? [{ label: sheet.title(r), value, shown: sheet.text(r, c) }] : []
    }).sort((a, b) => b.value - a.value)
    const [top] = bars
    const level = tied(bars, 'row')
    return top ? [{
      c, column, bars, header: [label, column.name],
      question: `Which rows have the highest ${column.name}?`,
      takeaway: `${level ? `${level} tie for the highest` : `${top.label} has the highest`}, ${top.shown}.${bars.length > TOP ? ` The ${TOP} highest of ${formatNumber(bars.length)} rows are shown.` : ''}`,
      howToRead: `Each bar is one row's ${column.name}, highest first.`,
    }] : []
  })

  return <div className={cn(VIZ_VARS, 'space-y-3')}>
    {built.map((chart, index) => (
      <BuiltChart key={index} sheet={sheet} chart={chart}
        onChange={onBuilt && ((next) => onBuilt(built.flatMap((each, i) => (i !== index ? [each] : next ? [next] : []))))} />
    ))}
    {onBuilt && (
      <button type="button" className={cn(PICK, 'flex items-center gap-1.5')}
        onClick={() => onBuilt([...built, { kind: 'bar', by: (sheet.columns.find((column) => isChoice(column.type)) ?? sheet.columns[sheet.label])?.name ?? '' }])}>
        <Plus className="size-3.5" />Build a chart
      </button>
    )}
    {charts.map(({ c, column, bars, header, question, takeaway, howToRead }) => {
      const drawn = bars.slice(0, TOP)
      return <ChartCard key={c} title={column.name} question={question} takeaway={takeaway} howToRead={howToRead}
        table={{ caption: column.name, columns: header, rows: bars.map((bar) => [bar.label, bar.shown]) }}>
        <BarChart layout="vertical" data={drawn} responsive style={{ width: '100%', height: drawn.length * BAR_HEIGHT + 8 }}
          margin={{ top: 4, right: 72, bottom: 4, left: 0 }}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="label" width={112} interval={0} {...AXIS} axisLine={false}
            tickFormatter={(value: string) => (value.length > 16 ? `${value.slice(0, 15)}…` : value)} />
          <Bar dataKey="value" fill="var(--viz-progress)" maxBarSize={18} radius={[0, 4, 4, 0]} isAnimationActive={false}>
            <LabelList dataKey="shown" position="right" fill="var(--viz-ink)" fontSize={11} />
          </Bar>
        </BarChart>
      </ChartCard>
    })}
  </div>
}
