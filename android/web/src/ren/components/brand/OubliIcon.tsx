import { forwardRef } from 'react'
import type { LucideProps } from 'lucide-react'

/**
 * The Oubli icon on the 24-unit grid: the monogram of `OubliMark`, the wide Panchang `O` and the `I` beside it,
 * drawn to lucide's stroke conventions.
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
      <path d="M9.6 6.8C14.4 6.8 16.9 8.4 16.9 12C16.9 15.6 14.4 17.2 9.6 17.2C4.8 17.2 2.3 15.6 2.3 12C2.3 8.4 4.8 6.8 9.6 6.8Z" />
      <path d="M21.2 6.8v10.4" />
    </svg>
  )
})
