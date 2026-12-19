import { forwardRef } from 'react'
import type { LucideProps } from 'lucide-react'

/**
 * The Oubli monochrome icon on the 24-unit grid: the wide architectural Panchang `O` straddling
 * a subtle meridian axis with a centered dark-matter nucleus, mirroring the Sign-In poster and
 * `OubliMark` tile. Matches lucide/heroicons stroke conventions.
 */
export const OubliIcon = forwardRef<SVGSVGElement, LucideProps>(function OubliIcon(
  { size = 24, strokeWidth = 1.85, absoluteStrokeWidth: _absolute, color = 'currentColor', ...props }, ref,
) {
  return (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={props['aria-label'] ? undefined : true}
      focusable="false"
      {...props}
    >
      {/* Meridian axis poles echoing the 50/50 split */}
      <path d="M12 2.2v2.4M12 19.4v2.4" strokeOpacity="0.52" />
      {/* Wide architectural Panchang O */}
      <path d="M12 5.4 C17.8 5.4 21.2 7.6 21.2 12 C21.2 16.4 17.8 18.6 12 18.6 C6.2 18.6 2.8 16.4 2.8 12 C2.8 7.6 6.2 5.4 12 5.4 Z" />
      {/* Centered dark-matter core point */}
      <circle cx="12" cy="12" r="1.65" fill={color} stroke="none" />
    </svg>
  )
})

/** Backwards-compatible alias used across existing components. */
export const RenIcon = OubliIcon
