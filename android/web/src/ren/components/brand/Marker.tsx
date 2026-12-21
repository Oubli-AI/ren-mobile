import type { ReactNode } from 'react'
import { cn } from '@/utils/cn'

/**
 * Editorial electric-orange accent underline under a single key word of a display headline.
 * Draws once cleanly along the baseline (`oubli-marker-draw`) with a subtle incandescent ember sheen.
 */
export function Marker({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('relative inline-block whitespace-nowrap text-ember-600 dark:text-ember-400', className)}>
      <span className="relative z-10">{children}</span>
      <svg
        aria-hidden
        focusable="false"
        viewBox="0 0 200 12"
        preserveAspectRatio="none"
        className="oubli-marker pointer-events-none absolute -bottom-[0.06em] left-0 z-0 h-[0.16em] w-full text-ember-500/80 dark:text-ember-400/85"
      >
        <path
          d="M2 7.5 Q 100 3.5, 198 6.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
          pathLength={1}
          style={{ strokeDasharray: 1, animation: 'oubli-marker-draw 680ms cubic-bezier(0.19, 1, 0.22, 1) 140ms both' }}
        />
      </svg>
    </span>
  )
}
