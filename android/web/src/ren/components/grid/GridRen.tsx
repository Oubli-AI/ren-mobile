/**
 * Oubli in the open spreadsheet: one line to ask in, with a photo or a file for Oubli to read. The ask goes to Oubli's own
 * chat (`destination: "panel"`) with the spreadsheet as it is now. A spreadsheet in the answer takes the open one's
 * place at once, the sheets it left alone as they were (`changedWorkbook`), and Undo puts the old one back; words in
 * the answer show under the line.
 */
import { useRef, useState } from 'react'
import type { IWorkbookData } from '@univerjs/core'
import { ArrowUp, Paperclip, Sparkles, Square, Undo2, X } from 'lucide-react'
import { nanoid } from 'nanoid'
import { MessageResponse } from '@/components/ai-elements/message'
import { LiveText } from '@/components/search/primitives'
import { Button } from '@/components/ui/button'
import { useRonRun } from '@/hooks/useRonRun'
import { changedWorkbook, gridAnswer, gridAsk, gridMarkdown, type GridValue } from '@/lib/grid'
import type { PromptAttachment } from '@/lib/prompt-attachments'
import { ronSegments, ronSessionId } from '@/lib/ron-run'

const SUGGESTIONS = ['Track my job applications', 'Clean up this sheet', 'What stands out here?', 'Add a chart of this']
/** A picture goes to Oubli no longer than this on a side: a phone's photo is over the 5 MB the server takes. */
const PICTURE_SIDE = 2000
const ROUND = 'size-8 shrink-0 rounded-full'

/** A picture as Oubli takes one: a JPEG's data URL. */
async function picture(file: File): Promise<string> {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, PICTURE_SIDE / Math.max(image.width, image.height))
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(image.width * scale), height: Math.round(image.height * scale) })
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.85)
}

/** An open spreadsheet as read: what a page keeps of it, with its workbook, and its sheet in view. */
export type OpenValue = GridValue & { workbook: IWorkbookData; active: number }

export function GridRen({ read, onGrid }: {
  /** The open spreadsheet as it is now, and its sheet in view. */
  read: () => Promise<OpenValue | null>
  /** Put a spreadsheet in the open one's place. */
  onGrid: (value: GridValue, active: number) => void
}) {
  const ren = useRonRun('panel')
  // One conversation while the spreadsheet is open, so Oubli knows what it was asked before.
  const session = useRef(ronSessionId('grid', nanoid(12)))
  const picker = useRef<HTMLInputElement>(null)
  const [ask, setAsk] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [words, setWords] = useState('')
  const [before, setBefore] = useState<OpenValue | null>(null)

  const send = async (asked: string) => {
    const now = await read()
    if (!now || ren.running) return
    setAsk('')
    setFile(null)
    setWords('')
    setBefore(null)
    const seen = !!file?.type.startsWith('image/')
    const held = file ? await (seen ? picture(file) : file.text()).catch(() => null) : ''
    if (held === null) return setWords('That file could not be read.')
    const attached: PromptAttachment[] = [{ id: nanoid(8), kind: 'document', title: now.grid.title, text: gridMarkdown(now.grid), source: 'The open spreadsheet' }]
    if (file && !seen) attached.push({ id: nanoid(8), kind: 'file', title: file.name, text: held })
    const final = await ren.start({
      sessionId: session.current, message: gridAsk(asked, now.grid.sheets[now.active]?.name ?? ''), promptAttachments: attached, ...(seen ? { screenFrame: held } : {}),
    })
    if (final?.status !== 'completed') return
    const answer = gridAnswer(ronSegments(final).map((segment) => (segment.kind === 'text' ? segment.text : '')).join('\n'))
    const open = answer.grid && await read()
    if (answer.grid && open) {
      setBefore(open)
      onGrid({ grid: answer.grid, display: null, workbook: changedWorkbook(answer.grid, open.grid, open.workbook) }, open.active)
    }
    setWords(answer.words || 'Done.')
  }
  const said = ask.trim() || (file ? 'Put this into rows.' : '')

  return (
    <div className="shrink-0 border-b border-surface-200 dark:border-surface-800">
      <form className="relative flex h-11 items-center gap-2 px-3" onSubmit={(event) => { event.preventDefault(); if (said) void send(said) }}>
        <Sparkles className="size-4 shrink-0 text-blurple-600 dark:text-blurple-400" />
        {file && (
          <button type="button" title="Remove" onClick={() => setFile(null)}
            className="flex h-7 max-w-40 shrink-0 items-center gap-1 rounded-full bg-blurple-50 px-2.5 text-[12px] font-medium text-blurple-700 dark:bg-blurple-400/10 dark:text-blurple-300">
            <span className="truncate">{file.name}</span><X className="size-3 shrink-0" />
          </button>
        )}
        <input aria-label="Ask Oubli" value={ask} onChange={(event) => setAsk(event.target.value)} disabled={ren.running}
          placeholder={ren.running ? '' : file ? 'Say what to do with it, or just send' : 'Ask Oubli to build, fill, fix or answer'}
          className="peer h-full min-w-0 flex-1 bg-transparent text-[13.5px] outline-none focus-visible:ring-0 focus-visible:ring-offset-0 placeholder:text-ink-muted dark:placeholder:text-ink-inverse-muted" />
        {ren.running && <span className="pointer-events-none absolute left-9 text-[13.5px]"><LiveText>Oubli is working on it</LiveText></span>}
        {/* What to ask, under the line while it is empty and has the cursor; a tap asks it. */}
        {!file && (
          <div className="absolute inset-x-0 top-full z-10 hidden gap-1.5 overflow-x-auto border-b border-surface-200 bg-surface-0 px-3 py-2 scrollbar-none peer-focus:peer-placeholder-shown:flex dark:border-surface-800 dark:bg-surface-900">
            {SUGGESTIONS.map((each) => (
              <button key={each} type="button" onPointerDown={(event) => event.preventDefault()} onClick={() => void send(each)}
                className="h-7 shrink-0 rounded-full border border-surface-200 px-3 text-[12px] font-medium text-ink-secondary transition-colors hover:border-blurple-600 hover:text-blurple-700 dark:border-surface-700 dark:text-ink-inverse-secondary dark:hover:text-blurple-300">
                {each}
              </button>
            ))}
          </div>
        )}
        <input ref={picker} type="file" hidden accept="image/*,.csv,.tsv,.txt,.md,.json"
          onChange={(event) => { setFile(event.target.files?.[0] ?? null); event.target.value = '' }} />
        <Button type="button" size="icon" variant="ghost" className={ROUND} title="A photo or a file for Oubli to read" disabled={ren.running} onClick={() => picker.current?.click()}><Paperclip /></Button>
        {ren.running
          ? <Button type="button" size="icon" className={ROUND} title="Stop" onClick={() => void ren.stop()}><Square className="fill-current" /></Button>
          : <Button type="submit" size="icon" className={ROUND} title="Ask Oubli" disabled={!said}><ArrowUp /></Button>}
      </form>
      {(words || before || ren.error) && (
        <div className="flex items-start gap-2 px-3 pb-2.5 pl-9">
          {ren.error
            ? <p role="alert" className="min-w-0 flex-1 text-[13px] text-red-600 dark:text-red-400">{ren.error}</p>
            : <MessageResponse className="prose prose-sm dark:prose-invert max-w-none max-h-44 min-w-0 flex-1 overflow-y-auto text-[13px] scrollbar-thin" mode="static">{words}</MessageResponse>}
          {before && (
            <Button type="button" size="sm" variant="outline" className="h-7 shrink-0 gap-1.5 rounded-full" onClick={() => { onGrid(before, before.active); setBefore(null); setWords('') }}>
              <Undo2 className="!size-3.5" />Undo
            </Button>
          )}
          <Button type="button" size="icon" variant="ghost" className="size-7 shrink-0 rounded-full" title="Close" onClick={() => { setWords(''); setBefore(null); ren.reset() }}><X /></Button>
        </div>
      )}
    </div>
  )
}
