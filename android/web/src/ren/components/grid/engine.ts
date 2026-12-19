/**
 * The spreadsheet engine: Univer's open source sheets (Apache-2.0), loaded only when a grid opens (this module is a
 * lazy chunk). Univer ships each interface twice, for a mouse and for touch, and the mode is chosen before the editor
 * is made (https://docs.univer.ai/guides/sheets/getting-started/installation.md, "Mobile support"): a phone gets the
 * touch one, a computer the desktop one with its toolbar, formula bar and menus. The plugins are the free ones:
 * formulas, number formats, filter, sort, conditional formatting, data validation, find and replace, tables, links,
 * pictures, comments, notes and the crosshair. Charts, pivot tables and Excel import and export are in Univer's paid
 * packages (https://docs.univer.ai/server/license.md), so they are not here: a grid's Excel file is written by Ren's
 * backend.
 */
import {
  CellValueType,
  LifecycleService,
  LifecycleStages,
  LocaleType,
  mergeLocales,
  Univer,
  UniverInstanceType,
  type IWorkbookData,
} from '@univerjs/core'
import { FUniver } from '@univerjs/core/facade'
import { UniverDataValidationPlugin } from '@univerjs/data-validation'
import DataValidationEnUS from '@univerjs/data-validation/locale/en-US'
import DesignEnUS from '@univerjs/design/locale/en-US'
import { UniverDocsPlugin } from '@univerjs/docs'
import { UniverDocsDrawingPlugin } from '@univerjs/docs-drawing'
import { UniverDocsMobileUIPlugin, UniverDocsUIPlugin } from '@univerjs/docs-ui'
import DocsUIEnUS from '@univerjs/docs-ui/locale/en-US'
import { UniverDrawingPlugin } from '@univerjs/drawing'
import { UniverDrawingMobileUIPlugin, UniverDrawingUIPlugin } from '@univerjs/drawing-ui'
import DrawingUIEnUS from '@univerjs/drawing-ui/locale/en-US'
import { UniverFormulaEnginePlugin } from '@univerjs/engine-formula'
import { UniverRenderEnginePlugin } from '@univerjs/engine-render'
import { UniverFindReplaceMobileUIPlugin, UniverFindReplacePlugin } from '@univerjs/find-replace'
import FindReplaceEnUS from '@univerjs/find-replace/locale/en-US'
import { AUTO_FILL_APPLY_TYPE, UniverSheetsPlugin } from '@univerjs/sheets'
import { UniverSheetsConditionalFormattingPlugin } from '@univerjs/sheets-conditional-formatting'
import { UniverSheetsConditionalFormattingMobileUIPlugin, UniverSheetsConditionalFormattingUIPlugin } from '@univerjs/sheets-conditional-formatting-ui'
import SheetsConditionalFormattingUIEnUS from '@univerjs/sheets-conditional-formatting-ui/locale/en-US'
import { UniverSheetsCrosshairHighlightMobileUIPlugin, UniverSheetsCrosshairHighlightPlugin } from '@univerjs/sheets-crosshair-highlight'
import SheetsCrosshairHighlightEnUS from '@univerjs/sheets-crosshair-highlight/locale/en-US'
import { UniverSheetsDataValidationPlugin } from '@univerjs/sheets-data-validation'
import { UniverSheetsDataValidationMobileUIPlugin, UniverSheetsDataValidationUIPlugin } from '@univerjs/sheets-data-validation-ui'
import SheetsDataValidationUIEnUS from '@univerjs/sheets-data-validation-ui/locale/en-US'
import { UniverSheetsDrawingPlugin } from '@univerjs/sheets-drawing'
import { UniverSheetsDrawingMobileUIPlugin, UniverSheetsDrawingUIPlugin } from '@univerjs/sheets-drawing-ui'
import SheetsDrawingUIEnUS from '@univerjs/sheets-drawing-ui/locale/en-US'
import { UniverSheetsFilterPlugin } from '@univerjs/sheets-filter'
import { UniverSheetsFilterMobileUIPlugin, UniverSheetsFilterUIPlugin } from '@univerjs/sheets-filter-ui'
import SheetsFilterUIEnUS from '@univerjs/sheets-filter-ui/locale/en-US'
import { UniverSheetsFindReplaceMobileUIPlugin, UniverSheetsFindReplacePlugin } from '@univerjs/sheets-find-replace'
import { UniverSheetsFormulaPlugin } from '@univerjs/sheets-formula'
import { UniverSheetsFormulaMobileUIPlugin, UniverSheetsFormulaUIPlugin } from '@univerjs/sheets-formula-ui'
import SheetsFormulaUIEnUS from '@univerjs/sheets-formula-ui/locale/en-US'
import { UniverSheetsHyperLinkPlugin } from '@univerjs/sheets-hyper-link'
import { UniverSheetsHyperLinkMobileUIPlugin, UniverSheetsHyperLinkUIPlugin } from '@univerjs/sheets-hyper-link-ui'
import SheetsHyperLinkUIEnUS from '@univerjs/sheets-hyper-link-ui/locale/en-US'
import { UniverSheetsNotePlugin } from '@univerjs/sheets-note'
import { UniverSheetsNoteUIPlugin } from '@univerjs/sheets-note-ui'
import SheetsNoteUIEnUS from '@univerjs/sheets-note-ui/locale/en-US'
import { UniverSheetsNumfmtPlugin } from '@univerjs/sheets-numfmt'
import { UniverSheetsNumfmtMobileUIPlugin, UniverSheetsNumfmtUIPlugin } from '@univerjs/sheets-numfmt-ui'
import SheetsNumfmtUIEnUS from '@univerjs/sheets-numfmt-ui/locale/en-US'
import { UniverSheetsSortPlugin } from '@univerjs/sheets-sort'
import { UniverSheetsSortMobileUIPlugin, UniverSheetsSortUIPlugin } from '@univerjs/sheets-sort-ui'
import SheetsSortUIEnUS from '@univerjs/sheets-sort-ui/locale/en-US'
import { UniverSheetsTablePlugin } from '@univerjs/sheets-table'
import { UniverSheetsTableMobileUIPlugin, UniverSheetsTableUIPlugin } from '@univerjs/sheets-table-ui'
import SheetsTableUIEnUS from '@univerjs/sheets-table-ui/locale/en-US'
import { UniverSheetsThreadCommentPlugin } from '@univerjs/sheets-thread-comment'
import { UniverSheetsThreadCommentMobileUIPlugin, UniverSheetsThreadCommentUIPlugin } from '@univerjs/sheets-thread-comment-ui'
import SheetsThreadCommentUIEnUS from '@univerjs/sheets-thread-comment-ui/locale/en-US'
import { UniverSheetsMobileUIPlugin, UniverSheetsUIPlugin } from '@univerjs/sheets-ui'
import SheetsUIEnUS from '@univerjs/sheets-ui/locale/en-US'
import SheetsEnUS from '@univerjs/sheets/locale/en-US'
import { defaultTheme } from '@univerjs/themes'
import { UniverThreadCommentPlugin } from '@univerjs/thread-comment'
import { UniverThreadCommentMobileUIPlugin, UniverThreadCommentUIPlugin } from '@univerjs/thread-comment-ui'
import ThreadCommentUIEnUS from '@univerjs/thread-comment-ui/locale/en-US'
import { UniverMobileUIPlugin, UniverUIPlugin } from '@univerjs/ui'
import UIEnUS from '@univerjs/ui/locale/en-US'

import '@univerjs/engine-formula/facade'
import '@univerjs/ui/facade'
import '@univerjs/docs-ui/facade'
import '@univerjs/sheets/facade'
import '@univerjs/sheets-ui/facade'
import '@univerjs/sheets-formula/facade'
import '@univerjs/sheets-numfmt/facade'
import '@univerjs/sheets-filter/facade'
import '@univerjs/sheets-sort/facade'
import '@univerjs/sheets-data-validation/facade'

import '@univerjs/design/lib/index.css'
import '@univerjs/ui/lib/index.css'
import '@univerjs/docs-ui/lib/index.css'
import '@univerjs/sheets-ui/lib/index.css'
import '@univerjs/sheets-formula-ui/lib/index.css'
import '@univerjs/sheets-numfmt-ui/lib/index.css'
import '@univerjs/sheets-filter-ui/lib/index.css'
import '@univerjs/sheets-sort-ui/lib/index.css'
import '@univerjs/sheets-conditional-formatting-ui/lib/index.css'
import '@univerjs/sheets-data-validation-ui/lib/index.css'
import '@univerjs/find-replace/lib/index.css'
import '@univerjs/sheets-table-ui/lib/index.css'
import '@univerjs/sheets-hyper-link-ui/lib/index.css'
import '@univerjs/drawing-ui/lib/index.css'
import '@univerjs/sheets-drawing-ui/lib/index.css'
import '@univerjs/thread-comment-ui/lib/index.css'
import '@univerjs/sheets-thread-comment-ui/lib/index.css'
import '@univerjs/sheets-note-ui/lib/index.css'
import '@univerjs/sheets-crosshair-highlight/lib/index.css'

import { isChoice, isOwnRow, type ColumnType, type GridCell, type SheetReading } from '@/lib/grid'

/** Univer's palette with ren's volt (`blurple` in tailwind.config.ts) as its brand scale. */
const THEME = {
  ...defaultTheme,
  primary: {
    ...defaultTheme.primary,
    50: '#F5F6FE', 100: '#E9ECFE', 200: '#D3DAFE', 300: '#B3BDFF', 400: '#8D98FE',
    500: '#676AFE', 600: '#5543FF', 700: '#4533D8', 800: '#3429A7', 900: '#251F78',
  },
}

const LOCALES = mergeLocales(
  DesignEnUS, UIEnUS, DocsUIEnUS, SheetsEnUS, SheetsUIEnUS, SheetsFormulaUIEnUS, SheetsNumfmtUIEnUS,
  SheetsFilterUIEnUS, SheetsSortUIEnUS, SheetsConditionalFormattingUIEnUS, DataValidationEnUS,
  SheetsDataValidationUIEnUS, FindReplaceEnUS, SheetsTableUIEnUS, SheetsHyperLinkUIEnUS, DrawingUIEnUS,
  SheetsDrawingUIEnUS, ThreadCommentUIEnUS, SheetsThreadCommentUIEnUS, SheetsNoteUIEnUS, SheetsCrosshairHighlightEnUS,
)

/** What a spreadsheet is made of, apart from its interface. */
const MODELS = [
  UniverRenderEnginePlugin, UniverFormulaEnginePlugin, UniverDocsPlugin, UniverSheetsPlugin, UniverSheetsFormulaPlugin,
  UniverSheetsNumfmtPlugin, UniverSheetsFilterPlugin, UniverSheetsSortPlugin, UniverSheetsConditionalFormattingPlugin,
  UniverDataValidationPlugin, UniverSheetsDataValidationPlugin, UniverSheetsTablePlugin, UniverSheetsHyperLinkPlugin,
  UniverDrawingPlugin, UniverDocsDrawingPlugin, UniverSheetsDrawingPlugin, UniverThreadCommentPlugin,
  UniverSheetsThreadCommentPlugin, UniverSheetsNotePlugin,
]

/** Each part of the interface as Univer ships it for a mouse and for touch ("Plugin mapping" in its installation doc); notes have the one. */
const INTERFACES = [
  [UniverDocsUIPlugin, UniverDocsMobileUIPlugin], [UniverSheetsUIPlugin, UniverSheetsMobileUIPlugin],
  [UniverSheetsFormulaUIPlugin, UniverSheetsFormulaMobileUIPlugin], [UniverSheetsNumfmtUIPlugin, UniverSheetsNumfmtMobileUIPlugin],
  [UniverSheetsFilterUIPlugin, UniverSheetsFilterMobileUIPlugin], [UniverSheetsSortUIPlugin, UniverSheetsSortMobileUIPlugin],
  [UniverSheetsConditionalFormattingUIPlugin, UniverSheetsConditionalFormattingMobileUIPlugin],
  [UniverSheetsDataValidationUIPlugin, UniverSheetsDataValidationMobileUIPlugin], [UniverFindReplacePlugin, UniverFindReplaceMobileUIPlugin],
  [UniverSheetsFindReplacePlugin, UniverSheetsFindReplaceMobileUIPlugin], [UniverSheetsTableUIPlugin, UniverSheetsTableMobileUIPlugin],
  [UniverSheetsHyperLinkUIPlugin, UniverSheetsHyperLinkMobileUIPlugin], [UniverDrawingUIPlugin, UniverDrawingMobileUIPlugin],
  [UniverSheetsDrawingUIPlugin, UniverSheetsDrawingMobileUIPlugin], [UniverThreadCommentUIPlugin, UniverThreadCommentMobileUIPlugin],
  [UniverSheetsThreadCommentUIPlugin, UniverSheetsThreadCommentMobileUIPlugin], [UniverSheetsNoteUIPlugin, UniverSheetsNoteUIPlugin],
  [UniverSheetsCrosshairHighlightPlugin, UniverSheetsCrosshairHighlightMobileUIPlugin],
] as const

/** What an open spreadsheet holds, once its formulas have calculated: its workbook, each sheet read back, and the sheet in view. */
export interface GridReading { workbook: IWorkbookData; sheets: SheetReading[]; active: number }

export interface GridEngine {
  read: () => Promise<GridReading>
  /** Synchronous workbook snapshot used to flush dirty edits if an open spreadsheet unmounts abruptly. */
  snapshot: () => GridReading
  /** Bring the sheet at `sheet` into view. */
  show: (sheet: number) => void
  /** Lock the sheet at `sheet` so nothing in it can be changed, or unlock it. */
  lock: (sheet: number, locked: boolean) => Promise<void>
  /**
   * Give the cells under the header of the column at `column` what Univer has for its type: a dropdown of `options`
   * for a choice and a ref, one that takes several for tags, and Excel's "[h]:mm" for a duration; nothing for another.
   * (Its checkbox keeps 1 and 0, not the true and false a yes or no holds: `transformCheckboxValue` in its source.)
   */
  field: (sheet: number, column: number, type: ColumnType, options: readonly string[]) => void
  /**
   * Change the row at `row` of the sheet at `sheet`, or add one under its last where `row` is past it: `cells` go over
   * it, where a cell left undefined keeps what it holds. With `fill` the row above, where it is a row of data, is
   * filled down into it first, as dragging that row's corner does, so a new row has the formulas and the formats of
   * the rows above. null removes the row.
   */
  write: (sheet: number, row: number, cells: readonly (GridCell | undefined)[] | null, fill?: boolean) => Promise<void>
  dispose: () => void
}

function readOpenedWorkbook(opened: NonNullable<ReturnType<FUniver['getActiveWorkbook']>>): GridReading {
  const sheets = opened.getSheets()
  return {
    workbook: opened.save(),
    // A sheet's last row and column with content are -1 while it is empty.
    sheets: sheets.map((sheet) => {
      const range = sheet.getRange(0, 0, Math.max(1, sheet.getLastRow() + 1), Math.max(1, sheet.getLastColumn() + 1))
      const cells = range.getCellDatas()
      return {
        name: sheet.getSheetName(),
        formulas: range.getFormulas(),
        // A boolean the spreadsheet wrote or calculated is kept as 1 or 0 with the boolean type.
        values: range.getRawValues().map((row, r) => row.map((value, c) => (cells[r]?.[c]?.t === CellValueType.BOOLEAN ? value === 1 || value === true : value))),
        formats: range.getNumberFormats(),
        display: range.getDisplayValues(),
      }
    }),
    active: Math.max(0, sheets.findIndex((sheet) => sheet.getSheetId() === opened.getActiveSheet().getSheetId())),
  }
}

/**
 * Headless formula and number-format calculation without `UniverUIPlugin` or an off-screen DOM container.
 * Registers only the core formula/sheets/numfmt plugins and advances `LifecycleService` directly so
 * browser builds never deadlock waiting for a UI `Rendered` stage.
 */
export async function calculateWorkbook(workbook: Partial<IWorkbookData>): Promise<GridReading> {
  const univer = new Univer({
    locale: LocaleType.EN_US,
    locales: { [LocaleType.EN_US]: LOCALES },
  })
  try {
    univer.registerPlugin(UniverFormulaEnginePlugin)
    univer.registerPlugin(UniverSheetsPlugin)
    univer.registerPlugin(UniverSheetsFormulaPlugin)
    univer.registerPlugin(UniverSheetsNumfmtPlugin)
    univer.createUnit(UniverInstanceType.UNIVER_SHEET, workbook)
    const lifecycle = univer.__getInjector().get(LifecycleService)
    if (lifecycle.stage < LifecycleStages.Rendered) lifecycle.stage = LifecycleStages.Rendered
    if (lifecycle.stage < LifecycleStages.Steady) lifecycle.stage = LifecycleStages.Steady
    const api = FUniver.newAPI(univer)
    const opened = api.getActiveWorkbook()
    if (!opened) throw new Error('The spreadsheet did not open.')
    const formula = api.getFormula()
    const applied = formula.onCalculationResultApplied()
    formula.executeCalculation()
    await applied
    return readOpenedWorkbook(opened)
  } finally {
    univer.dispose()
  }
}

/** Open `workbook` as a spreadsheet in `container`, in the page's theme; `editable` false opens it to look at, not to change. */
export function openGrid(container: HTMLElement, workbook: Partial<IWorkbookData>, editable: boolean): GridEngine {
  const univer = new Univer({
    theme: THEME,
    darkMode: document.documentElement.classList.contains('dark'),
    locale: LocaleType.EN_US,
    locales: { [LocaleType.EN_US]: LOCALES },
  })
  // A finger is a coarse pointer (https://developer.mozilla.org/en-US/docs/Web/CSS/@media/pointer).
  const touch = window.matchMedia('(pointer: coarse)').matches ? 1 : 0
  MODELS.forEach((plugin) => univer.registerPlugin(plugin))
  univer.registerPlugin(touch ? UniverMobileUIPlugin : UniverUIPlugin, { container })
  INTERFACES.forEach((pair) => univer.registerPlugin(pair[touch]))
  univer.createUnit(UniverInstanceType.UNIVER_SHEET, workbook)
  const api = FUniver.newAPI(univer)
  const opened = api.getActiveWorkbook()
  if (!opened) {
    univer.dispose()
    throw new Error('The spreadsheet did not open.')
  }
  if (!editable) void opened.getWorkbookPermission().setPoint(api.Enum.WorkbookPermissionPoint.Edit, false)

  // Formulas calculate once the sheet has rendered; a read before that would find them empty.
  const rendered = new Promise<void>((resolve) => {
    api.addEvent(api.Event.LifeCycleChanged, ({ stage }) => { if (stage >= api.Enum.LifecycleStages.Rendered) resolve() })
  })

  return {
    read: async () => {
      await rendered
      // What is being typed into a cell counts, as it does when the cell is left.
      await opened.endEditingAsync(true)
      const formula = api.getFormula()
      const applied = formula.onCalculationResultApplied()
      formula.executeCalculation()
      await applied
      return readOpenedWorkbook(opened)
    },
    snapshot: () => {
      // `endEditingAsync` synchronously executes `SetCellEditVisibleOperation` before yielding.
      void opened.endEditingAsync(true)
      return readOpenedWorkbook(opened)
    },
    show: (index) => {
      const sheet = opened.getSheets()[index]
      if (sheet) opened.setActiveSheet(sheet)
    },
    lock: async (index, locked) => {
      const permission = opened.getSheets()[index]?.getWorksheetPermission()
      if (!permission) return
      if (!locked) return void await permission.unprotect()
      // A workbook opened again still holds its protection, but not what the protection forbids.
      if (!permission.isProtected()) await permission.protect()
      await permission.setReadOnly()
    },
    field: (index, column, type, options) => {
      const sheet = opened.getSheets()[index]
      if (!sheet) return
      const range = sheet.getRange(1, column, sheet.getMaxRows() - 1, 1)
      // Univer's data validation (https://docs.univer.ai/guides/sheets/features/data-validation).
      range.setDataValidation((isChoice(type) || type === 'tags' || type === 'ref' || isOwnRow(type)) && options.length > 0
        ? api.newDataValidation().requireValueInList([...options], type === 'tags').build() : null)
      if (type === 'duration') range.setNumberFormat('[h]:mm')
    },
    write: async (index, at, cells, fill = false) => {
      await rendered
      const sheet = opened.getSheets()[index]
      if (!sheet) return
      const row = Math.min(at, sheet.getLastRow() + 1)
      if (!cells) {
        sheet.deleteRow(row)
        return
      }
      if (row >= sheet.getMaxRows()) sheet.insertRowAfter(sheet.getMaxRows() - 1)
      if (fill && row > 1) {
        const width = sheet.getLastColumn() + 1
        await sheet.getRange(row - 1, 0, 1, width).autoFill(sheet.getRange(row - 1, 0, 2, width), AUTO_FILL_APPLY_TYPE.COPY)
      }
      cells.forEach((cell, c) => {
        if (cell === undefined) return
        const range = sheet.getRange(row, c)
        if (cell === null) range.clearContent()
        // Text stays the text it is: left to the spreadsheet, "2026-11-21" would become a number in a date format.
        else range.setValue(typeof cell === 'string' && !cell.startsWith('=') ? { v: cell, t: CellValueType.STRING, f: null, si: null, p: null } : cell)
      })
    },
    dispose: () => univer.dispose(),
  }
}
