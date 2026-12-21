import { cn } from '@/utils/cn'
import { LOGOTYPE_DOT, LOGOTYPE_HEIGHT, LOGOTYPE_O, LOGOTYPE_TOP, LOGOTYPE_WIDTH, LOGOTYPE_WORD } from './logotype'

/** Fits the wordmark outlines into a 48-unit square for the `glyph` variant. */
function fitted(share: number) {
  const scale = (48 * share) / LOGOTYPE_WIDTH
  const x = (48 - LOGOTYPE_WIDTH * scale) / 2
  const y = 24 - (LOGOTYPE_TOP + LOGOTYPE_HEIGHT / 2) * scale
  return `translate(${x.toFixed(3)} ${y.toFixed(3)}) scale(${scale.toFixed(5)})`
}

/**
 * The square Oubli mark.
 * - `tile`: the monogram on obsidian. The wordmark's first and last letters: the Panchang `O` in bone, the clear
 *   mind, and the `I` in electric orange, the one thing in focus. Flat, so it holds from 16px to the Dock.
 * - `glyph`: the `O U B L I` wordmark fitted to the square (`currentColor` with the orange `I`).
 */
export function OubliMark({ variant = 'tile', className, title }: {
  variant?: 'tile' | 'glyph'
  className?: string
  /** Accessible name. Omit for a decorative mark. */
  title?: string
}) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={cn('shrink-0', className)}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {variant === 'tile' ? (
        <>
          <rect width="48" height="48" rx="11" fill="#101115" />
          <g transform="translate(20.2 24) scale(0.0232)">
            <path d={LOGOTYPE_O} fill="#F5F3EF" stroke="#F5F3EF" strokeWidth="26" strokeLinejoin="round" />
          </g>
          <rect x="37.2" y="15.85" width="2.6" height="16.3" fill="#FF6B1A" />
        </>
      ) : (
        <g transform={fitted(0.96)}>
          <path d={LOGOTYPE_WORD} fill="currentColor" />
          <path d={LOGOTYPE_DOT} className="text-volt" fill="currentColor" />
        </g>
      )}
    </svg>
  )
}
