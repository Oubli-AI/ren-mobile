import { useId } from 'react'
import { cn } from '@/utils/cn'
import { LOGOTYPE_DOT, LOGOTYPE_HEIGHT, LOGOTYPE_O, LOGOTYPE_TOP, LOGOTYPE_WIDTH, LOGOTYPE_WORD } from './logotype'

/** Fits the wordmark outlines into a 48-unit square for the `glyph` variant. */
function fitted(share: number) {
  const scale = (48 * share) / LOGOTYPE_WIDTH
  const x = (48 - LOGOTYPE_WIDTH * scale) / 2
  const y = 24 - (LOGOTYPE_TOP + LOGOTYPE_HEIGHT / 2) * scale
  return `translate(${x.toFixed(3)} ${y.toFixed(3)}) scale(${scale.toFixed(5)})`
}

const DARK_MATTER_OUTER =
  'M17.5 13.8 C21.2 9.6 29.2 9.2 33.8 13.4 C38.6 14 41.6 18.8 40 24.6 C42.4 29.8 39.2 37 33.2 38 C29.6 41.2 21.8 41 17.8 37.4 C11.6 38 7.8 32.2 9.5 26 C6.8 20.6 11.2 13.4 17.5 13.8 Z'
const DARK_MATTER_CORE =
  'M14.8 21.8 C16.8 16.2 24.4 15 28.6 19.2 C32.8 17.6 36.8 22.4 35.2 27.6 C36.8 32.4 32 36.4 27 35.2 C23.2 38 16.6 36.4 15.2 31.6 C11.6 30 11.8 24.2 14.8 21.8 Z'

/**
 * The square Oubli mark — a miniature twin of the Sign-In & Opening poster:
 * - `tile`: 50/50 Electric Orange & Smoked Obsidian split tile with a sculpted matte-obsidian
 *   dark-matter cloud hovering across the meridian seam, topped by the thin architectural
 *   Panchang `O` glyph floating in warm alabaster.
 * - `glyph`: the thin `O U B L I` wordmark fitted to the square (`currentColor` + electric orange `I`).
 */
export function OubliMark({ variant = 'tile', className, title }: {
  variant?: 'tile' | 'glyph'
  className?: string
  /** Accessible name. Omit for a decorative mark. */
  title?: string
}) {
  const uid = useId().replace(/:/g, '')
  const clipId = `oubli-clip-${uid}`
  const orangeGrad = `oubli-orange-${uid}`
  const smokeGrad = `oubli-smoke-${uid}`
  const shadowGrad = `oubli-shadow-${uid}`
  const matterGrad = `oubli-matter-${uid}`
  const foldGrad = `oubli-fold-${uid}`
  const emberRimGrad = `oubli-ember-rim-${uid}`
  const glassRimGrad = `oubli-glass-rim-${uid}`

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
          <defs>
            <clipPath id={clipId}>
              <rect width="48" height="48" rx="11" />
            </clipPath>
            <linearGradient id={orangeGrad} x1="0" y1="0" x2="24" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#FFA138" />
              <stop offset="0.52" stopColor="#FF6B1A" />
              <stop offset="1" stopColor="#E44B05" />
            </linearGradient>
            <linearGradient id={smokeGrad} x1="24" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#23262F" />
              <stop offset="0.55" stopColor="#14161D" />
              <stop offset="1" stopColor="#0A0B0F" />
            </linearGradient>
            <radialGradient id={shadowGrad} cx="46%" cy="54%" r="46%">
              <stop offset="0" stopColor="#050609" stopOpacity="0.72" />
              <stop offset="0.62" stopColor="#08060A" stopOpacity="0.34" />
              <stop offset="1" stopColor="#08060A" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={matterGrad} cx="38%" cy="32%" r="66%">
              <stop offset="0" stopColor="#3B3E4A" />
              <stop offset="0.36" stopColor="#1D1F27" />
              <stop offset="0.76" stopColor="#0D0E13" />
              <stop offset="1" stopColor="#050609" />
            </radialGradient>
            <radialGradient id={foldGrad} cx="68%" cy="62%" r="58%">
              <stop offset="0" stopColor="#333642" />
              <stop offset="0.54" stopColor="#14161D" />
              <stop offset="1" stopColor="#07080C" />
            </radialGradient>
            <radialGradient id={emberRimGrad} cx="18%" cy="48%" r="54%">
              <stop offset="0" stopColor="#FF7E26" stopOpacity="0.52" />
              <stop offset="0.48" stopColor="#FF6B1A" stopOpacity="0.14" />
              <stop offset="1" stopColor="#FF6B1A" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={glassRimGrad} x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="rgba(255,255,255,0.28)" />
              <stop offset="0.48" stopColor="rgba(255,255,255,0.12)" />
              <stop offset="1" stopColor="rgba(255,255,255,0.06)" />
            </linearGradient>
          </defs>
          <g clipPath={`url(#${clipId})`}>
            {/* 50/50 Electric Orange & Smoked Obsidian split field */}
            <rect x="0" y="0" width="24" height="48" fill={`url(#${orangeGrad})`} />
            <rect x="24" y="0" width="24" height="48" fill={`url(#${smokeGrad})`} />
            {/* Precision meridian seam hairline */}
            <line x1="24" y1="0" x2="24" y2="48" stroke="rgba(255,255,255,0.12)" strokeWidth="0.55" />

            {/* Soft ambient shadow cast onto the split plane */}
            <ellipse cx="22.8" cy="27.2" rx="18.2" ry="16.4" fill={`url(#${shadowGrad})`} />

            {/* Sculptural matte-obsidian dark-matter cloud */}
            <path d={DARK_MATTER_OUTER} fill={`url(#${matterGrad})`} />
            <path d={DARK_MATTER_CORE} fill={`url(#${foldGrad})`} opacity="0.94" />

            {/* Sculpted charcoal fold ridges & shadow crevices (open organic curves that stay clear of the O) */}
            <path
              d="M14.2 18.8 C17.4 14.6 23.2 14.2 26.8 16.4"
              fill="none"
              stroke="rgba(255,255,255,0.13)"
              strokeWidth="1.0"
              strokeLinecap="round"
            />
            <path
              d="M27.6 15.4 C31.8 15.2 35.8 19.2 34.8 24.8"
              fill="none"
              stroke="rgba(255,255,255,0.11)"
              strokeWidth="0.95"
              strokeLinecap="round"
            />
            <path
              d="M15.4 31.4 C19.4 35.2 26.8 36 32.2 32.6"
              fill="none"
              stroke="rgba(0,0,0,0.56)"
              strokeWidth="1.15"
              strokeLinecap="round"
            />

            {/* Warm Electric Orange light bounce hugging the left obsidian coils */}
            <path d={DARK_MATTER_OUTER} fill={`url(#${emberRimGrad})`} />

            {/* Thin architectural Panchang `O` suspended over the dark-matter sculpture */}
            <g transform="translate(24 24.75) scale(0.0236)">
              <path d={LOGOTYPE_O} fill="rgba(5,6,10,0.62)" />
            </g>
            <g transform="translate(24 24) scale(0.0236)">
              <path
                d={LOGOTYPE_O}
                fill="#F7F5F0"
                stroke="#F7F5F0"
                strokeWidth="4"
                strokeLinejoin="round"
              />
            </g>
          </g>
          {/* Specular smoked-glass rim */}
          <rect
            x="0.75"
            y="0.75"
            width="46.5"
            height="46.5"
            rx="10.25"
            fill="none"
            stroke={`url(#${glassRimGrad})`}
            strokeWidth="1.2"
          />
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

/** Backwards-compatible alias used across existing components. */
export const RenMark = OubliMark
