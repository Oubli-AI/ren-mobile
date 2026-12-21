import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { OubliIcon } from '@/components/brand'
import type { Editor } from '@tiptap/react'
import { nanoid } from 'nanoid'
import { CornerDownRight, Loader2, Monitor, Replace, RotateCcw, Square, Target, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Attachments } from '@/components/ai-elements/attachments'
import { Message, MessageContent } from '@/components/ai-elements/message'
import { MessageResponse } from '@/components/ai-elements/message'
import { ChainOfThought, ChainOfThoughtContent, ChainOfThoughtHeader } from '@/components/ai-elements/chain-of-thought'
import { MessageBubble } from '@/components/agent-panel/AgentPanel'
import { PromptAttachmentCard, SentAttachments } from '@/components/agent-panel/PromptAttachments'
import { WorkflowDiagram } from '@/components/workflow/WorkflowCanvas'
import { AssistField } from '@/components/shared/TextAssist'
import { documentContent, hasDraft, unwrapMarkdown, type DocNode } from '@/lib/document-ron'
import { insertionTarget } from '@/lib/document-placement'
import type { PromptAttachment } from '@/lib/prompt-attachments'
import { draftParts, type DraftTurn } from '@/lib/ron-draft'
import type { RonSegment } from '@/lib/ron-run'
import { workflowOutline } from '@/lib/workflow'
import { cn } from '@/lib/utils'

/** Who answers: the Document Agent (pages) or the issue's own agent (descriptions). */
export interface DraftAgent {
  turns: DraftTurn[]
  running: boolean
  error: string | null
  /** A request (first turn, optionally in Goal mode) or feedback on the last draft (Try again). */
  send: (ask: string, kind: 'request' | 'feedback', goal: boolean, attachments?: PromptAttachment[]) => Promise<void>
  stop: () => Promise<void>
}

const NO_SUPERSEDED: ReadonlySet<string> = new Set()
const noUiAction = () => {}

/** The Agent Panel's composer card. */
const composerClass = 'ron-field relative rounded-2xl border px-4 pt-3 pb-2.5 transition-all duration-200 bg-surface-0 dark:bg-surface-850/90 border-surface-200 dark:border-surface-700/80 shadow-[0_4px_20px_-4px_rgb(26_25_23/0.06)] dark:shadow-[0_8px_24px_-6px_rgb(0_0_0/0.35)] focus-within:border-blurple-600/50 focus-within:shadow-[0_0_0_3px_rgb(169_83_46/0.12),0_8px_24px_-6px_rgb(26_25_23/0.12)] dark:focus-within:border-blurple-400/50'
const composerInput = 'w-full min-w-0 resize-none bg-transparent py-1 text-[14px] leading-relaxed placeholder:text-ink-muted/60 outline-none disabled:opacity-60 min-h-[52px] max-h-40'
const sendClass = 'shrink-0 rounded-xl bg-ink dark:bg-ink-inverse text-white dark:text-surface-900 px-3.5 h-8 text-xs font-semibold shadow-sm transition-all hover:opacity-90 disabled:opacity-30'

/** The draft Ron wrote: Markdown and drawn workflows, as the panel renders an answer. */
function DraftView({ segments, streaming }: { segments: RonSegment[]; streaming: boolean }) {
  return (
    <Message from="assistant">
      <MessageContent variant="flat" className="min-w-0 w-full space-y-3">
        {segments.map((segment, index) => segment.kind === 'workflow'
          ? (
            <figure key={segment.id} className="space-y-1.5">
              <figcaption className="text-xs font-medium text-ink-secondary dark:text-ink-inverse-secondary">Workflow · {segment.title}</figcaption>
              <WorkflowDiagram graph={segment.graph} className="h-[300px]" label={`${segment.title}: ${workflowOutline(segment.graph).join(', then ')}`} />
            </figure>
          )
          : <MessageResponse key={`text-${index}`} isAnimating={streaming && index === segments.length - 1}>{unwrapMarkdown(segment.text)}</MessageResponse>)}
      </MessageContent>
    </Message>
  )
}

/** One exchange: the user's message, Ron's tracing in an accordion, then the draft. */
function TurnView({ turn }: { turn: DraftTurn }) {
  const running = turn.status === 'running'
  const { tracing, segments } = useMemo(() => draftParts(turn.message), [turn.message])
  const [open, setOpen] = useState(running)
  // Open while Ron works; fold away once the draft is done (the user can reopen it).
  useEffect(() => { setOpen(running) }, [running])
  const steps = tracing.filter((part) => part.kind === 'tool' || part.kind === 'native').length
  const ask = { id: `${turn.id}:ask`, role: 'user' as const, parts: [{ kind: 'text' as const, key: `${turn.id}:ask`, path: [], text: turn.ask }] }
  return (
    <div className="space-y-3">
      {turn.attachments && turn.attachments.length > 0 && <SentAttachments attachments={turn.attachments} />}
      <MessageBubble message={ask} status="completed" onUiAction={noUiAction} superseded={NO_SUPERSEDED} />
      {turn.screenShared && (
        <p className="flex justify-end px-1 text-[11px] text-ink-muted dark:text-ink-inverse-muted">
          <span className="inline-flex items-center gap-1.5"><Monitor className="size-3 text-emerald-600 dark:text-emerald-400" />Document screen shared with Oubli</span>
        </p>
      )}
      {(tracing.length > 0 || (running && !hasDraft(segments))) && (
        <ChainOfThought open={open} onOpenChange={setOpen} className="rounded-xl border border-surface-200 px-3 py-2 dark:border-surface-700">
          <ChainOfThoughtHeader>
            {running ? (hasDraft(segments) ? 'Oubli is writing…' : 'Oubli is working…') : `Oubli’s work · ${steps} ${steps === 1 ? 'step' : 'steps'}`}
          </ChainOfThoughtHeader>
          <ChainOfThoughtContent>
            {tracing.length
              ? <MessageBubble message={{ ...turn.message!, parts: tracing }} status={turn.status} onUiAction={noUiAction} superseded={NO_SUPERSEDED} />
              : <p className="flex items-center gap-2 text-xs text-ink-muted dark:text-ink-inverse-muted"><Loader2 className="size-3.5 animate-spin" />Starting…</p>}
          </ChainOfThoughtContent>
        </ChainOfThought>
      )}
      {hasDraft(segments) && <DraftView segments={segments} streaming={running} />}
      {!running && !hasDraft(segments) && turn.status !== 'error' && (
        <p role="status" className="px-1 text-sm text-ink-muted dark:text-ink-inverse-muted">{turn.status === 'cancelled' ? 'Stopped before Oubli wrote a draft.' : 'Oubli did not write a draft.'}</p>
      )}
      {turn.status === 'error' && <p role="alert" className="px-1 text-sm text-danger">{turn.error || 'Oubli could not finish this request.'}</p>}
    </div>
  )
}

/**
 * Ask Ron to write, as a temporary chat built from the Agent Panel's own components: the user's
 * request, Ron's tracing (tools, reasoning) in an accordion, and the draft. The draft only reaches the
 * editor when the user chooses Insert (at the cursor; nothing is overwritten) or Overwrite; either one
 * ends the chat (`onApplied`) for good. Try again sends feedback in the same conversation.
 */
export function RonDraftChat({
  agent,
  editor,
  noun,
  suggestions,
  initialGoal = false,
  initialPrompt = '',
  initialAttachments,
  autoSend = false,
  autoApply = false,
  screenShare,
  onApplied,
  onClose,
  disabled,
  headerExtra,
  idleNote,
}: {
  agent: DraftAgent
  editor: Editor | null
  /** What Ron writes: “page” or “description”. */
  noun: string
  suggestions: string[]
  initialGoal?: boolean | undefined
  initialPrompt?: string | undefined
  initialAttachments?: PromptAttachment[] | undefined
  autoSend?: boolean | undefined
  autoApply?: boolean | undefined
  screenShare?: { enabled: boolean; onToggle: () => void } | undefined
  /** The draft went into the editor: the chat ends. */
  onApplied: (how: 'inserted' | 'overwritten') => void
  onClose?: (() => void) | undefined
  disabled?: boolean | undefined
  headerExtra?: ReactNode | undefined
  /** Shown under the composer before the first request. */
  idleNote?: ReactNode | undefined
}) {
  const [prompt, setPrompt] = useState(initialPrompt)
  const [attachments, setAttachments] = useState<PromptAttachment[]>(() => initialAttachments ?? [])
  const [goal, setGoal] = useState(initialGoal)
  const [stage, setStage] = useState<'review' | 'feedback'>('review')
  const [feedback, setFeedback] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const feedbackRef = useRef<HTMLTextAreaElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const autoSentRef = useRef(false)
  const autoAppliedRef = useRef(false)
  useEffect(() => { setGoal(initialGoal) }, [initialGoal])

  const started = agent.turns.length > 0
  const latest = agent.turns[agent.turns.length - 1]
  const latestSegments = useMemo(() => draftParts(latest?.message ?? null).segments, [latest?.message])
  const drafted = !agent.running && latest !== undefined && hasDraft(latestSegments)

  useEffect(() => { if (!started && !autoSend) inputRef.current?.focus() }, [started, autoSend])
  useEffect(() => { if (stage === 'feedback') feedbackRef.current?.focus() }, [stage])
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'nearest' }) }, [agent.turns.length, drafted, stage])

  const send = (text = prompt, attached = attachments) => {
    const ask = text.trim()
    if (!ask || agent.running || started || disabled) return
    setPrompt(ask)
    void agent.send(ask, 'request', goal, attached)
  }

  useEffect(() => {
    if (!autoSend || autoSentRef.current || started || agent.running || disabled || !editor) return
    const ask = initialPrompt.trim()
    if (!ask) return
    autoSentRef.current = true
    // Wait one animation frame after the page renders so `browser:screenshot` sees the mounted document canvas.
    const frame = window.requestAnimationFrame(() => {
      void agent.send(ask, 'request', initialGoal, initialAttachments ?? [])
    })
    return () => window.cancelAnimationFrame(frame)
  }, [autoSend, started, agent, disabled, editor, initialPrompt, initialGoal, initialAttachments])
  const retry = () => {
    const note = feedback.trim()
    if (!note || agent.running || disabled) return
    setStage('review')
    setFeedback('')
    void agent.send(note, 'feedback', false)
  }

  const blocks = (): DocNode[] => {
    const markdown = editor?.markdown
    if (!markdown) return []
    return documentContent(latestSegments, (text) => markdown.parse(text) as DocNode, () => nanoid(10))
  }
  /** At the editor's cursor (it keeps its selection while the user is in this chat). */
  const insert = () => {
    const content = blocks()
    if (!editor || editor.isDestroyed || !content.length) return
    const target = insertionTarget(editor.state.doc, editor.state.selection.to)
    editor.chain().focus().insertContentAt(target.replace ?? target.at, content).scrollIntoView().run()
    onApplied('inserted')
  }
  const overwrite = () => {
    const content = blocks()
    if (!editor || editor.isDestroyed || !content.length) return
    editor.chain().focus().setContent({ type: 'doc', content }).run()
    onApplied('overwritten')
  }

  useEffect(() => {
    if (!autoApply || autoAppliedRef.current || !drafted || agent.running || disabled || !editor || editor.isDestroyed) return
    const content = documentContent(latestSegments, (text) => editor.markdown!.parse(text) as DocNode, () => nanoid(10))
    if (!content.length) return
    autoAppliedRef.current = true
    editor.chain().focus().setContent({ type: 'doc', content }).run()
    onApplied('overwritten')
  }, [autoApply, drafted, agent.running, disabled, editor, latestSegments, onApplied])

  return (
    <section aria-label="Ask Oubli to write" className="not-prose rounded-2xl border border-surface-200 bg-surface-0 shadow-subtle dark:border-surface-700 dark:bg-surface-900 dark:shadow-dark-subtle">
      <header className="flex items-center gap-2 border-b border-surface-200/80 px-3 py-2 dark:border-surface-800">
        <span className="flex size-7 items-center justify-center rounded-lg bg-blurple-600/10 text-blurple-700 dark:bg-blurple-400/10 dark:text-blurple-300"><OubliIcon className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink dark:text-ink-inverse">Ask Oubli</p>
          <p className="truncate text-xs text-ink-muted dark:text-ink-inverse-muted">Oubli researches and drafts this {noun}; nothing changes until you insert or overwrite.</p>
        </div>
        {headerExtra}
        {screenShare && (
          <button
            type="button"
            role="switch"
            aria-checked={screenShare.enabled}
            onClick={screenShare.onToggle}
            disabled={disabled}
            title="Share the live document screen with Oubli (uses MiniMax M3.1 Flash as visual eyes when the active model has no vision)"
            className={cn(
              'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50',
              screenShare.enabled
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-400/10 dark:text-emerald-300'
                : 'border-surface-200 text-ink-muted hover:text-ink dark:border-surface-700 dark:text-ink-inverse-muted dark:hover:text-ink-inverse',
            )}
          >
            <span aria-hidden className={cn('size-1.5 rounded-full', screenShare.enabled ? 'bg-emerald-500 motion-safe:animate-pulse' : 'bg-surface-300 dark:bg-surface-600')} />
            <Monitor className="size-3.5" />
            {screenShare.enabled ? 'Screen shared' : 'Share screen'}
          </button>
        )}
        {!started && (
          <button type="button" role="switch" aria-checked={goal} onClick={() => setGoal((value) => !value)} disabled={disabled}
            title="Goal mode: Oubli keeps working until a judge agrees the request is met"
            className={cn('flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50',
              goal ? 'border-blurple-600/40 bg-blurple-600/10 text-blurple-700 dark:border-blurple-400/40 dark:bg-blurple-400/10 dark:text-blurple-300'
                : 'border-surface-200 text-ink-muted hover:text-ink dark:border-surface-700 dark:text-ink-inverse-muted dark:hover:text-ink-inverse')}>
            <Target className="size-3.5" />Goal
          </button>
        )}
        {onClose && <Button type="button" variant="ghost" size="icon-sm" aria-label="Close Ask Oubli" className="rounded-full" onClick={onClose}><X className="size-4" /></Button>}
      </header>

      {started && (
        <div className="max-h-[640px] space-y-5 overflow-y-auto px-4 py-4" aria-label="Ask Oubli conversation">
          {agent.turns.map((turn) => <TurnView key={turn.id} turn={turn} />)}
          <div ref={endRef} />
        </div>
      )}
      {agent.error && <p role="alert" className="px-4 pb-2 text-sm text-danger">{agent.error}</p>}

      <div className="px-3 pb-3 pt-1">
        {!started && (
          <>
            <form className={composerClass} onSubmit={(event) => { event.preventDefault(); send() }}>
              {attachments.length > 0 && (
                <Attachments variant="inline" aria-label="Attached context" className="mb-2 gap-2">
                  {attachments.map((item) => (
                    <PromptAttachmentCard
                      key={item.id}
                      attachment={item}
                      editable
                      onRemove={() => setAttachments((current) => current.filter((entry) => entry.id !== item.id))}
                      onTextChange={(nextText) => setAttachments((current) => current.map((entry) => (entry.id === item.id ? { ...entry, text: nextText } : entry)))}
                    />
                  ))}
                </Attachments>
              )}
              <AssistField value={prompt} onChange={setPrompt} suggest count={5} className="min-w-0">
                {(field) => (
                  <textarea ref={inputRef} aria-label={`What should Oubli write in this ${noun}?`} rows={2} maxLength={8000} value={prompt} disabled={disabled}
                    onChange={(event) => setPrompt(event.target.value)} onFocus={field.onFocus} onBlur={field.onBlur}
                    onKeyDown={(event) => {
                      field.onKeyDown(event)
                      if (event.defaultPrevented) return
                      if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send() }
                      // Handled here, so a surrounding dialog (the issue workspace) does not close as well.
                      if (event.key === 'Escape' && onClose) { event.preventDefault(); onClose() }
                    }}
                    placeholder={goal ? `Describe the outcome; Oubli works until the ${noun} meets it` : `What should Oubli write? e.g. “an onboarding checklist with the approval workflow”`}
                    className={composerInput} />
                )}
              </AssistField>
              <div className="mt-2 flex items-center justify-end gap-2 border-t border-surface-200/60 pt-2 dark:border-surface-700/60">
                <button type="submit" className={sendClass} disabled={!prompt.trim() || !editor || disabled}>Write</button>
              </div>
            </form>
            <div className="mt-2 flex flex-wrap gap-1.5 px-1">
              {suggestions.map((suggestion) => (
                <button key={suggestion} type="button" disabled={disabled || !editor} onClick={() => send(suggestion)}
                  className="rounded-full border border-surface-200 px-2.5 py-1 text-xs text-ink-secondary transition-colors hover:border-blurple-600/40 dark:hover:border-blurple-400/40 hover:text-ink disabled:opacity-50 dark:border-surface-700 dark:text-ink-inverse-secondary dark:hover:text-ink-inverse">
                  {suggestion}
                </button>
              ))}
            </div>
            {idleNote}
          </>
        )}

        {agent.running && (
          <div className="flex items-center justify-between gap-2 px-1">
            <p role="status" className="flex items-center gap-2 text-xs text-ink-muted dark:text-ink-inverse-muted"><span className="h-2 w-2 rounded-full bg-emerald-500" />Oubli is working on your {noun}</p>
            <Button type="button" variant="outline" size="sm" className="gap-1.5 rounded-full" onClick={() => void agent.stop()}><Square className="size-3" />Stop</Button>
          </div>
        )}

        {drafted && stage === 'review' && (
          <div className="flex flex-wrap items-center gap-2 px-1">
            <Button type="button" className="gap-1.5 rounded-full" onClick={insert} disabled={disabled || !editor}><CornerDownRight className="size-4" />Insert at cursor</Button>
            <Button type="button" variant="outline" className="gap-1.5 rounded-full" onClick={overwrite} disabled={disabled || !editor}><Replace className="size-4" />Overwrite</Button>
            <Button type="button" variant="outline" className="gap-1.5 rounded-full" onClick={() => setStage('feedback')} disabled={disabled}><RotateCcw className="size-4" />Try again</Button>
          </div>
        )}

        {started && !agent.running && stage === 'feedback' && (
          <form className={composerClass} onSubmit={(event) => { event.preventDefault(); retry() }}>
            <AssistField value={feedback} onChange={setFeedback} className="min-w-0">
              {(field) => (
                <textarea ref={feedbackRef} aria-label="What should Oubli change?" rows={2} maxLength={4000} value={feedback} disabled={disabled}
                  onChange={(event) => setFeedback(event.target.value)} onFocus={field.onFocus} onBlur={field.onBlur}
                  onKeyDown={(event) => {
                    field.onKeyDown(event)
                    if (event.defaultPrevented) return
                    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); retry() }
                    if (event.key === 'Escape') { event.preventDefault(); setStage('review') }
                  }}
                  placeholder="What are you looking for? e.g. “shorter, add sources, and a step for legal review”"
                  className={composerInput} />
              )}
            </AssistField>
            <div className="mt-2 flex items-center justify-end gap-2 border-t border-surface-200/60 pt-2 dark:border-surface-700/60">
              <Button type="button" variant="ghost" size="sm" className="rounded-full text-ink-muted" onClick={() => setStage('review')}>Cancel</Button>
              <button type="submit" className={sendClass} disabled={!feedback.trim() || disabled}><RotateCcw className="mr-1 inline size-3" />Try again</button>
            </div>
          </form>
        )}

        {started && !agent.running && !drafted && stage !== 'feedback' && (
          <div className="flex items-center gap-2 px-1">
            <Button type="button" variant="outline" className="gap-1.5 rounded-full" onClick={() => setStage('feedback')} disabled={disabled}><RotateCcw className="size-4" />Try again</Button>
          </div>
        )}
      </div>

    </section>
  )
}
