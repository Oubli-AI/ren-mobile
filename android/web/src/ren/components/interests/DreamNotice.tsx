import { motion } from 'framer-motion'
import { X } from 'lucide-react'
import { RenMark } from '@/components/brand'
import { agoLabel, dreamTime, dreamTopicLabel, type Dream } from '@/lib/context-api'
import { useContextAgentStore } from '@/stores/contextAgentStore'
import { cn } from '@/utils/cn'
import { iconButton, mutedText, primaryButton } from './contextUi'
import { DreamReview } from './DreamReview'

const EASE = [0.19, 1, 0.22, 1] as const

/**
 * The dream's notification above the orb, over a run's or a draft's notice when one shows too, and at the top of the
 * open Context panel: what the dream (and the agents' own memory writes) would file, and Review, every page it would
 * change as it reads now and after (`DreamReview`). X hides the notice until Ren is opened again; the dream still
 * waits for review.
 */
export function DreamNotice() {
  const dream = useContextAgentStore((state) => state.dream)
  if (!dream) return null
  return <DreamCard key={dream.version} dream={dream} />
}

function DreamCard({ dream }: { dream: Dream }) {
  const reviewing = useContextAgentStore((state) => state.reviewingDream)
  const { setReviewingDream, hideDream } = useContextAgentStore.getState()
  const labels = dream.topics.map(dreamTopicLabel)
  const count = `${dream.topics.length} page${dream.topics.length === 1 ? '' : 's'}`
  const title = dream.checkup ? 'Ren checked its memory' : 'Ren filed new memories'

  return (
    <motion.div
      role="status"
      aria-live="polite"
      aria-label={`${title}: ${count}`}
      data-testid="dream-notice"
      data-reviewing={reviewing}
      initial={{ y: 8, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 8, opacity: 0 }}
      transition={{ duration: 0.22, ease: EASE }}
      className={cn('max-w-full', reviewing ? 'w-[560px]' : 'w-[300px]')}
    >
      <div className={cn('ron-glass-panel flex flex-col rounded-xl border border-surface-200 bg-surface-0 p-3 text-ink shadow-float dark:border-surface-800 dark:bg-surface-900 dark:text-ink-inverse',
        reviewing && 'max-h-[560px]')}>
        <div className="flex items-start gap-2.5">
          <RenMark className="mt-0.5 h-6 w-6 flex-shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold">{reviewing ? 'Check what Ren wants to remember' : title}</p>
            <p className="text-[12px] text-ink-secondary dark:text-ink-inverse-secondary">{count} · {agoLabel(dreamTime(dream.version), Date.now())}</p>
          </div>
          <button type="button" onClick={hideDream} aria-label="Hide notification" title="Hide until later" className={cn(iconButton, '-mr-1 -mt-1')}>
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        {reviewing ? <DreamReview dream={dream} /> : <>
          <p className={cn('mt-2 line-clamp-2', mutedText)}>{labels.map((label) => label.title).join(', ')}</p>
          <div className="mt-2.5 flex justify-end">
            <button type="button" onClick={() => setReviewingDream(true)} title="Check what Ren wants to remember" className={primaryButton}>Review</button>
          </div>
        </>}
      </div>
    </motion.div>
  )
}
