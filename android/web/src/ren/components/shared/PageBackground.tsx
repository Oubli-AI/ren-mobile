import { memo } from 'react'

/**
 * PageBackground: the paper every page sits on, shared across Home, Discover, Squad, Execute,
 * Documents, Calendar, Vibe, Projects, and Build: one hairline at the top edge and a faint film
 * grain, with no colour and no bloom. Automatically yields to native vibrancy in Glass mode.
 */
export const PageBackground = memo(function PageBackground() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden [html.glass_&]:hidden"
    >
      {/* The top hairline */}
      <div
        className="absolute inset-x-0 top-0 h-px bg-surface-200 dark:bg-surface-800"
      />
      {/* Subtle darkroom film grain */}
      <div
        className="absolute inset-0 opacity-[0.025] mix-blend-multiply dark:opacity-[0.03] dark:mix-blend-screen"
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.88' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")",
        }}
      />
    </div>
  )
})
