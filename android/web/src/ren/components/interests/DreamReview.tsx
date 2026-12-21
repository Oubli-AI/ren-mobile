import { useState } from 'react'
import { dreamTopicLabel, type Dream, type TopicReview } from '@/lib/context-api'
import { useContextAgentStore } from '@/stores/contextAgentStore'
import { cn } from '@/utils/cn'
import { field, ghostButton, mutedText, primaryButton, sectionLabel } from './contextUi'

/** A page's text as lines: the lines that change are marked, the ones that stay read muted. */
function Lines({ text, other, tone }: { text: string; other: Set<string>; tone: 'added' | 'removed' }) {
  return (
    <pre className="whitespace-pre-wrap break-words font-sans text-[12px] leading-relaxed">
      {text.split('\n').map((line, index) => (
        <span key={index} className={cn('block', other.has(line)
          ? 'text-ink-secondary dark:text-ink-inverse-secondary'
          : tone === 'added'
            ? 'bg-success/15 text-ink dark:text-ink-inverse'
            : 'bg-danger/15 text-ink line-through dark:text-ink-inverse')}>
          {line || ' '}
        </span>
      ))}
    </pre>
  )
}

/** One memory page before and after a change, whole: a new page's text, a removed page's text, or both. */
export function PageChange({ before, after }: { before: string | null; after: string | null }) {
  const beforeLines = new Set(before?.split('\n') ?? [])
  const afterLines = new Set(after?.split('\n') ?? [])
  return <>
    {before !== null && <>
      <p className={cn('mt-2', sectionLabel)}>{after === null ? 'Removed' : 'Now'}</p>
      <Lines text={before} other={afterLines} tone="removed" />
    </>}
    {after !== null && <>
      <p className={cn('mt-2', sectionLabel)}>{before === null ? 'New' : 'After'}</p>
      <Lines text={after} other={beforeLines} tone="added" />
    </>}
  </>
}

/**
 * The dream's review, on Oubli desktop's notice and over the whole screen on Oubli mobile: every page the dream would
 * change, as it reads now and as it would read, the changed lines marked. Nothing the dream wrote is in memory yet:
 * the checked pages go in on Approve (`reviewDream`), the unchecked ones go back to the dreaming agent with their
 * comments, Later closes the review, and Discard all drops the whole dream.
 */
export function DreamReview({ dream }: { dream: Dream }) {
  const { setReviewingDream, reviewDream } = useContextAgentStore.getState()
  const [review, setReview] = useState<TopicReview[]>(() => dream.topics.map(({ key }) => ({ key, right: true, comment: '' })))
  const mark = (index: number, patch: Partial<TopicReview>) =>
    setReview(review.map((entry, at) => at === index ? { ...entry, ...patch } : entry))

  return (
    <div data-testid="dream-review" className="flex min-h-0 flex-1 flex-col">
      <p className={cn('mt-2', mutedText)}>
        {dream.checkup ? 'Oubli checked its whole memory. ' : ''}Each page shows what Oubli's memory reads now and what it
        would read. The checked ones go into its memory when you approve. Uncheck anything wrong and say why: it stays
        out, and Oubli redoes it in its next dream.
      </p>
      <ul className="mt-2 min-h-0 flex-1 space-y-2 overflow-y-auto">
        {dream.topics.map((topic, index) => {
          const entry = review[index]
          if (!entry) return null
          const label = dreamTopicLabel(topic)
          return (
            <li key={topic.key} className="rounded-lg border border-surface-200 p-2.5 dark:border-surface-800">
              <label className="flex items-start gap-2">
                <input type="checkbox" checked={entry.right} onChange={(event) => mark(index, { right: event.target.checked })}
                  aria-label={`Remember ${label.title}`} className="mt-0.5 h-4 w-4 flex-shrink-0 accent-blurple-600 dark:accent-blurple-400" />
                <span className="min-w-0 flex-1 text-[13px] font-semibold">{label.title}
                  <span className="font-normal text-ink-muted dark:text-ink-inverse-muted"> · {label.agent}</span>
                </span>
              </label>
              <PageChange before={topic.before} after={topic.text} />
              <input type="text" value={entry.comment} onChange={(event) => mark(index, { comment: event.target.value })}
                maxLength={2000} placeholder="Comment" aria-label={`Comment on ${label.title}`} className={cn(field, 'mt-2')} />
            </li>
          )
        })}
      </ul>
      <div className="mt-2.5 flex items-center justify-end gap-2">
        <button type="button" onClick={() => void reviewDream([])} className={cn(ghostButton, 'mr-auto')}>Discard all</button>
        <button type="button" onClick={() => setReviewingDream(false)} className={ghostButton}>Later</button>
        <button type="button" onClick={() => void reviewDream(review)} className={primaryButton}>Approve checked</button>
      </div>
    </div>
  )
}
