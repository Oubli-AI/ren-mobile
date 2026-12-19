import { cn } from '@/utils/cn'
import { BRAND } from '@/lib/brand'
import {
  LOGOTYPE_DOT,
  LOGOTYPE_HAIRLINE_DOT,
  LOGOTYPE_HAIRLINE_HEIGHT,
  LOGOTYPE_HAIRLINE_TOP,
  LOGOTYPE_HAIRLINE_WIDTH,
  LOGOTYPE_HAIRLINE_WORD,
  LOGOTYPE_HEIGHT,
  LOGOTYPE_TOP,
  LOGOTYPE_WIDTH,
  LOGOTYPE_WORD,
} from './logotype'

/**
 * The Oubli logo: thin architectural uppercase "O U B L I" set in exact Panchang outlines
 * (`currentColor`), with the final `I` ignited in Electric Orange (`dotClassName = 'text-volt'`).
 *
 * - `default`: Panchang 300 tracked +240 — razor-crisp in chrome, sidebar, tab strip, auth, onboarding.
 * - `hairline`: Panchang 200 tracked +360 — ultra-thin monumental masthead for Home & editorial heroes,
 *   matching the Sign-In and Opening poster typography directly.
 */
export function OubliWordmark({
  className,
  dotClassName = 'text-volt',
  variant = 'default',
}: {
  className?: string
  dotClassName?: string
  variant?: 'default' | 'hairline'
}) {
  const isHairline = variant === 'hairline'
  const word = isHairline ? LOGOTYPE_HAIRLINE_WORD : LOGOTYPE_WORD
  const dot = isHairline ? LOGOTYPE_HAIRLINE_DOT : LOGOTYPE_DOT
  const top = isHairline ? LOGOTYPE_HAIRLINE_TOP : LOGOTYPE_TOP
  const width = isHairline ? LOGOTYPE_HAIRLINE_WIDTH : LOGOTYPE_WIDTH
  const height = isHairline ? LOGOTYPE_HAIRLINE_HEIGHT : LOGOTYPE_HEIGHT
  const scale = isHairline ? 0.68 : 0.66

  return (
    <svg
      viewBox={`0 ${top} ${width} ${height}`}
      role="img"
      aria-label={BRAND.name}
      focusable="false"
      className={cn('inline-block shrink-0 select-none align-baseline', className)}
      style={{ height: `${(height / 1000) * scale}em`, width: `${(width / 1000) * scale}em` }}
    >
      <path d={word} fill="currentColor" />
      <path d={dot} className={dotClassName} fill="currentColor" />
    </svg>
  )
}

/** Backwards-compatible alias used across existing components. */
export const RenWordmark = OubliWordmark
