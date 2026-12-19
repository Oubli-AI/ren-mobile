import { ReactNode, useState, useEffect } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ContextMenu, pasteTargetOf } from '@/components/shared/ContextMenu'
import { DarkMatterCanvas, OubliMark, OubliWordmark } from '@/components/brand'
import { AgentUiProvider } from '@/context/AgentUiContext'
import { BRAND } from '@/lib/brand'

interface AuthPageLayoutProps {
  children: ReactNode
}

const EASE = [0.19, 1, 0.22, 1] as const

export function AuthPageLayout({ children }: AuthPageLayoutProps) {
  return (
    <AgentUiProvider>
      <AuthPageLayoutInner>{children}</AuthPageLayoutInner>
    </AgentUiProvider>
  )
}

function AuthPageLayoutInner({ children }: AuthPageLayoutProps) {
  const reduceMotion = useReducedMotion() ?? false
  const [contextMenu, setContextMenu] = useState<{
    x: number
    y: number
    isOpen: boolean
    selectedText?: string | undefined
    pasteTarget?: HTMLElement | null | undefined
  }>({
    x: 0,
    y: 0,
    isOpen: false,
  })

  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault()
      const selection = window.getSelection()
      const selectedText = selection?.toString().trim()

      setContextMenu({
        x: e.clientX,
        y: e.clientY,
        isOpen: true,
        selectedText,
        pasteTarget: pasteTargetOf(e),
      })
    }

    document.addEventListener('contextmenu', handleContextMenu)
    return () => document.removeEventListener('contextmenu', handleContextMenu)
  }, [])

  const rise = (delay: number) => ({
    initial: { opacity: 0, y: reduceMotion ? 0 : 16 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.7, delay, ease: EASE },
  })

  return (
    <div className="ron-content relative flex h-screen w-full overflow-hidden bg-surface-0 text-ink dark:bg-surface-950 dark:text-ink-inverse">
      {/* Left editorial poster: Darkmatter 50/50 Electric Orange & Smoked Obsidian split */}
      <motion.div
        className="ron-grain relative hidden flex-col justify-between overflow-hidden border-r border-surface-200 p-11 dark:border-white/[0.08] lg:flex lg:w-[52%] xl:w-[56%] xl:p-14"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6, ease: EASE }}
      >
        {/* 50/50 Electric Orange / Smoked Obsidian split canvas */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 w-1/2"
          style={{
            background:
              'radial-gradient(120% 90% at 15% 15%, rgba(255,205,120,0.22), transparent 60%), linear-gradient(160deg, #FF9A2B 0%, #FA7415 55%, #EB550A 100%)',
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 w-1/2"
          style={{
            background:
              'radial-gradient(110% 85% at 85% 20%, rgba(255,255,255,0.035), transparent 60%), linear-gradient(160deg, #21232A 0%, #15171D 54%, #0E0F14 100%)',
          }}
        />

        {/* Sculptural WebGL Dark-Matter obsidian cloud suspended over the split axis */}
        <div className="pointer-events-none absolute inset-0 z-10">
          <DarkMatterCanvas interactive={!reduceMotion} still={reduceMotion} emberIntensity={1.0} scale={0.86} />
        </div>

        {/* Top row: mark on orange left, editorial tag on dark obsidian right */}
        <div className="relative z-20 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <OubliMark className="h-7 w-7 shadow-[0_6px_18px_-4px_rgba(0,0,0,0.35)]" />
            <OubliWordmark className="text-[22px] text-[#111114]" dotClassName="text-white" />
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-[#101115]/60 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.18em] text-[#F5F3EF]/85 backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-[#FF832B] shadow-[0_0_8px_rgba(255,107,26,0.9)]" />
            Local-first
          </span>
        </div>

        {/* Center masthead over the dark-matter sculpture */}
        <div className="relative z-20 flex flex-col items-center text-center">
          <motion.p
            {...rise(0.08)}
            className="oubli-masthead text-[clamp(1.75rem,3.4vw,3.25rem)] text-[#F7F5F0] drop-shadow-[0_4px_24px_rgba(0,0,0,0.5)]"
          >
            OUBLI
          </motion.p>
          <motion.h1
            {...rise(0.16)}
            className="mt-5 font-display text-[clamp(1.5rem,2.4vw,2.25rem)] font-semibold tracking-[-0.025em] text-white drop-shadow-[0_2px_18px_rgba(0,0,0,0.65)]"
          >
            {BRAND.tagline}
          </motion.h1>
        </div>

        {/* Bottom editorial metadata split cleanly across both halves */}
        <motion.div
          {...rise(0.24)}
          className="relative z-20 flex items-center justify-between gap-4 font-mono text-[10px] uppercase tracking-[0.18em]"
        >
          <span className="text-[#111114]/75">Made for makers &amp; thinkers</span>
          <span className="text-white/55">Obsidian // Ember</span>
        </motion.div>
      </motion.div>

      {/* Right form column: smoked glass card on deep obsidian / crisp alabaster in light */}
      <div className="relative z-10 flex min-h-0 flex-1 items-start justify-center overflow-y-auto bg-surface-0 px-6 py-12 dark:bg-[#0C0D11] sm:px-10 lg:items-center lg:px-14">
        {/* Subtle ambient warm ember leak behind the auth form in dark mode */}
        <div
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-24 hidden h-80 w-80 rounded-full blur-[96px] dark:block"
          style={{ background: 'radial-gradient(circle, rgba(255,107,26,0.14), transparent 70%)' }}
        />

        <motion.div
          className="relative w-full max-w-[420px] rounded-2xl p-1 sm:p-8 dark:border dark:border-white/[0.08] dark:bg-surface-900/75 dark:shadow-[0_28px_72px_-20px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.08)] dark:backdrop-blur-xl"
          initial={{ opacity: 0, x: reduceMotion ? 0 : 16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6, delay: 0.12, ease: EASE }}
        >
          {/* Brand header when the split poster is hidden (narrow windows) */}
          <motion.div className="mb-9 space-y-3 lg:hidden" {...rise(0)}>
            <h1 className="flex items-center gap-2.5">
              <OubliMark className="h-8 w-8" />
              <OubliWordmark className="text-[28px] text-ink dark:text-ink-inverse" />
            </h1>
            <p className="font-display text-lg font-semibold tracking-tight text-ink-secondary dark:text-ink-inverse-secondary">
              {BRAND.tagline}
            </p>
          </motion.div>

          {children}

          {/* Footer */}
          <motion.p
            className="mt-8 text-[12px] leading-relaxed text-ink-secondary dark:text-ink-inverse-muted"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.5, ease: EASE }}
          >
            By continuing, you agree to our{' '}
            <a href="#" className="font-medium text-ember-600 underline-offset-2 hover:underline dark:text-ember-400">Terms</a>
            {' '}and{' '}
            <a href="#" className="font-medium text-ember-600 underline-offset-2 hover:underline dark:text-ember-400">Privacy Policy</a>
          </motion.p>
        </motion.div>
      </div>

      <ContextMenu
        x={contextMenu.x}
        y={contextMenu.y}
        isOpen={contextMenu.isOpen}
        {...(contextMenu.selectedText !== undefined ? { selectedText: contextMenu.selectedText } : {})}
        {...(contextMenu.pasteTarget !== undefined ? { pasteTarget: contextMenu.pasteTarget } : {})}
        onClose={() => setContextMenu(prev => ({ ...prev, isOpen: false }))}
      />
    </div>
  )
}
