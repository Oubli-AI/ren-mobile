import { memo } from 'react'

/**
 * PageBackground: Oubli's unified smoked-obsidian & electric-orange editorial atmosphere
 * shared across Home, Discover, Squad, Execute, Documents, Calendar, Vibe, Projects, and Build.
 *
 * Replaces the old dot-grid background with one cohesive subtle warm horizon bloom, crisp top
 * specular edge, and faint film texture. Automatically yields to native vibrancy in Glass mode.
 */
export const PageBackground = memo(function PageBackground() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden [html.glass_&]:hidden"
    >
      {/* Subtle warm electric-orange horizon light washing softly from the top edge */}
      <div
        className="absolute left-1/2 top-[-150px] h-[380px] w-[min(1080px,130vw)] -translate-x-1/2 rounded-full blur-[86px] opacity-65 dark:opacity-100"
        style={{
          background:
            'radial-gradient(closest-side, rgb(255 107 26 / 0.13) 0%, rgb(255 131 43 / 0.045) 48%, transparent 78%)',
        }}
      />
      {/* Whisper-thin hairline top edge reflection */}
      <div
        className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-ember-500/25 to-transparent dark:via-ember-400/20"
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
