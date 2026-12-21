import { ReactNode, useState, useEffect } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ContextMenu, pasteTargetOf } from '@/components/shared/ContextMenu'
import { OubliWordmark } from '@/components/brand'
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
    <div className="ron-content relative flex h-screen w-full overflow-hidden bg-surface-0 text-ink dark:bg-surface-900 dark:text-ink-inverse">
      {/* The poster: the tagline, the meridian with nothing left on your mind, and the name's meaning. */}
      <motion.div
        className="relative hidden flex-col justify-between border-r border-[rgb(var(--oubli-hairline))] p-11 lg:flex lg:w-[52%] xl:w-[56%] xl:p-14"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6, ease: EASE }}
      >
        <OubliWordmark className="text-[22px]" />

        <div>
          <motion.div
            {...rise(0.08)}
            className="flex items-baseline justify-between font-mono text-[11px] uppercase tracking-[0.2em] text-ink-muted dark:text-ink-inverse-muted"
          >
            <span>On your mind</span>
            <span className="tabular-nums text-ink dark:text-ink-inverse">00</span>
          </motion.div>
          <motion.div
            aria-hidden
            className="mt-4 h-px origin-left bg-volt"
            initial={{ scaleX: reduceMotion ? 1 : 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 1.1, delay: 0.2, ease: EASE }}
          />
          <motion.h1
            {...rise(0.16)}
            className="mt-10 font-display text-[clamp(3rem,6vw,6.5rem)] font-normal leading-[0.94] tracking-[-0.04em]"
          >
            Forget the
            <br />
            busywork.
          </motion.h1>
          <motion.p
            {...rise(0.24)}
            className="mt-10 max-w-[30rem] text-[15px] leading-relaxed text-ink-secondary dark:text-ink-inverse-secondary"
          >
            <span className="font-medium italic text-ink dark:text-ink-inverse">oubli</span>, French, noun. Forgetting: the relief
            of letting something go because it is in good hands.
          </motion.p>
        </div>
      </motion.div>

      {/* The form */}
      <div className="relative z-10 flex min-h-0 flex-1 items-start justify-center overflow-y-auto px-6 py-12 sm:px-10 lg:items-center lg:px-14">
        <motion.div
          className="relative w-full max-w-[400px]"
          initial={{ opacity: 0, x: reduceMotion ? 0 : 16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6, delay: 0.12, ease: EASE }}
        >
          {/* Brand header when the split poster is hidden (narrow windows) */}
          <motion.div className="mb-9 space-y-3 lg:hidden" {...rise(0)}>
            <h1>
              <OubliWordmark className="text-[26px] text-ink dark:text-ink-inverse" />
            </h1>
            <p className="font-display text-lg font-normal tracking-tight text-ink-secondary dark:text-ink-inverse-secondary">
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
            <a href="#" className="link-underline font-medium text-ink dark:text-ink-inverse">Terms</a>
            {' '}and{' '}
            <a href="#" className="link-underline font-medium text-ink dark:text-ink-inverse">Privacy Policy</a>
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
