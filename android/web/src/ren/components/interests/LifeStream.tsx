import { Shimmer } from '@/components/ai-elements/shimmer'
import { ASK_ACTIVITY, useContextAgentStore } from '@/stores/contextAgentStore'
import { mutedText } from './contextUi'

const time = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })

/**
 * The life stream: what Oubli is reading right now, then each thing it read (notifications, phone activity, browsing,
 * reviews) with what it made of it, newest first. It lives behind the Context orb, never on the main screen; tapping
 * an entry asks the Context Agent about it.
 */
export function LifeStream() {
  const life = useContextAgentStore((state) => state.life)
  const now = useContextAgentStore((state) => state.status === 'running' && state.activity !== ASK_ACTIVITY ? state.activity : '')
  const open = (reply: string, activity: string) => {
    const { setTab, ask } = useContextAgentStore.getState()
    setTab('ask')
    void ask(`Tell me more about this (${activity}): ${reply}`)
  }

  return <div className="h-full space-y-1 overflow-y-auto px-2 py-3" aria-label="Life stream" aria-live="polite">
    {now && <p className="px-2 pb-1 text-[13px] text-ink-secondary dark:text-ink-inverse-secondary"><Shimmer as="span">{now}</Shimmer></p>}
    {!life.length && !now && <p className={`px-2 ${mutedText}`}>What you do on your phone, in your apps and in the browser shows up here as Oubli reads it.</p>}
    {life.map((entry) => <button key={entry.id} type="button" onClick={() => open(entry.reply, entry.activity)}
      className="block w-full rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-surface-100 dark:hover:bg-surface-850">
      <span className="flex items-baseline justify-between gap-2 text-[11px] text-ink-muted dark:text-ink-inverse-muted">
        <span className="truncate">{entry.activity}</span>
        <time dateTime={new Date(entry.at).toISOString()} className="flex-shrink-0 tabular-nums">{time.format(entry.at)}</time>
      </span>
      {entry.reply && <span className="line-clamp-3 whitespace-pre-wrap text-[13px] leading-relaxed text-ink dark:text-ink-inverse">{entry.reply}</span>}
    </button>)}
  </div>
}
