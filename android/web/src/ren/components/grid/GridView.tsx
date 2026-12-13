/**
 * A spreadsheet in a page: what its sheets show, and the spreadsheet itself over the whole screen once it is opened
 * (`engine.ts`, which loads then), as its rows in a view its data gives it (`GridRows`) or as the sheet. Documents'
 * grid block and a Squad DataGrid run's page both draw it.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { IWorkbookData } from '@univerjs/core'
import { Download, Loader2, Maximize2, Pin, Sheet } from 'lucide-react'
import { BlockHeader } from '@/components/board/task-detail/editor/extensions/blocks/ui'
import { Button } from '@/components/ui/button'
import { useAgentUi } from '@/context/AgentUiContext'
import { API_BASE_URL } from '@/lib/api-base'
import { pinPage } from '@/lib/context-api'
import { NEXT, changedWorkbook, gridColumns, gridDisplay, gridWorkbook, isYesNo, normalizeGrid, opening, readGrid, recordChanges, rowViews, sheetCsv, withParts, type Grid, type GridValue, type RowView } from '@/lib/grid'
import { pageFromSource } from '@/lib/issue-attachments'
import { documentErrorMessage, exportGrid, parseDocumentsLibraryUrl, saveExported, saveFile } from '@/lib/project-documents'
import { isGuestUserId } from '@/lib/sign-in'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/authStore'
import { usePanelAgentStore } from '@/stores/panelAgentStore'
import { getProjectsState, projectsRequestFor } from '@/stores/projectsStore'
import { useTabStore } from '@/stores/tabStore'
import type { GridEngine, GridReading } from './engine'
import { GridRen, type OpenValue } from './GridRen'
import { GridRows, SheetTabs, type GridRowsValue } from './GridRows'
import { Cell, ROW_VIEWS } from './GridViews'

/** The rows a page shows of a sheet, its header among them; the rest are in the open spreadsheet. */
const PREVIEW_ROWS = 9

/** A cell that reads as a number, a date or an amount sits right, as a spreadsheet sets it. */
const numeric = (shown: string | undefined) => !!shown && /\d/.test(shown) && !/[a-z]/i.test(shown)

/** How an open spreadsheet shows: its rows in a view, or the sheet. */
type View = RowView | 'sheet'
const VIEWS: Record<View, { label: string; icon: typeof Sheet }> = { ...ROW_VIEWS, sheet: { label: 'Sheet', icon: Sheet } }

/** One spreadsheet at a time calculates off screen. */
let calculating: Promise<unknown> = Promise.resolve()

/** `workbook` once its formulas have calculated, read from a spreadsheet opened off screen. */
function calculate(workbook: Partial<IWorkbookData>): Promise<GridReading> {
  const reading = calculating.then(async () => {
    const { openGrid } = await import('./engine')
    const host = document.createElement('div')
    host.inert = true
    host.style.cssText = 'position:fixed;left:-10000px;top:0;width:800px;height:600px'
    document.body.appendChild(host)
    let engine: GridEngine | null = null
    try {
      engine = openGrid(host, workbook, false)
      return await engine.read()
    } finally {
      engine?.dispose()
      host.remove()
    }
  })
  calculating = reading.catch(() => undefined)
  return reading
}

export function GridView({ value, editable, onChange, children }: {
  value: GridValue
  /** Whether the open spreadsheet can be changed. */
  editable: boolean
  /** The grid once a spreadsheet has calculated it, and after each change made in the open spreadsheet (`edited`). */
  onChange?: ((value: GridValue, edited: boolean) => void) | undefined
  /** The block's own actions, beside the title. */
  children?: ReactNode
}) {
  const [current, setCurrent] = useState(value)
  const who = useAuthStore((state) => state.user?.name ?? '')
  useEffect(() => setCurrent(value), [value])
  const [open, setOpen] = useState(false)
  // A page just made as a spreadsheet opens on what an empty sheet starts from (ready sheets, a file), not on the sheet.
  const fresh = useRef(false)
  const [tab, setTab] = useState(0)
  const changed = useRef(onChange)
  changed.current = onChange

  // A grid as an agent wrote it shows as written until a spreadsheet has calculated it: formulas as their results,
  // numbers in their formats.
  useEffect(() => {
    if (current.display) return undefined
    let stale = false
    calculate(gridWorkbook(current.grid)).then((reading) => {
      if (stale) return
      const next = { ...current, display: readGrid(current.grid.title, reading.sheets).display }
      setCurrent(next)
      changed.current?.(next, false)
    }, () => undefined)
    return () => { stale = true }
  }, [current])

  const sheets = current.display ?? gridDisplay(current.grid)
  const sheet = sheets[Math.min(tab, sheets.length - 1)]
  const rows = sheet?.rows ?? []
  const written = current.grid.sheets[Math.min(tab, sheets.length - 1)]
  const columns = written ? gridColumns(written, undefined, current.grid.sheets) : []
  const shown = rows.slice(0, PREVIEW_ROWS)
  const more = rows.length - PREVIEW_ROWS
  // A header sits with its column's first cell.
  const right = (rows[1] ?? []).map(numeric)
  // The open spreadsheet is a step in the tab's history, so Back closes it.
  const show = () => {
    window.history.pushState(null, '')
    setOpen(true)
  }
  // A pinned spreadsheet, opened from Applications, and a page just made as a spreadsheet open at once.
  useEffect(() => {
    const tabs = useTabStore.getState()
    if (opening.page !== NEXT && (!opening.page || opening.page !== tabs.tabs.find((each) => each.id === tabs.activeTabId)?.url)) return
    fresh.current = opening.page === NEXT
    opening.page = ''
    show()
  }, [])

  return <>
    <BlockHeader icon={<Sheet className="size-4" />} title={current.grid.title}
      subtitle={`${sheets.length === 1 ? '' : `${sheets.length} sheets · `}${Math.max(0, rows.length - 1)} ${rows.length === 2 ? 'row' : 'rows'}`}>
      {children}
    </BlockHeader>
    {sheets.length > 1 && <SheetTabs label="Sheets" names={sheets.map((each) => each.name)} active={tab} onShow={setTab} />}
    <div className="cursor-pointer overflow-x-auto scrollbar-thin" onClick={show}>
      {rows.length > 0
        ? (
          // A grid of its own, not a <table>: inside the editor a table takes the editor's table styles.
          <div role="table" aria-label={sheet?.name} className="grid w-max min-w-full text-[12.5px] leading-5 tabular-nums"
            style={{ gridTemplateColumns: `repeat(${rows[0]?.length ?? 0}, auto)` }}>
            {shown.map((row, r) => (
              <div key={r} role="row" className="contents">
                {row.map((cell, c) => (
                  <div key={c} role={r === 0 ? 'columnheader' : 'cell'}
                    className={cn('max-w-60 truncate px-3', r < shown.length - 1 && 'border-b border-surface-200 dark:border-surface-800',
                      (r === 0 ? right[c] : numeric(cell)) ? 'text-right' : 'text-left',
                      r === 0
                        ? 'bg-surface-50 py-2 text-[11px] font-semibold uppercase tracking-wide text-ink-muted dark:bg-surface-850 dark:text-ink-inverse-muted'
                        : 'min-h-9 py-2 text-ink-secondary dark:text-ink-inverse-secondary', r > 0 && c === 0 && 'font-medium text-ink dark:text-ink-inverse')}>
                    {/* A formula shows its result as the spreadsheet calculated it; a cell as written shows by its column's type. */}
                    {r === 0 || !columns[c] ? cell : <Cell column={columns[c]} text={cell} value={isYesNo(columns[c].type) ? cell === 'TRUE' : written?.rows[r]?.[c]} />}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )
        : <p className="px-3 py-6 text-center text-[13px] text-muted-foreground">This sheet is empty.</p>}
    </div>
    <div className="flex items-center justify-between gap-2 border-t border-surface-200 px-3 py-1.5 dark:border-surface-800">
      <p className="truncate text-[12px] text-muted-foreground">{more > 0 ? `${more} more ${more === 1 ? 'row' : 'rows'}` : ''}</p>
      <Button type="button" size="sm" variant="outline" className="h-8 shrink-0 gap-1.5 rounded-full" onClick={show}>
        <Maximize2 className="!size-3.5" />Open spreadsheet
      </Button>
    </div>
    {open && (
      <OpenGrid value={current} editable={editable} cards={fresh.current} onClose={(reading, title, kept) => {
        setOpen(false)
        fresh.current = false
        if (!reading) return
        const { grid, display } = readGrid(title, reading.sheets)
        const next = { grid: withParts(grid, kept), display, workbook: recordChanges(reading.workbook, current, grid, who, new Date().toISOString()) }
        setCurrent(next)
        changed.current?.(next, true)
      }} />
    )}
  </>
}

/**
 * The spreadsheet over the whole screen, under Univer's own menus (its z-indexes start at 1001): its rows as cards
 * over the sheet, or the sheet. Done and Back both close it; an editable one then answers what it holds, the title it
 * was given and what its sheets keep beside their cells. It is out of the window's drag strip (`no-drag`): Electron's
 * draggable areas ignore all pointer events, and `no-drag` turns them back on
 * (https://www.electronjs.org/docs/latest/tutorial/custom-window-interactions). It leaves the agent panel its width
 * while the panel is open, so Ren shows beside the row it was asked about. Ren is asked from a line under the title
 * (`GridRen`), and a spreadsheet it answers with opens in this one's place.
 */
function OpenGrid({ value, editable, cards, onClose }: {
  value: GridValue
  editable: boolean
  /** Starts on its rows' cards even with no rows yet. */
  cards: boolean
  onClose: (reading: GridReading | null, title: string, kept: Grid) => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const engine = useRef<GridEngine | null>(null)
  // What is open: the page's spreadsheet, then each one Ren answered with or Undo put back.
  const [source, setSource] = useState<GridValue & { active?: number }>(value)
  const [title, setTitle] = useState(value.grid.title)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState<'csv' | 'xlsx' | 'closing' | null>(null)
  const [error, setError] = useState('')
  // A sheet with rows opens as its cards; an empty one as the sheet, to type its header into.
  const [view, setView] = useState<View>(() => (cards || value.grid.sheets.some((sheet) => sheet.rows.length > 1) ? 'cards' : 'sheet'))
  const [held, setHeld] = useState<GridRowsValue | null>(null)
  // The views the sheet in view gives its rows, kept while the sheet shows.
  const [views, setViews] = useState<readonly RowView[]>(['cards'])
  const shown: View = view === 'sheet' || views.includes(view) ? view : 'cards'
  const rows = shown !== 'sheet'
  const tabs: readonly View[] = [...views, 'sheet']
  const leave = useRef<() => boolean>(() => false)
  // What each sheet keeps beside its cells, which the spreadsheet doesn't hold: its fields, slices, color rules, bots, buttons and lock.
  const parts = useRef(value.grid)
  const { isPanelOpen } = useAgentUi()
  const panelWidth = usePanelAgentStore((state) => state.panelWidth)
  // A signed-in account pins the spreadsheet of the page its tab names.
  const userId = useAuthStore((state) => state.isAuthenticated ? state.user?.id ?? '' : '')
  const page = useTabStore((state) => {
    const url = state.tabs.find((each) => each.id === state.activeTabId)?.url ?? ''
    return parseDocumentsLibraryUrl(url)?.documentId ?? pageFromSource(url)?.documentId ?? null
  })
  const [kept, setKept] = useState(false)

  useEffect(() => {
    let closed = false
    import('./engine').then(({ openGrid }) => {
      if (closed || !host.current) return
      const opened = openGrid(host.current, source.workbook ?? gridWorkbook(source.grid, source.display), editable)
      source.grid.sheets.forEach((sheet, index) => {
        // A workbook made from the grid, or from one Ren, a ready sheet or a file changed, has not all the spreadsheet
        // gives a column by its type; one kept as it was calculated has.
        if (editable && !(source.workbook && source.display)) gridColumns(sheet, undefined, source.grid.sheets).forEach((column, c) => opened.field(index, c, column.type, column.options))
        if (sheet.locked) void opened.lock(index, true)
      })
      if (source.active) opened.show(source.active)
      engine.current = opened
      setReady(true)
    }).catch(() => setError('The spreadsheet could not open.'))
    return () => {
      closed = true
      const opened = engine.current
      engine.current = null
      // Univer unmounts a React root of its own, which React refuses while it is rendering this one.
      if (opened) queueMicrotask(() => opened.dispose())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- opened on what the grid held then
  }, [source])

  // The rows show what the spreadsheet holds: read as they come into view, and after each row they write.
  const read = async () => {
    const reading = await engine.current?.read()
    if (!reading) return
    const { grid, values, display } = readGrid(title, reading.sheets)
    const next = { grid: withParts(grid, parts.current), values, display, active: reading.active, workbook: reading.workbook }
    const sheet = next.grid.sheets[next.active]
    setHeld(next)
    setViews(sheet ? rowViews(gridColumns(sheet, next.values[next.active], next.grid.sheets)) : ['cards'])
  }
  useEffect(() => {
    if (!ready || !rows) return setHeld(null)
    read().catch(() => setError('The spreadsheet could not be read.'))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read when the rows come into view
  }, [ready, rows])

  /** The spreadsheet as it is now and its sheet in view, for Ren to read and for Undo to put back. */
  const now = async (): Promise<OpenValue | null> => {
    const reading = await engine.current?.read()
    if (!reading) return null
    const { grid, display } = readGrid(title, reading.sheets)
    return { grid: withParts(grid, parts.current), display, workbook: reading.workbook, active: reading.active }
  }
  /** Open another spreadsheet in this one's place, on the sheet that was in view. */
  const reopen = (next: GridValue, active: number) => {
    parts.current = next.grid
    setTitle(next.grid.title)
    setReady(false)
    setSource({ ...next, active })
  }

  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const back = () => {
      // A row or the form over the cards closes first.
      if (leave.current()) return
      const opened = engine.current
      if (!editable || !opened) return close.current(null, title, parts.current)
      setBusy('closing')
      opened.read().then((reading) => close.current(reading, title, parts.current), () => {
        // What the spreadsheet holds is not in the page yet, so it stays open.
        window.history.pushState(null, '')
        setBusy(null)
        setError('The spreadsheet could not be saved to the page.')
      })
    }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [editable, title])

  const download = async (format: 'csv' | 'xlsx') => {
    const opened = engine.current
    if (!opened) return
    setBusy(format)
    setError('')
    try {
      const reading = await opened.read()
      const { grid, values, display } = readGrid(title, reading.sheets)
      const sheet = display[reading.active]
      if (format === 'csv') {
        saveFile(`${display.length > 1 && sheet ? `${grid.title} - ${sheet.name}` : grid.title}.csv`,
          // The byte order mark tells Excel the file is UTF-8.
          new Blob(['﻿', sheetCsv(sheet?.rows ?? [])], { type: 'text/csv;charset=utf-8' }))
      } else {
        const userId = getProjectsState().userId
        if (!userId) throw new Error()
        saveExported(await exportGrid(projectsRequestFor(userId), grid, values))
      }
    } catch (err) {
      setError(documentErrorMessage(err, 'The spreadsheet could not be downloaded.'))
    } finally {
      setBusy(null)
    }
  }

  // Univer floats its cards (a comment, a note, a dropdown) in a layer of its own that it adds to the end of the page
  // (`portalContainer` in its workbench), stacked from 90 up; that layer goes above this one.
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={title} style={{ right: isPanelOpen ? panelWidth : 0 }}
      className="no-drag fixed inset-0 z-[1000] flex flex-col bg-surface-0 font-sans text-ink dark:bg-surface-900 dark:text-ink-inverse [&~div[dir]]:relative [&~div[dir]]:z-[1001]">
      <div className="flex h-12 shrink-0 items-center gap-1 border-b border-surface-200 px-2 dark:border-surface-800">
        {editable
          ? <input aria-label="Spreadsheet title" value={title} maxLength={120} onChange={(event) => setTitle(event.target.value)}
              className="min-w-0 flex-1 truncate rounded-md bg-transparent px-1.5 py-1 font-display text-lg font-bold tracking-tight outline-none focus:bg-surface-100 dark:focus:bg-surface-800" />
          : <p className="min-w-0 flex-1 truncate px-1.5 font-display text-lg font-bold tracking-tight">{title}</p>}
        {error && <p role="alert" className="min-w-0 truncate text-[12px] text-red-600 dark:text-red-400">{error}</p>}
        {page && !isGuestUserId(userId) && (
          <Button type="button" size="sm" variant="ghost" className="h-8 gap-1.5 rounded-full px-2.5" disabled={kept}
            title="Keep this spreadsheet under Applications, to open like an app"
            onClick={() => pinPage(API_BASE_URL, userId, title.trim() || 'Spreadsheet', page).then(() => setKept(true),
              (cause) => setError(documentErrorMessage(cause, 'The spreadsheet could not be pinned.')))}>
            <Pin />{kept ? 'Pinned' : 'Pin'}
          </Button>
        )}
        {(['csv', 'xlsx'] as const).map((format) => (
          <Button key={format} type="button" size="sm" variant="ghost" className="h-8 gap-1.5 rounded-full px-2.5"
            disabled={!ready || busy !== null} onClick={() => void download(format)}
            title={format === 'csv' ? 'Download the sheet in view as CSV' : 'Download every sheet as an Excel file, formulas included'}>
            {busy === format ? <Loader2 className="animate-spin" /> : <Download />}{format === 'csv' ? 'CSV' : 'Excel'}
          </Button>
        ))}
        <Button type="button" size="sm" className="h-8 rounded-full" disabled={busy !== null} onClick={() => window.history.back()}>
          {busy === 'closing' ? <Loader2 className="animate-spin" /> : null}{editable ? 'Done' : 'Close'}
        </Button>
      </div>
      {editable && <GridRen read={now} onGrid={reopen} />}
      {/* The views: along the bottom of a phone, under the title on a wider screen. */}
      <div role="tablist" aria-label="Views" className="order-last flex h-12 shrink-0 overflow-x-auto border-t border-surface-200 scrollbar-none dark:border-surface-800 sm:order-none sm:h-11 sm:items-center sm:gap-1 sm:border-b sm:border-t-0 sm:px-2">
        {tabs.map((id) => {
          const { label, icon: Icon } = VIEWS[id]
          return <button key={id} type="button" role="tab" aria-selected={shown === id} onClick={() => setView(id)}
            className={cn('flex flex-auto shrink-0 flex-col items-center justify-center gap-0.5 px-1.5 text-[11px] font-medium transition-colors duration-150 sm:h-8 sm:flex-none sm:flex-row sm:gap-1.5 sm:rounded-lg sm:px-3 sm:text-[13px]',
              shown === id
                ? 'text-blurple-600 dark:text-blurple-400 sm:bg-blurple-50 dark:sm:bg-blurple-400/10'
                : 'text-ink-muted hover:text-ink dark:text-ink-inverse-muted dark:hover:text-ink-inverse')}>
            <Icon className="size-4" />{label}
          </button>
        })}
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {/* Univer layers its toolbar, canvas and floating keys by z-index; isolated, they stay under the cards. Its
            phone layout keeps its height when the area shrinks by a keyboard's (MobileWorkbench), so the area clips it
            and the views' bar below stays clear. */}
        <div ref={host} className={cn('absolute inset-0 isolate', rows && 'invisible')} />
        {rows && (
          <div className="absolute inset-0 flex flex-col bg-surface-0 dark:bg-surface-900">
            {held && (
              <GridRows value={held} view={shown} editable={editable} leave={leave}
                onShow={(sheet) => {
                  engine.current?.show(sheet)
                  read().catch(() => setError('The spreadsheet could not be read.'))
                }}
                onWrite={async (row, cells, fill, sheet = held.active) => {
                  await engine.current?.write(sheet, row, cells, fill)
                  await read()
                }}
                onGrid={(sheet) => void now().then((open) => {
                  const grid = open && normalizeGrid({ ...open.grid, sheets: open.grid.sheets.map((each, index) => (index === open.active ? sheet : each)) })
                  if (open && grid) reopen({ grid, display: null, workbook: changedWorkbook(grid, open.grid, open.workbook) }, open.active)
                })}
                onSheet={(sheet) => {
                  const grid = { ...held.grid, sheets: held.grid.sheets.map((each, index) => (index === held.active ? sheet : each)) }
                  const before = held.grid.sheets[held.active]
                  const was = before ? gridColumns(before, held.values[held.active], held.grid.sheets) : []
                  const columns = gridColumns(sheet, held.values[held.active], grid.sheets)
                  parts.current = grid
                  // The spreadsheet gives a column whose type changed what goes with its new one, before a lock forbids it.
                  columns.forEach((column, c) => { if (column.type !== was[c]?.type) engine.current?.field(held.active, c, column.type, column.options) })
                  void engine.current?.lock(held.active, !!sheet.locked)
                  setHeld({ ...held, grid })
                  setViews(rowViews(columns))
                }} />
            )}
          </div>
        )}
        {(!ready || (rows && !held)) && !error && <Loader2 className="absolute left-1/2 top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 animate-spin text-muted-foreground" />}
      </div>
    </div>,
    document.body,
  )
}
