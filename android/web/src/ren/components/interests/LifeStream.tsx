import { Shimmer } from '@/components/ai-elements/shimmer'
import type { PanelMessage } from '@/lib/panel-stream'
import { ASK_ACTIVITY, useContextAgentStore } from '@/stores/contextAgentStore'
import { mutedText } from './contextUi'

const time = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })
const raw = (value: unknown) => typeof value === 'string' ? value : JSON.stringify(value, null, 2)

/** One message of the Context Agent's conversation as the server keeps it: its text, and each tool it used with what
 *  it sent and the raw result, nothing summarised or left out. */
function Turn({ message }: { message: PanelMessage }) {
  return <div className="rounded-lg px-2 py-1.5">
    <span className="text-[11px] text-ink-muted dark:text-ink-inverse-muted">{message.role === 'user' ? 'Oubli was given' : 'Oubli'}</span>
    {message.parts.map((part) => part.kind === 'text' || part.kind === 'reasoning'
      ? part.text && <p key={part.key} className={`whitespace-pre-wrap text-[13px] leading-relaxed ${part.kind === 'reasoning' ? 'text-ink-secondary dark:text-ink-inverse-secondary' : 'text-ink dark:text-ink-inverse'}`}>{part.text}</p>
      : part.kind === 'tool' && <details key={part.key} className="text-[12px] text-ink-secondary dark:text-ink-inverse-secondary">
        <summary className="cursor-pointer">{part.name}{part.status && part.status !== 'success' ? ` (${part.status})` : ''}</summary>
        <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px]">{raw(part.input)}</pre>
        {part.output !== undefined && <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-all font-mono text-[11px]">{raw(part.output)}</pre>}
      </details>)}
  </div>
}

/**
 * The life stream: what Oubli is reading right now, then each thing it read (notifications, phone activity, browsing,
 * reviews) with what it made of it, newest first. It lives behind the Context orb, never on the main screen; tapping
 * an entry asks the Context Agent about it. Below it, the agent's whole conversation as the server keeps it, newest first,
 * so every look at the phone and every raw result can be read.
 */
export function LifeStream() {
  const life = useContextAgentStore((state) => state.life)
  const conversation = useContextAgentStore((state) => state.conversation)
  const now = useContextAgentStore((state) => state.status === 'running' && state.activity !== ASK_ACTIVITY ? state.activity : '')
  const open = (reply: string, activity: string) => {
    const { setTab, ask } = useContextAgentStore.getState()
    setTab('ask')
    void ask(`Tell me more about this (${activity}): ${reply}`)
  }

  return <div className="h-full space-y-1 overflow-y-auto px-2 py-3" aria-label="Life stream" aria-live="polite">
    {now && <p className="px-2 pb-1 text-[13px] text-ink-secondary dark:text-ink-inverse-secondary"><Shimmer as="span">{now}</Shimmer></p>}
    {!life.length && !now && !conversation.length && <p className={`px-2 ${mutedText}`}>What you do on your phone, in your apps and in the browser shows up here as Oubli reads it.</p>}
    {life.map((entry) => <button key={entry.id} type="button" onClick={() => open(entry.reply, entry.activity)}
      className="block w-full rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface-100 dark:hover:bg-surface-850">
      <span className="flex items-baseline justify-between gap-2 text-[11px] text-ink-muted dark:text-ink-inverse-muted">
        <span className="truncate">{entry.activity}</span>
        <time dateTime={new Date(entry.at).toISOString()} className="flex-shrink-0 tabular-nums">{time.format(entry.at)}</time>
      </span>
      {entry.reply && <span className="line-clamp-3 whitespace-pre-wrap text-[13px] leading-relaxed text-ink dark:text-ink-inverse">{entry.reply}</span>}
    </button>)}
    {conversation.length > 0 && <h3 className={`px-2 pt-3 ${mutedText}`}>Everything Oubli read and did</h3>}
    {[...conversation].reverse().map((message) => <Turn key={message.id} message={message} />)}
  </div>
}
