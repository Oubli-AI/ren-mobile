/**
 * A grid: a spreadsheet as agents write it and read it back, and what Squad's DataGrid outcome saves as grid.json
 * (`agent/api/core/grid.py` is the server's side). A cell is a number, a boolean, text, or a formula (text that
 * starts with "="); `formats` gives a column's number format by its letter, as Excel writes one ("#,##0",
 * "$#,##0.00", "0.0%", "yyyy-mm-dd").
 *
 * Pure module (type-only imports) so `node --experimental-strip-types --test` runs it and the spreadsheet engine
 * stays in its own chunk.
 */
import type { ICellData, IWorkbookData, IWorksheetData } from '@univerjs/core'
import type { AgentCadence, ScheduleEvery } from './context-api.ts'

export type GridCell = string | number | boolean | null
/** How a condition tests a cell. */
export type ConditionOp = '=' | '!=' | '>' | '>=' | '<' | '<=' | 'contains' | 'empty' | 'filled'
/** A test on a row's cell in the column with that header: `value` as the cell keeps it, a date as "2026-11-21". */
export interface GridCondition { column: string; op: ConditionOp; value?: string | number | boolean }
/**
 * A named part of a sheet's rows: those that pass every test (AppSheet's slice: https://support.google.com/appsheet/answer/10106592).
 * With `all`, the rows of every sheet that pass them (Smartsheet's report: https://help.smartsheet.com/articles/522214-creating-reports).
 */
export interface GridSlice { name: string; where: GridCondition[]; all?: true }
export type RuleColor = 'red' | 'yellow' | 'green' | 'blue' | 'purple' | 'gray'
/**
 * The color, and bold, of the cells in `columns` (every column when it is empty) of a row that passes every test; a
 * later rule's color wins (AppSheet's format rule: https://support.google.com/appsheet/answer/10106703).
 */
export interface GridRule { where: GridCondition[]; columns: string[]; color: RuleColor; bold?: boolean }
/** What starts a bot that isn't scheduled: rows a person's save adds, changes, or either. */
export type BotEvent = 'added' | 'changed' | 'added or changed'
/**
 * Oubli doing `ask` with the rows, those of `slice` when it names one: the rows a save adds or changes (`on`), or all of
 * them on a schedule (AppSheet's bot: https://support.google.com/appsheet/answer/11998993; `agent/api/core/grid_bots.py`).
 */
export interface GridBot { name: string; ask: string; on?: BotEvent; schedule?: AgentCadence; slice?: string }
/**
 * What a person chose for the column with that header: its type, where Oubli's reading of its cells isn't the one wanted;
 * for a link ("ref"), the sheet whose rows its cells name; and the tests a row passes for a form to ask for it.
 */
export interface GridField { type?: ColumnType; sheet?: string; when?: GridCondition[] }
/**
 * A button on a row, after AppSheet's actions (https://support.google.com/appsheet/answer/10107706) and Airtable's
 * button field (https://support.airtable.com/articles/1285527686-button-field). One tap sets cells by their header
 * (`set`), copies the row to the sheet `to` (and takes it out of this one with `move`), opens `link` and hands Oubli the
 * row with `ask`, in that order; "{Header}" in `link` and `ask` stands for the row's cell.
 */
export interface GridAction { name: string; set?: Record<string, GridCell>; to?: string; move?: true; link?: string; ask?: string }
export const CHART_KINDS = ['bar', 'line', 'pie'] as const
/** A chart a person built: how it draws, the column whose cells name its bars, points or slices, and the column of numbers it totals for each (it counts the rows without one). */
export interface GridChart { kind: typeof CHART_KINDS[number]; by: string; of?: string }
export interface GridSheet {
  name: string; rows: GridCell[][]; formats?: Record<string, string>; fields?: Record<string, GridField>
  slices?: GridSlice[]; rules?: GridRule[]; bots?: GridBot[]; actions?: GridAction[]
  /** The column whose cells the cards and the board group the rows by, and the charts built for the sheet. */
  group?: string; charts?: GridChart[]
  /** Set by a person so the sheet can't be changed by mistake. */
  locked?: true
}
export interface Grid { title: string; sheets: GridSheet[] }

/** What a grid shows, sheet by sheet: each cell as the spreadsheet displays it. */
export interface GridDisplaySheet { name: string; rows: string[][] }

/**
 * A grid in a page: the grid, what its cells show once a spreadsheet has calculated it, and the workbook the
 * spreadsheet keeps (styles, widths, filters) once it has been changed there.
 */
export interface GridValue { grid: Grid; display: GridDisplaySheet[] | null; workbook: IWorkbookData | null }

/**
 * A sheet as the spreadsheet reads it back, cell by cell: its formula ("" without one), its value (a formula's
 * result), its number format ("" without one) and what it shows.
 */
export interface SheetReading { name: string; formulas: string[][]; values: unknown[][]; formats: string[][]; display: string[][] }

export const GRID_FENCE = 'grid'

/** How agents are told to write a spreadsheet (`GRID_MARKDOWN` on the server, word for word). */
export const GRID_RULE = 'A spreadsheet is one ```grid fence holding JSON: {"title": ..., "sheets": [{"name": ..., "rows": [[...], ...], "formats": {"B": "#,##0"}}]}. The first row of a sheet is its header; a cell is a number, true or false, text, or a formula as text starting with "=" in A1 notation ("=SUM(B2:B9)", "=Sheet2!B4*0.2"); "formats" is optional and gives a column\'s Excel number format by its letter. "fields" is optional and sets a column\'s type by its header, where its cells alone don\'t say it: {"Stage": {"type": "enum"}}; a type is text, longtext, number, price, percent, rating, duration, date, datetime, time, yesno, flag, enum, status, tags, color, email, phone, person, url, image, address, latlong, ref, parent, after, autoid, created, createdby, changed or changedby. tags is choices split by commas, rating a number up to 5, duration a part of a day, color "#5543FF", person "Ana Ruiz <ana@example.com>" or with a phone number, ref a row\'s name in the sheet its field names: {"type": "ref", "sheet": "Clients"}, and parent and after a row\'s name in the same sheet: the row it is tucked under, and the row it starts after on a timeline; autoid, created, createdby, changed and changedby are filled in by the spreadsheet. "slices" is optional and names parts of the rows, each the rows that pass every test: [{"name": "Shows", "where": [{"column": "Kind", "op": "=", "value": "Show"}]}]; "rules" is optional and colors the cells of "columns" (every column when empty) in a row that passes every test: [{"where": [{"column": "Cost", "op": ">", "value": 50}], "columns": ["Cost"], "color": "red", "bold": true}]; "op" is =, !=, >, >=, <, <=, contains, empty or filled, a date is written "2026-11-21" or counted from today ("today", "today+7"), a slice with "all": true takes the rows of every sheet, and "color" is red, yellow, green, blue, purple or gray. "bots", "actions", "group", "charts", "locked" and a field\'s "when" are optional and are set by the person in the spreadsheet: keep them as they are. Use it for data to sort, filter and calculate with; a small table of text stays a Markdown table.'

/** Spare rows and columns below and beside the data, so there is room to add to a sheet. */
const SPARE_ROWS = 50
const SPARE_COLUMNS = 6
const MAX_COLUMN_WIDTH = 320

const text = (value: unknown): string => (typeof value === 'string' ? value : '')
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
/** Whether a cell is a formula: text that starts with "=". */
export const isFormula = (value: unknown): value is string => typeof value === 'string' && value.startsWith('=')

/** "A" for 0, "Z" for 25, "AA" for 26. */
export function columnLetter(index: number): string {
  let letters = ''
  for (let rest = index; rest >= 0; rest = Math.floor(rest / 26) - 1) letters = String.fromCharCode(65 + (rest % 26)) + letters
  return letters
}

function cell(value: unknown): GridCell {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  return typeof value === 'string' || typeof value === 'boolean' ? value : null
}

const titled = (title: string): string => title.trim().slice(0, 120) || 'Spreadsheet'

const OPS: readonly ConditionOp[] = ['=', '!=', '>', '>=', '<', '<=', 'contains', 'empty', 'filled']
export const RULE_COLORS: readonly RuleColor[] = ['red', 'yellow', 'green', 'blue', 'purple', 'gray']
export const BOT_EVENTS: readonly BotEvent[] = ['added', 'changed', 'added or changed']
const EVERY: readonly ScheduleEvery[] = ['hours', 'day', 'weekdays', 'week']
const isOp = (value: unknown): value is ConditionOp => OPS.some((op) => op === value)
const isColor = (value: unknown): value is RuleColor => RULE_COLORS.some((color) => color === value)
const isEvent = (value: unknown): value is BotEvent => BOT_EVENTS.some((event) => event === value)
const isEvery = (value: unknown): value is ScheduleEvery => EVERY.some((every) => every === value)
const whole = (value: unknown, otherwise: number): number => (Number.isInteger(value) && typeof value === 'number' ? value : otherwise)
const names = (value: unknown): string[] => (Array.isArray(value) ? value.flatMap((each) => (typeof each === 'string' && each.trim() ? [each.trim()] : [])) : [])

function conditions(value: unknown): GridCondition[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((each): GridCondition[] => {
    if (!isRecord(each) || !isOp(each["op"])) return []
    const [column] = names([each["column"]])
    const tested = cell(each["value"])
    return column ? [{ column, op: each["op"], ...(tested === null ? {} : { value: tested }) }] : []
  })
}

/**
 * A bot's schedule from JSON anyone wrote: a scheduled agent's cadence, with what it leaves out as a new one has it
 * (`defaultCadence`); the server checks it when it keeps the bot to run.
 */
function schedule(value: unknown): AgentCadence | null {
  if (!isRecord(value)) return null
  const every = value["every"]
  if (!isEvery(every)) return null
  return { every, hours: whole(value["hours"], 24), time: text(value["time"]) || '08:00', weekday: whole(value["weekday"], 0), timezone: text(value["timezone"]) || 'UTC' }
}

/** A sheet's bots, each with a name of its own, something to do, and an event or a schedule. */
function bots(value: unknown): GridBot[] {
  const taken = new Set<string>()
  return (Array.isArray(value) ? value : []).flatMap((bot): GridBot[] => {
    if (!isRecord(bot)) return []
    const name = (names([bot["name"]])[0] ?? '').slice(0, 60).trim()
    const ask = text(bot["ask"]).trim().slice(0, 2000)
    const when = schedule(bot["schedule"])
    const on = bot["on"]
    const [slice] = names([bot["slice"]])
    if (!name || !ask || taken.has(name.toLowerCase()) || (!when && !isEvent(on))) return []
    taken.add(name.toLowerCase())
    return [{ name, ask, ...(when ? { schedule: when } : isEvent(on) ? { on } : {}), ...(slice ? { slice } : {}) }]
  })
}

/** A sheet's buttons, each with a name and something to do. */
function actions(value: unknown): GridAction[] {
  return (Array.isArray(value) ? value : []).flatMap((action): GridAction[] => {
    if (!isRecord(action)) return []
    const name = text(action["name"]).trim().slice(0, 60).trim()
    const set = Object.entries(isRecord(action["set"]) ? action["set"] : {}).map(([column, value]): [string, GridCell] => [column, cell(value)])
    const [to] = names([action["to"]])
    const link = text(action["link"]).trim()
    const ask = text(action["ask"]).trim().slice(0, 2000)
    const does = {
      ...(set.length > 0 ? { set: Object.fromEntries(set) } : {}), ...(to ? { to, ...(action["move"] === true ? { move: true as const } : {}) } : {}),
      ...(link ? { link } : {}), ...(ask ? { ask } : {}),
    }
    return name && Object.keys(does).length > 0 ? [{ name, ...does }] : []
  })
}

/** A sheet's fields, its slices with a name of their own, its rules, its bots, its buttons, its grouping, its charts and its lock, from JSON anyone wrote. */
function sheetParts(sheet: Record<string, unknown>): Omit<GridSheet, 'name' | 'rows' | 'formats'> {
  const fields = Object.fromEntries(Object.entries(isRecord(sheet["fields"]) ? sheet["fields"] : {}).flatMap(([name, field]): [string, GridField][] => {
    if (!isRecord(field)) return []
    const type = COLUMN_TYPES.find((each) => each === field["type"])
    const [target] = names([field["sheet"]])
    const when = conditions(field["when"])
    const kept: GridField = { ...(type ? { type } : {}), ...(type === 'ref' && target ? { sheet: target } : {}), ...(when.length > 0 ? { when } : {}) }
    return Object.keys(kept).length > 0 ? [[name, kept]] : []
  }))
  const taken = new Set<string>()
  const slices = (Array.isArray(sheet["slices"]) ? sheet["slices"] : []).flatMap((slice): GridSlice[] => {
    const name = isRecord(slice) ? (names([slice["name"]])[0] ?? '').slice(0, 60).trim() : ''
    if (!isRecord(slice) || !name || taken.has(name.toLowerCase())) return []
    taken.add(name.toLowerCase())
    return [{ name, where: conditions(slice["where"]), ...(slice["all"] === true ? { all: true } : {}) }]
  })
  const rules = (Array.isArray(sheet["rules"]) ? sheet["rules"] : []).flatMap((rule): GridRule[] => (
    isRecord(rule) && isColor(rule["color"])
      ? [{ where: conditions(rule["where"]), columns: names(rule["columns"]), color: rule["color"], ...(rule["bold"] === true ? { bold: true } : {}) }]
      : []))
  const kept = bots(sheet["bots"])
  const buttons = actions(sheet["actions"])
  const [group] = names([sheet["group"]])
  const charts = (Array.isArray(sheet["charts"]) ? sheet["charts"] : []).flatMap((chart): GridChart[] => {
    const kind = isRecord(chart) ? CHART_KINDS.find((each) => each === chart["kind"]) : undefined
    const [by, of] = isRecord(chart) ? [names([chart["by"]])[0], names([chart["of"]])[0]] : []
    return kind && by ? [{ kind, by, ...(of ? { of } : {}) }] : []
  })
  return {
    ...(Object.keys(fields).length > 0 ? { fields } : {}), ...(slices.length > 0 ? { slices } : {}), ...(rules.length > 0 ? { rules } : {}),
    ...(kept.length > 0 ? { bots: kept } : {}), ...(buttons.length > 0 ? { actions: buttons } : {}),
    ...(group ? { group } : {}), ...(charts.length > 0 ? { charts } : {}), ...(sheet["locked"] === true ? { locked: true } : {}),
  }
}

/**
 * A grid from JSON anyone wrote: every sheet with a name of its own that Excel accepts and rows of plain cells; null
 * when it holds no sheet.
 */
export function normalizeGrid(value: unknown): Grid | null {
  if (!isRecord(value) || !Array.isArray(value["sheets"])) return null
  const sheets: GridSheet[] = []
  const taken = new Set<string>()
  for (const sheet of value["sheets"]) {
    if (!isRecord(sheet)) continue
    let name = text(sheet["name"]).replace(/[[\]:*?/\\\s]+/g, ' ').trim().slice(0, 31).trim()
    for (let number = sheets.length + 1; !name || taken.has(name.toLowerCase()); number += 1) name = `Sheet${number}`
    taken.add(name.toLowerCase())
    const formats = isRecord(sheet["formats"])
      ? Object.fromEntries(Object.entries(sheet["formats"]).filter((entry): entry is [string, string] => /^[A-Z]+$/.test(entry[0]) && typeof entry[1] === 'string' && !!entry[1]))
      : {}
    sheets.push({
      name,
      rows: Array.isArray(sheet["rows"]) ? sheet["rows"].filter(Array.isArray).map((row: unknown[]) => row.map(cell)) : [],
      ...(Object.keys(formats).length > 0 ? { formats } : {}),
      ...sheetParts(sheet),
    })
  }
  return sheets.length > 0 ? { title: titled(text(value["title"])), sheets } : null
}

/** The grid a ```grid fence, a grid block's `data-grid` or a run's grid.json holds, or null when it isn't one. */
export function gridFromJson(json: string): Grid | null {
  try {
    return normalizeGrid(JSON.parse(json))
  } catch {
    return null
  }
}

/** A grid as its ```grid fence: a row a line, so a sheet reads as a table. */
export function gridMarkdown(grid: Grid): string {
  const sheets = grid.sheets.map((sheet) => {
    const { name, rows, ...parts } = sheet
    const kept = Object.entries(parts).map(([part, value]) => `, "${part}": ${JSON.stringify(value)}`).join('')
    return `    {"name": ${JSON.stringify(name)}${kept}, "rows": [\n${rows.map((row) => `      ${JSON.stringify(row)}`).join(',\n')}\n    ]}`
  }).join(',\n')
  return `\`\`\`${GRID_FENCE}\n{"title": ${JSON.stringify(grid.title)}, "sheets": [\n${sheets}\n]}\n\`\`\``
}

/**
 * What Oubli is told with an ask made inside the open spreadsheet, which goes with it as its ```grid fence: a change
 * comes back as the whole spreadsheet, a question is answered in words. Asked here, Oubli also sets what `GRID_RULE`
 * leaves to the person.
 */
export const gridAsk = (ask: string, sheet: string): string => `${ask.trim()}

This was asked inside the open spreadsheet attached to this message, with its sheet "${sheet}" in view. When it asks for a change (build, add, fill, sort, fix, clean up, a formula, a column, a chart), answer with the whole spreadsheet as one \`\`\`${GRID_FENCE} fence, every sheet and every row, changed as asked, and one short line on what you changed: it takes the open one's place, and the person can undo it. When it asks a question, answer in a few plain sentences with the numbers, and no fence. A picture with this message is the person's own photo or file, not a screen: read what it shows into rows.

Here you also set what the person otherwise sets, when the ask calls for it: "group" is the header rows are grouped by; "charts" draws charts, [{"kind": "bar", "by": "Stage", "of": "Amount"}], where "kind" is bar, line or pie, "by" a header and "of" a number column's header (without it the chart counts rows); "actions" are a row's buttons, [{"name": "Mark done", "set": {"Done": true}}], where a button sets cells by header ("set"), copies the row to the sheet "to" names (with "move": true it leaves this one), opens a "link" with {Header} filled in ("mailto:{Email}"), or asks you about the row ("ask"); "bots" run you when a row is added or changed, [{"name": "Thank them", "ask": "Draft a thank-you note for this row.", "on": "added"}], where "on" is added, changed or "added or changed".`

/** Oubli's answer to an ask made in the open spreadsheet: the spreadsheet it wrote, when it wrote one, and its words. */
export function gridAnswer(answer: string): { grid: Grid | null; words: string } {
  const fence = new RegExp(`\`\`\`${GRID_FENCE}\\s*\\n([\\s\\S]*?)\\n\\s*\`\`\``).exec(answer)
  const grid = fence?.[1] ? gridFromJson(fence[1]) : null
  return { grid, words: (grid && fence ? answer.replace(fence[0], '') : answer).trim() }
}

/**
 * Sheets to start from, each known by its name: its columns and their types with the grouping, charts, slices, color
 * rules and buttons that go with them, and no rows.
 */
export const GRID_TEMPLATES: readonly { about: string; sheet: GridSheet }[] = [
  { about: 'Planned and spent, by category', sheet: {
    name: 'Budget', rows: [['Item', 'Category', 'Planned', 'Spent', 'Due', 'Paid', 'Notes']],
    fields: { Category: { type: 'enum' }, Planned: { type: 'price' }, Spent: { type: 'price' }, Due: { type: 'date' }, Paid: { type: 'yesno' }, Notes: { type: 'longtext' } },
    slices: [{ name: 'Unpaid', where: [{ column: 'Paid', op: '!=', value: true }] }, { name: 'Due this week', where: [{ column: 'Due', op: '<=', value: 'today+7' }, { column: 'Paid', op: '!=', value: true }] }],
    rules: [{ where: [{ column: 'Paid', op: '=', value: true }], columns: [], color: 'green' }],
    actions: [{ name: 'Mark paid', set: { Paid: true } }], group: 'Category', charts: [{ kind: 'pie', by: 'Category', of: 'Spent' }],
  } },
  { about: 'Every stop, day by day', sheet: {
    name: 'Trip', rows: [['Plan', 'Day', 'Time', 'Place', 'Cost', 'Booked', 'Link']],
    fields: { Day: { type: 'date' }, Time: { type: 'time' }, Place: { type: 'address' }, Cost: { type: 'price' }, Booked: { type: 'yesno' }, Link: { type: 'url' } },
    slices: [{ name: 'To book', where: [{ column: 'Booked', op: '!=', value: true }] }],
    actions: [{ name: 'Booked', set: { Booked: true } }], group: 'Day', charts: [{ kind: 'bar', by: 'Day', of: 'Cost' }],
  } },
  { about: 'Applications, from applied to offer', sheet: {
    name: 'Job hunt', rows: [['Company', 'Role', 'Stage', 'Applied', 'Contact', 'Salary', 'Link', 'Notes']],
    fields: { Stage: { type: 'enum' }, Applied: { type: 'date' }, Contact: { type: 'person' }, Salary: { type: 'price' }, Link: { type: 'url' }, Notes: { type: 'longtext' } },
    rules: [{ where: [{ column: 'Stage', op: '=', value: 'Offer' }], columns: [], color: 'green' }, { where: [{ column: 'Stage', op: '=', value: 'Closed' }], columns: [], color: 'gray' }],
    actions: ['Applied', 'Interview', 'Offer', 'Closed'].map((stage) => ({ name: stage, set: { Stage: stage } })), group: 'Stage', charts: [{ kind: 'pie', by: 'Stage' }],
  } },
  { about: 'Posts by channel and date', sheet: {
    name: 'Content calendar', rows: [['Title', 'Channel', 'Status', 'Publish', 'Owner', 'Link', 'Notes']],
    fields: { Channel: { type: 'enum' }, Status: { type: 'enum' }, Publish: { type: 'date' }, Owner: { type: 'person' }, Link: { type: 'url' }, Notes: { type: 'longtext' } },
    slices: [{ name: 'This week', where: [{ column: 'Publish', op: '>=', value: 'today' }, { column: 'Publish', op: '<=', value: 'today+7' }] }],
    actions: ['Draft', 'Scheduled', 'Published'].map((status) => ({ name: status, set: { Status: status } })), group: 'Status', charts: [{ kind: 'bar', by: 'Channel' }],
  } },
  { about: 'What is in stock and what ran out', sheet: {
    name: 'Inventory', rows: [['Item', 'Photo', 'Category', 'In stock', 'Price', 'Supplier']],
    fields: { Photo: { type: 'image' }, Category: { type: 'enum' }, 'In stock': { type: 'number' }, Price: { type: 'price' }, Supplier: { type: 'person' } },
    slices: [{ name: 'Ran out', where: [{ column: 'In stock', op: '<=', value: 0 }] }],
    rules: [{ where: [{ column: 'In stock', op: '<=', value: 0 }], columns: ['In stock'], color: 'red', bold: true }],
    group: 'Category', charts: [{ kind: 'bar', by: 'Category', of: 'In stock' }],
  } },
  { about: 'People, and when you last spoke', sheet: {
    name: 'Contacts', rows: [['Name', 'Company', 'Email', 'Phone', 'Address', 'Last spoke', 'Notes']],
    fields: { Email: { type: 'email' }, Phone: { type: 'phone' }, Address: { type: 'address' }, 'Last spoke': { type: 'date' }, Notes: { type: 'longtext' } },
    slices: [{ name: 'Not in 30 days', where: [{ column: 'Last spoke', op: '<', value: 'today-30' }] }],
  } },
]

/** CSV or tab-separated text (RFC 4180) as a sheet's rows: a number reads as a number, TRUE and FALSE as yes and no. */
export function csvRows(text: string): GridCell[][] {
  const by = (text.split('\n', 1)[0] ?? '').includes('\t') ? '\t' : ','
  const rows: GridCell[][] = [[]]
  for (const [, quoted, plain = '', end] of text.replace(/^\uFEFF/, '').matchAll(new RegExp(`(?:"((?:[^"]|"")*)"|([^${by}\\r\\n]*))(${by}|\\r?\\n|$)`, 'g'))) {
    const held = plain.trim()
    // A number with a zero in front (a zip code, a phone number) stays as written.
    rows[rows.length - 1]?.push(quoted !== undefined ? quoted.replaceAll('""', '"')
      : /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(held) ? Number(held) : /^(?:true|false)$/i.test(held) ? held.toLowerCase() === 'true' : held || null)
    if (end !== by) rows.push([])
  }
  return rows.filter((row) => row.some((cell) => cell !== null))
}

/**
 * A row as a calendar event, the file every calendar opens (RFC 5545): all day from `start` to `end`, the last day
 * counted in, as cells' days ("2026-12-21").
 */
export function rowEvent(title: string, notes: string, start: string, end = start): string {
  const day = (iso: string, add: number) => new Date(Date.parse(iso) + add * DAY).toISOString().slice(0, 10).replaceAll('-', '')
  const text = (value: string) => value.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n')
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Oubli//Spreadsheet//EN', 'BEGIN:VEVENT', `UID:${crypto.randomUUID()}`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;VALUE=DATE:${day(start, 0)}`, `DTEND;VALUE=DATE:${day(end, 1)}`,
    `SUMMARY:${text(title)}`, `DESCRIPTION:${text(notes)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
}

/** A new grid with a header row to type over. */
/**
 * The spreadsheet that opens by itself as its page shows it, taken once: the one on the page at this address (a pinned
 * spreadsheet, opened from Applications) or the next one shown (`NEXT`: a page just made as a spreadsheet).
 */
export const opening = { page: '' }
export const NEXT = 'next'

export function starterGrid(): Grid {
  return { title: 'Spreadsheet', sheets: [{ name: 'Sheet1', rows: [['Name', 'Amount', 'Notes']] }] }
}

/**
 * The workbook a grid opens as: each sheet's cells in the app's type on roomy rows with quiet lines, its header row
 * bold, tinted and frozen, a column's number format on its data cells and each column as wide as its longest text:
 * what its cells show (`display`) once a spreadsheet has calculated them, what they hold before.
 */
export function gridWorkbook(grid: Grid, display?: readonly GridDisplaySheet[] | null): Partial<IWorkbookData> {
  const styles: NonNullable<IWorkbookData['styles']> = { header: { bl: 1, bg: { rgb: '#F3F3F7' } } }
  const sheets: Record<string, Partial<IWorksheetData>> = {}
  const sheetOrder = grid.sheets.map((sheet, index) => {
    const id = `sheet-${index + 1}`
    const columns = Math.max(0, ...sheet.rows.map((row) => row.length))
    const cellData: Record<number, Record<number, ICellData>> = {}
    const widths = Array.from({ length: columns }, () => 0)
    sheet.rows.forEach((row, r) => {
      const cells: Record<number, ICellData> = {}
      row.forEach((value, c) => {
        if (value === null || value === '') return
        const format = r > 0 ? sheet.formats?.[columnLetter(c)] : undefined
        if (format) styles[`format-${format}`] = { n: { pattern: format } }
        const style = r === 0 ? { s: 'header' } : format ? { s: `format-${format}` } : {}
        cells[c] = isFormula(value) ? { f: value, ...style } : { v: value, ...style }
        widths[c] = Math.max(widths[c] ?? 0, (display?.[index]?.rows[r]?.[c] ?? String(value)).length)
      })
      cellData[r] = cells
    })
    sheets[id] = {
      id,
      name: sheet.name,
      rowCount: sheet.rows.length + SPARE_ROWS,
      columnCount: columns + SPARE_COLUMNS,
      cellData,
      freeze: { xSplit: 0, ySplit: 1, startRow: 1, startColumn: -1 },
      defaultRowHeight: 30,
      defaultStyle: { ff: 'Inter Variable', fs: 10, vt: 2 },
      gridlinesColor: '#E6E7ED',
      columnData: Object.fromEntries(widths.map((length, c) => [c, { w: Math.min(MAX_COLUMN_WIDTH, Math.max(88, length * 8 + 32)) }])),
    }
    return id
  })
  return { id: 'grid', name: grid.title, styles, sheetOrder, sheets }
}

/**
 * The workbook `next` opens as when it takes an open spreadsheet's place (`was`, held as `workbook`): a sheet whose
 * cells are as they were is kept whole, and one that changed opens as its cells under the id it had, so the pictures,
 * comments and notes the spreadsheet keeps by a sheet's id stay with it.
 */
export function changedWorkbook(next: Grid, was: Grid, workbook: IWorkbookData): IWorkbookData {
  const fresh = gridWorkbook(next)
  const sheets: Record<string, Partial<IWorksheetData>> = {}
  const sheetOrder = next.sheets.map((sheet, index) => {
    const kept = Object.values(workbook.sheets).find((each) => each.name === sheet.name)
    const before = was.sheets.find((each) => each.name === sheet.name)
    let id = kept?.id ?? ''
    for (let number = 1; !id || (!kept && (id in workbook.sheets || id in sheets)); number += 1) id = `sheet-${number}`
    sheets[id] = kept && before && JSON.stringify([before.rows, before.formats]) === JSON.stringify([sheet.rows, sheet.formats])
      ? kept : { ...fresh.sheets?.[`sheet-${index + 1}`], id }
    return id
  })
  return { ...workbook, name: next.title, styles: { ...workbook.styles, ...fresh.styles }, sheetOrder, sheets }
}

/** A change to a cell, kept with the cell in the spreadsheet (Univer's own `ICellData.custom`): what it held before, who changed it and when. */
export interface CellChange { was: GridCell; by: string; at: string }

const sheetCells = (workbook: IWorkbookData | null, sheet: string) => Object.values(workbook?.sheets ?? {}).find((each) => each.name === sheet)?.cellData

/** The changes kept with the cell at `row` and `column` of the sheet named `sheet`, the last one first. */
export function cellChanges(workbook: IWorkbookData | null, sheet: string, row: number, column: number): CellChange[] {
  const held: unknown = sheetCells(workbook, sheet)?.[row]?.[column]?.custom?.['changes']
  return Array.isArray(held) ? held.filter((each): each is CellChange => isRecord(each) && typeof each['by'] === 'string' && typeof each['at'] === 'string' && cell(each['was']) === (each['was'] ?? null)) : []
}

/**
 * Keep in `workbook`, a spreadsheet as it closes holding `now`, the change of every cell that holds other than it did
 * when it opened (`opened`), ahead of the changes the cell had then. A row is known by its label and a column by its
 * header, wherever they have moved to; a row whose label is new, or is another row's too, starts without changes.
 */
export function recordChanges(workbook: IWorkbookData, opened: GridValue, now: Grid, by: string, at: string): IWorkbookData {
  const once = (sheet: GridSheet) => {
    const label = labelColumn(gridColumns(sheet))
    const found = new Map<GridCell, number>()
    sheet.rows.forEach((row, r) => { if (r > 0 && (row[label] ?? null) !== null) found.set(row[label] ?? null, found.has(row[label] ?? null) ? -1 : r) })
    return found
  }
  for (const sheet of now.sheets) {
    const before = opened.grid.sheets.find((each) => each.name === sheet.name)
    const cells = sheetCells(workbook, sheet.name)
    if (!before || !cells) continue
    const was = once(before)
    for (const [label, r] of once(sheet)) {
      const from = was.get(label) ?? -1
      if (r > 0 && from > 0) sheet.rows[0]?.forEach((header, c) => {
        const column = header === null ? -1 : before.rows[0]?.indexOf(header) ?? -1
        if (column < 0) return
        const earlier = cellChanges(opened.workbook, sheet.name, from, column)
        const held = before.rows[from]?.[column] ?? null
        const changes = held === (sheet.rows[r]?.[c] ?? null) ? earlier : [{ was: held, by, at }, ...earlier]
        if (changes.length > 0) (cells[r] ??= {})[c] = { ...cells[r]?.[c], custom: { ...cells[r]?.[c]?.custom, changes } }
      })
    }
  }
  return workbook
}

/**
 * What the spreadsheet read back, cut to the cells in use: the grid agents read (a formula where a cell has one, a
 * column's number format where its cells share one), each cell's value by sheet, row and cell (a formula's result,
 * which an Excel file keeps beside the formula) and what each cell shows.
 */
export function readGrid(title: string, sheets: readonly SheetReading[]): { grid: Grid; values: GridCell[][][]; display: GridDisplaySheet[] } {
  const read = sheets.map((sheet) => {
    const cells = sheet.values.map((row, r) => row.map((value, c): GridCell => {
      const written = sheet.formulas[r]?.[c] || cell(value)
      return written === '' ? null : written
    }))
    const height = cells.reduce((last, row, r) => (row.some((value) => value !== null) ? r + 1 : last), 0)
    const width = Math.max(0, ...cells.map((row) => row.reduce<number>((last, value, c) => (value === null ? last : c + 1), 0)))
    const cut = <T>(pick: (r: number, c: number) => T): T[][] => Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => pick(r, c)))
    const rows = cut((r, c) => cells[r]?.[c] ?? null)
    const formats: Record<string, string> = {}
    for (let c = 0; c < width; c += 1) {
      const patterns = new Set(rows.flatMap((row, r) => (r > 0 && (isFormula(row[c]) || typeof row[c] === 'number') ? [sheet.formats[r]?.[c] ?? ''] : [])))
      const [only] = patterns
      if (patterns.size === 1 && only) formats[columnLetter(c)] = only
    }
    return {
      sheet: { name: sheet.name, rows, ...(Object.keys(formats).length > 0 ? { formats } : {}) },
      values: cut((r, c) => cell(sheet.values[r]?.[c])),
      display: { name: sheet.name, rows: cut((r, c) => sheet.display[r]?.[c] ?? '') },
    }
  })
  return { grid: { title: titled(title), sheets: read.map((item) => item.sheet) }, values: read.map((item) => item.values), display: read.map((item) => item.display) }
}

/** `grid` with what each of its sheets, found by its name, keeps beside its cells in `from` (fields, slices, rules, bots, buttons, its lock): a spreadsheet reads back only cells. */
export function withParts(grid: Grid, from: Grid): Grid {
  return {
    ...grid,
    sheets: grid.sheets.map((sheet) => {
      const { name, rows, formats, ...parts } = from.sheets.find((each) => each.name === sheet.name) ?? sheet
      return { ...parts, ...sheet }
    }),
  }
}

const isDisplay = (value: unknown): value is GridDisplaySheet[] => Array.isArray(value) && value.every((sheet) =>
  isRecord(sheet) && typeof sheet["name"] === 'string' && Array.isArray(sheet["rows"])
  && sheet["rows"].every((row) => Array.isArray(row) && row.every((shown) => typeof shown === 'string')))

/** Only a workbook's shape is checked here: the spreadsheet reads the rest. */
const isWorkbook = (value: unknown): value is IWorkbookData => isRecord(value) && Array.isArray(value["sheetOrder"]) && isRecord(value["sheets"])

/**
 * What a grid block holds, from its node's attributes or its saved element: the grid, with what it shows and its
 * workbook when a spreadsheet wrote them for these sheets; null without a grid.
 */
export function gridValue(grid: unknown, display: unknown, workbook: unknown): GridValue | null {
  const held = normalizeGrid(grid)
  if (!held) return null
  return {
    grid: held,
    display: isDisplay(display) && display.length === held.sheets.length ? display : null,
    workbook: isWorkbook(workbook) ? workbook : null,
  }
}

/** A grid as it reads before a spreadsheet has calculated it: every cell as written, a formula as its text. */
export function gridDisplay(grid: Grid): GridDisplaySheet[] {
  return grid.sheets.map((sheet) => {
    const width = Math.max(0, ...sheet.rows.map((row) => row.length))
    const shown = (value: GridCell | undefined) => (value === null || value === undefined ? '' : typeof value === 'boolean' ? String(value).toUpperCase() : String(value))
    return { name: sheet.name, rows: sheet.rows.map((row) => Array.from({ length: width }, (_, c) => shown(row[c]))) }
  })
}

/**
 * What a column holds, after AppSheet's column types (https://support.google.com/appsheet/answer/10106435) and
 * Smartsheet's (https://help.smartsheet.com/articles/2480241-column-type-reference). It decides how a row's card and
 * detail show a cell, what a tap on it does and which input a form gives it. A rating is a number up to 5; a duration
 * a part of a day, as a spreadsheet keeps a time; a flag yes or no; a status a choice shown as a light, in its own
 * color when it names one; tags choices split by commas; a person "Ana Ruiz <ana@example.com>" or with a phone number;
 * a ref the name of a row in another sheet (`GridField.sheet`); the last five are written by the form: the next ID,
 * and when and by whom a row was added and last changed.
 */
export const COLUMN_TYPES = [
  'text', 'longtext', 'number', 'price', 'percent', 'rating', 'duration', 'date', 'datetime', 'time', 'yesno', 'flag', 'enum', 'status', 'tags',
  'color', 'email', 'phone', 'person', 'url', 'image', 'address', 'latlong', 'ref', 'parent', 'after', 'autoid', 'created', 'createdby', 'changed', 'changedby',
] as const
export type ColumnType = typeof COLUMN_TYPES[number]

/** Whether a column's cells are true or false. */
export const isYesNo = (type: ColumnType): boolean => type === 'yesno' || type === 'flag'
/** Whether a column's cells are days. */
export const isDay = (type: ColumnType): boolean => type === 'date' || type === 'datetime'
/** Whether a column's cells each name another row of its own sheet: the one a row is tucked under, or the one it starts after. */
export const isOwnRow = (type: ColumnType): boolean => type === 'parent' || type === 'after'
/** Whether a column's cells are each one of its choices. */
export const isChoice = (type: ColumnType): boolean => type === 'enum' || type === 'status'
/** A cell of tags as its tags. */
export const tagsOf = (text: string): string[] => text.split(',').map((tag) => tag.trim()).filter(Boolean)
/** A person's cell as a name and how to reach them: "Ana Ruiz <ana@example.com>". */
export function personOf(text: string): { name: string; contact: string } {
  const [, name = text, contact = ''] = /^(.*?)\s*<([^<>]+)>$/.exec(text) ?? []
  return { name: name || contact, contact }
}

/** A sheet's column: its header, its type, and its choices in the order they first appear (for a ref, the other sheet's rows by name). */
export interface GridColumn { name: string; type: ColumnType; options: string[] }

/** The column a row is known by: its first of text, as AppSheet labels one. */
export const labelColumn = (columns: readonly GridColumn[]): number => Math.max(0, columns.findIndex((column) => column.type === 'text'))

const TEXT_TYPES: readonly (readonly [ColumnType, RegExp])[] = [
  ['email', /^[^\s@]+@[^\s@]+\.[^\s@]+$/],
  ['image', /^https?:\/\/\S+\.(?:png|jpe?g|gif|webp|avif|svg)(?:[?#]\S*)?$/i],
  ['url', /^https?:\/\/\S+$/i],
  ['date', /^\d{4}-\d{2}-\d{2}$/],
  ['datetime', /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2})?$/],
  ['time', /^\d{1,2}:\d{2}(?::\d{2})?$/],
  ['latlong', /^-?\d{1,2}(?:\.\d+)?,\s*-?\d{1,3}(?:\.\d+)?$/],
  // With its country code, or as North America writes one, the form AppSheet recognizes.
  ['phone', /^(?:\+\d[\d\s().-]{6,18}|\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4})$/],
]

/** A column of numbers by its Excel number format: a share, an amount of money, a date or a time. */
function numberType(format: string | undefined): ColumnType {
  if (!format) return 'number'
  if (format.includes('%')) return 'percent'
  // "[$-409]" names a locale, as a date's format does; "[$€-407]" and a bare "$" are money.
  if (/[$€£¥]/.test(format.replace(/\[\$-[^\]]*\]/g, ''))) return 'price'
  // Text in quotes and brackets is not a date code.
  const codes = format.replace(/"[^"]*"|\[[^\]]*\]/g, '').toLowerCase()
  const day = /[yd]/.test(codes)
  const hour = /[hs]/.test(codes)
  return day && hour ? 'datetime' : day ? 'date' : hour ? 'time' : 'number'
}

/**
 * A sheet's columns, typed from its header and its cells the way AppSheet reads a sheet: `values` gives each cell's
 * value where a spreadsheet has calculated the sheet (a formula's result), and a column of numbers is typed by its
 * number format. A column named for an address is one, as in AppSheet. The type a person chose for a column
 * (`fields`) comes first; `sheets` are the grid's, where a ref finds its rows.
 */
export function gridColumns(sheet: GridSheet, values?: readonly (readonly GridCell[])[], sheets?: readonly GridSheet[]): GridColumn[] {
  const [header = [], ...rows] = sheet.rows
  const width = Math.max(0, ...sheet.rows.map((row) => row.length))
  const named = (from: GridSheet, label: number) => from.rows.slice(1).flatMap((row) => (row[label] === null || row[label] === undefined ? [] : [String(row[label])]))
  const columns = Array.from({ length: width }, (_, c): GridColumn => {
    const name = String(header[c] ?? '').trim() || columnLetter(c)
    const held = rows.map((row, r) => (isFormula(row[c]) ? values?.[r + 1]?.[c] ?? null : row[c] ?? null)).filter((value) => value !== null && value !== '')
    const texts = held.filter((value) => typeof value === 'string')
    const distinct = [...new Set(texts)]
    const all = (type: string) => held.length > 0 && held.every((value) => typeof value === type)
    const field = sheet.fields?.[name]
    const type: ColumnType = field?.type ?? (all('boolean') ? 'yesno'
      : all('number') ? numberType(sheet.formats?.[columnLetter(c)])
      : !all('string') ? 'text'
      : TEXT_TYPES.find(([, pattern]) => texts.every((value) => pattern.test(value)))?.[0]
        ?? (/address/i.test(name) ? 'address'
          : texts.some((value) => value.length > 120 || value.includes('\n')) ? 'longtext'
          // A few values that repeat are choices.
          : distinct.length < texts.length && distinct.length <= Math.max(2, texts.length / 2) ? 'enum'
          : 'text'))
    const linked = type === 'ref' ? sheets?.find((each) => each.name === field?.sheet) : undefined
    return {
      name, type,
      options: isChoice(type) ? distinct : type === 'tags' ? [...new Set(texts.flatMap(tagsOf))] : linked ? named(linked, labelColumn(gridColumns(linked))) : [],
    }
  })
  // A parent, and the row another starts after, is one of the sheet's own rows by name.
  const own = columns.some((column) => isOwnRow(column.type)) ? named(sheet, labelColumn(columns)) : []
  return columns.map((column) => (isOwnRow(column.type) ? { ...column, options: own } : column))
}

/**
 * How an open spreadsheet's rows show, after AppSheet's views (https://support.google.com/appsheet/answer/10106772) and
 * Smartsheet's board and timeline (https://help.smartsheet.com/articles/2483459-sheet-settings-table-board-and-timeline-view).
 */
export type RowView = 'cards' | 'board' | 'timeline' | 'workload' | 'gallery' | 'calendar' | 'map' | 'chart' | 'dashboard'

/** A view of its own for a sheet with a column of one of these types. */
const VIEW_COLUMNS: readonly (readonly [RowView, readonly ColumnType[]])[] = [
  ['chart', ['enum', 'status', 'number', 'price', 'percent']],
  ['calendar', ['date', 'datetime']],
  ['map', ['address', 'latlong']],
  ['gallery', ['image']],
]

/**
 * The views a sheet's columns give it: always its cards; a board where it has choices, a timeline where it has a start
 * and an end, a workload where it has people and a date, and a chart, a calendar, a map and a gallery where it has the
 * data for one; a dashboard of them, the board aside, when it has two or more.
 */
export function rowViews(columns: readonly GridColumn[]): RowView[] {
  const days = columns.filter((column) => isDay(column.type)).length
  const parts: RowView[] = [
    ...(days > 1 ? ['timeline' as const] : []), ...(days > 0 && columns.some((column) => column.type === 'person') ? ['workload' as const] : []),
    ...VIEW_COLUMNS.flatMap(([view, types]) => (columns.some((column) => types.includes(column.type)) ? [view] : [])),
  ]
  return ['cards', ...(columns.some((column) => isChoice(column.type)) ? ['board' as const] : []), ...parts, ...(parts.length > 1 ? ['dashboard' as const] : [])]
}

const DAY = 86_400_000
/** 1970-01-01 as a spreadsheet counts days, from 1899-12-30. */
const EPOCH = 25_569

/** The day a date, or a date and time, falls on ("2026-11-21"), from a cell a spreadsheet keeps as a number or as text; null when it is neither. */
export function cellDay(cell: GridCell | undefined): string | null {
  if (typeof cell === 'string') return /^\d{4}-\d{2}-\d{2}/.test(cell) ? cell.slice(0, 10) : null
  if (typeof cell !== 'number') return null
  const date = new Date(Math.round((cell - EPOCH) * DAY))
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10)
}

/** Text as a search compares it: without case or accents. */
export const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const NUMERIC = /^-?\d+(?:\.\d+)?$/

/** How a cell compares with a value a test gives: below 0 when it is less, 0 when they are the same. */
function compare(type: ColumnType, held: GridCell, tested: string | number | boolean, shown: string): number {
  if (isDay(type)) {
    // A day counted from today: "today", "today+7", "today-30".
    const from = /^today([+-]\d+)?$/i.exec(String(tested).trim())
    const day = from ? new Date(Date.now() + Number(from[1] ?? 0) * DAY).toLocaleDateString('en-CA') : typeof tested === 'number' ? cellDay(tested) ?? '' : String(tested).slice(0, 10)
    return (cellDay(held) ?? '').localeCompare(day)
  }
  const number = typeof tested === 'number' ? tested : NUMERIC.test(String(tested).trim()) ? Number(tested) : null
  if (typeof held === 'number' && number !== null) return held - number
  if (isYesNo(type)) return Number(held === true) - Number(tested === true || /^(?:yes|true)$/i.test(String(tested)))
  return fold(shown).localeCompare(fold(String(tested)))
}

/**
 * Whether a row passes every test: `value` gives its cell in a column (a formula's result) and `shown` what the cell
 * shows. A test names its column by its header; a date is compared by its day, and text without case or accents.
 */
export function rowMatches(
  where: readonly GridCondition[], columns: readonly GridColumn[], value: (column: number) => GridCell | undefined, shown: (column: number) => string,
): boolean {
  return where.every(({ column, op, value: tested }) => {
    const c = columns.findIndex((each) => fold(each.name) === fold(column))
    const type = columns[c]?.type
    if (!type) return false
    const held = value(c) ?? null
    const empty = held === null || held === ''
    if (op === 'empty' || op === 'filled') return empty === (op === 'empty')
    // An empty cell is no value at all, so it is only ever not the one tested.
    if (empty || tested === undefined) return op === '!='
    if (op === 'contains') return fold(shown(c)).includes(fold(String(tested)))
    const order = compare(type, held, tested, shown(c))
    switch (op) {
      case '=': return order === 0
      case '!=': return order !== 0
      case '>': return order > 0
      case '>=': return order >= 0
      case '<': return order < 0
      case '<=': return order <= 0
    }
  })
}

/** A row on a timeline: what it is known by, its first and last day counted from 1970-01-01, and the row it starts after, by name. */
export interface GridTask { name: string; start: number; end: number; after: string }

/** The day a cell falls on, counted from 1970-01-01; null when it holds no day. */
export function dayNumber(cell: GridCell | undefined): number | null {
  const day = cellDay(cell)
  return day ? Date.parse(day) / DAY : null
}

/** A cell's day moved by so many, as the cell keeps it: a number stays one, and text keeps its time. */
export function movedDay(cell: GridCell | undefined, days: number): GridCell | undefined {
  if (typeof cell === 'number') return cell + days
  const day = dayNumber(cell)
  return day === null || typeof cell !== 'string' ? cell : new Date((day + days) * DAY).toISOString().slice(0, 10) + cell.slice(10)
}

/**
 * Tasks once each that starts after another has made room for it: one that would start before the row it follows has
 * ended starts the day after and keeps its length, down the chain (Smartsheet's finish-to-start dependency:
 * https://help.smartsheet.com/articles/765727-enabling-dependencies-using-predecessors).
 */
export function pushed<Task extends GridTask>(tasks: readonly Task[]): Task[] {
  const moved = tasks.map((task) => ({ ...task }))
  // A round for each task settles the longest chain, and ends one that follows itself.
  for (const _ of moved) {
    for (const task of moved) {
      const before = moved.find((each) => each !== task && each.name === task.after)
      if (before && task.start <= before.end) Object.assign(task, { start: before.end + 1, end: before.end + 1 + task.end - task.start })
    }
  }
  return moved
}

/** The chain that sets the finish: of the tasks that start after another, the one that ends last, and each one before it back to the first (Smartsheet's critical path: https://help.smartsheet.com/articles/1979152-tracking-a-project-s-critical-path). */
export function criticalChain(tasks: readonly GridTask[]): GridTask[] {
  const chain: GridTask[] = []
  let task = tasks.reduce<GridTask | undefined>((last, each) => (each.after && (!last || each.end > last.end) ? each : last), undefined)
  while (task && !chain.includes(task)) {
    chain.push(task)
    const { after } = task
    task = tasks.find((each) => each.name === after)
  }
  return chain
}

/** One of a sheet's key numbers. */
export interface GridStat { label: string; value: string }

const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

/**
 * A sheet's key numbers over `rows`, after Smartsheet's sheet summary (https://help.smartsheet.com/articles/2478871-sheet-summary):
 * the total of each column of numbers, amounts and durations, the average of each share and rating, how many rows have
 * each yes or no, and, where rows can be done, how many aren't and are past the sheet's first date (`today` as "2026-11-21").
 */
export function sheetStats(sheet: GridSheet, columns: readonly GridColumn[], rows: readonly number[], value: (row: number, column: number) => GridCell | undefined, today: string): GridStat[] {
  const done = columns.findIndex((column) => column.type === 'yesno')
  const due = columns.findIndex((column) => isDay(column.type))
  const stats = columns.flatMap((column, c): GridStat[] => {
    const held = rows.map((r) => value(r, c))
    const numbers = held.filter((each) => typeof each === 'number')
    const sum = numbers.reduce((total, each) => total + each, 0)
    if (isYesNo(column.type)) return [{ label: column.name, value: `${held.filter((each) => each === true).length} of ${rows.length}` }]
    if (numbers.length === 0) return []
    if (column.type === 'percent') return [{ label: `Average ${column.name}`, value: `${Math.round((sum / numbers.length) * 100)}%` }]
    if (column.type === 'rating') return [{ label: `Average ${column.name}`, value: `${(sum / numbers.length).toFixed(1)} of 5` }]
    if (column.type === 'duration') return [{ label: `Total ${column.name}`, value: durationText(sum) }]
    if (column.type !== 'number' && column.type !== 'price') return []
    const currency = column.type === 'price' ? /[$€£¥]/.exec(sheet.formats?.[columnLetter(c)] ?? '')?.[0] ?? '' : ''
    return [{ label: `Total ${column.name}`, value: `${currency}${compact.format(sum)}` }]
  })
  if (done < 0 || due < 0) return stats
  const overdue = rows.filter((r) => value(r, done) !== true && (cellDay(value(r, due)) ?? today) < today).length
  return [...stats, { label: 'Overdue', value: String(overdue) }]
}

/** How a rule shows a cell. */
export interface CellTone { color: RuleColor; bold: boolean }

/** How each of a row's cells shows, by column, from the rules the row passes: a later rule's color wins, and any can make it bold. */
export function rowTones(
  rules: readonly GridRule[], columns: readonly GridColumn[], value: (column: number) => GridCell | undefined, shown: (column: number) => string,
): (CellTone | null)[] {
  const tones: (CellTone | null)[] = columns.map(() => null)
  for (const rule of rules) {
    if (!rowMatches(rule.where, columns, value, shown)) continue
    const formatted = rule.columns.map(fold)
    columns.forEach((column, c) => {
      if (formatted.length === 0 || formatted.includes(fold(column.name))) tones[c] = { color: rule.color, bold: !!rule.bold || !!tones[c]?.bold }
    })
  }
  return tones
}

/** A date, a time or both as a spreadsheet keeps one, in days with a time as a part of a day, from what an input gives ("2026-11-21", "09:30", "2026-11-21T09:30"). */
export function temporalSerial(type: 'date' | 'datetime' | 'time', text: string): number | null {
  const ms = Date.parse(type === 'time' ? `1970-01-01T${text}Z` : type === 'date' ? `${text}T00:00Z` : `${text.replace(' ', 'T')}Z`)
  return Number.isFinite(ms) ? ms / DAY + (type === 'time' ? 0 : EPOCH) : null
}

/** What an input takes for a date, a time or both that a spreadsheet keeps as a number. */
export function temporalText(type: 'date' | 'datetime' | 'time', serial: number): string {
  const iso = new Date(Math.round((type === 'time' ? serial % 1 : serial - EPOCH) * DAY)).toISOString()
  return type === 'date' ? iso.slice(0, 10) : type === 'time' ? iso.slice(11, 16) : iso.slice(0, 16)
}

/** A duration, kept as a part of a day, in hours and minutes ("1:30"), as Excel's "[h]:mm" shows one. */
export function durationText(days: number): string {
  const minutes = Math.round(days * 1440)
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`
}

/** A duration typed in hours and minutes ("1:30", or "2" for two hours) as a part of a day; null when it is neither. */
export function durationDays(text: string): number | null {
  const [hours = NaN, minutes = 0] = text.split(':').map(Number)
  return Number.isFinite(hours) && Number.isFinite(minutes) ? (hours * 60 + minutes) / 1440 : null
}

/** The ID after a column's last one: its number one higher and as wide ("INV-0007" gives "INV-0008"); "1" for the first. */
export function nextId(ids: readonly (GridCell | undefined)[]): string {
  const last = ids.filter((id) => /\d+$/.test(String(id ?? ''))).at(-1)
  return last === undefined ? '1' : String(last).replace(/\d+$/, (digits) => String(Number(digits) + 1).padStart(digits.length, '0'))
}

/** A sheet as CSV (RFC 4180): a cell with a comma, a quote or a line break is quoted. */
export function sheetCsv(rows: readonly (readonly string[])[]): string {
  return rows.map((row) => row.map((value) => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)).join(',')).join('\r\n')
}
