/**
 * The Oubli Home page (`ron://home`, `activeTab === 'home'`):
 *
 * Editorial smoked-glass start screen inspired by both reference plates:
 * - Warm electric-orange ambient aura under deep smoked obsidian glass (transparent in Glass mode)
 * - Four-corner architectural metadata (live clock/date top-left, index tag top-right, vertical rail)
 * - Monumental sculptural `oubli` logotype with ultra-tracked Panchang editorial sub-caption
 * - Floating smoked-glass search monolith with ContextPicker, SearchDepthSelector, and luminous
 *   electric-orange CTA trigger
 * - Smoked-glass quick-dial favorites and floating editorial Environment Dock
 *
 * Search submits identically to the sidebar and URL bar (`ron://search?q=…&level=…&ctx=…`).
 */
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowUp, Loader2, Search } from 'lucide-react'
import { OubliWordmark } from '@/components/brand'
import { FavoriteLinks } from '@/components/home/FavoriteLinks'
import { TextAssist, handleAssistKey } from '@/components/shared/TextAssist'
import { buildSearchRonUrl, looksLikeUrl } from '@/components/chrome/UrlBar'
import { DESTINATIONS, openDestination } from '@/components/navigation/destinations'
import { openInternalUrl } from '@/components/board/task-detail/editor/extensions/blocks/workspace'
import { navigateTabByIdOrActive, useTabPane } from '@/context/TabPaneContext'
import { ContextPicker } from '@/components/agent-panel/ContextPicker'
import { ComposerAttachmentTray } from '@/components/agent-panel/PromptAttachments'
import { useComposerAttachments } from '@/components/agent-panel/useComposerAttachments'
import { SearchDepthSelector } from '@/components/search/SearchDepthSelector'
import { useTextAssist } from '@/hooks/useTextAssist'
import { useSearchStore } from '@/stores/searchStore'
import { useAuthStore } from '@/stores/authStore'
import { useTabStore } from '@/stores/tabStore'
import { articleDraftKey } from '@/stores/articleDraftStore'
import { useSearchAttachmentsStore } from '@/stores/searchAttachmentsStore'
import { cn } from '@/utils/cn'

const EASE = [0.19, 1, 0.22, 1] as const
const skipAddresses = (value: string) => looksLikeUrl(value.trim())

/** Live architectural timestamp for the top-left editorial frame corner (updates on the minute). */
function useEditorialClock() {
  const format = () => {
    const now = new Date()
    const day = now.toLocaleDateString('en-US', { weekday: 'short', day: '2-digit', month: 'short' }).toUpperCase()
    const time = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false })
    return { day, time }
  }
  const [stamp, setStamp] = useState(format)
  useEffect(() => {
    const id = window.setInterval(() => setStamp(format()), 30_000)
    return () => window.clearInterval(id)
  }, [])
  return stamp
}

/**
 * Smoked-obsidian atmospheric stage lighting:
 * - Dark mode: subtle incandescent electric-orange meridian glow kissing the upper horizon &
 *   warm bottom edge reflection, paired with a razor-thin vertical axis hairline and subtle film grain.
 * - Light mode: whisper-soft warm ember backlight over alabaster paper.
 * - Glass mode: stays transparent so native macOS vibrancy shines cleanly through.
 */
function AmbientAtmosphere({ compact }: { compact: boolean }) {
  const reduced = useReducedMotion()
  return (
    <motion.div
      aria-hidden
      initial={reduced ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 1.2, ease: EASE }}
      className="pointer-events-none absolute inset-0 overflow-hidden [.glass_&]:opacity-35"
    >
      {/* Top incandescent ember veil */}
      <div
        className="absolute left-1/2 top-[-120px] h-[380px] w-[min(920px,125vw)] -translate-x-1/2 rounded-full blur-[72px] opacity-60 dark:opacity-100"
        style={{
          background:
            'radial-gradient(closest-side, rgb(255 107 26 / 0.16) 0%, rgb(255 131 43 / 0.06) 46%, transparent 78%)',
        }}
      />
      {/* Subtle lower-edge warm horizon glow (echoing Motivator's framed ember spill) */}
      <div
        className="absolute bottom-[-140px] left-1/2 hidden h-[300px] w-[min(1040px,120vw)] -translate-x-1/2 rounded-full blur-[84px] dark:block"
        style={{
          background:
            'radial-gradient(closest-side, rgb(255 107 26 / 0.13) 0%, rgb(240 82 6 / 0.04) 55%, transparent 80%)',
        }}
      />
      {/* Architectural vertical meridian hairline guiding down to the logotype */}
      {!compact && (
        <div
          className="absolute left-1/2 top-0 h-[12vh] w-px -translate-x-1/2 bg-gradient-to-b from-ember-500/55 via-ink/10 to-transparent dark:from-ember-400/50 dark:via-white/[0.08]"
        />
      )}
      {/* Precision right-edge vertical rail (echoing Motivator's minimalist margin gauge) */}
      {!compact && (
        <div className="absolute right-7 top-1/2 hidden -translate-y-1/2 flex-col items-center gap-2 lg:flex">
          <span className="h-1.5 w-1.5 rounded-full border border-ember-500/80 bg-ember-500/30 shadow-[0_0_8px_rgba(255,107,26,0.6)]" />
          <span className="h-24 w-px bg-gradient-to-b from-ember-500/50 via-ink/15 to-ink/10 dark:from-ember-400/55 dark:via-white/15 dark:to-white/10" />
          <span className="h-1 w-1 rounded-full bg-ink/25 dark:bg-white/25" />
        </div>
      )}
    </motion.div>
  )
}

/** Oubli's environments, floating in a smoked-glass editorial capsule dock. */
function EnvironmentDock({ compact = false }: { compact?: boolean }) {
  const { isSplitPane, tabId } = useTabPane()
  return (
    <nav
      aria-label="Environments"
      className="oubli-smoke-glass flex max-w-full flex-nowrap items-center justify-center gap-0.5 overflow-x-auto rounded-full p-1 scrollbar-none"
    >
      {DESTINATIONS.filter((destination) => destination.id !== 'home').map(({ id, label, icon: Icon, hint }) => (
        <button
          key={id}
          type="button"
          onClick={() => openDestination(id, isSplitPane ? tabId : undefined)}
          aria-label={label}
          title={`${label}: ${hint}`}
          className={cn(
            'group relative flex shrink-0 items-center gap-1.5 rounded-full text-[12.5px] font-medium tracking-[0.01em] text-ink-secondary transition-all duration-200 ease-smooth',
            'hover:bg-ink/[0.06] hover:text-ink focus-visible:ring-offset-0',
            'dark:text-ink-inverse-secondary dark:hover:bg-white/[0.075] dark:hover:text-ink-inverse',
            compact ? 'h-8 px-2.5' : 'h-8 px-3',
          )}
        >
          <Icon
            className="h-3.5 w-3.5 shrink-0 opacity-80 transition-all duration-200 group-hover:scale-105 group-hover:text-ember-500 group-hover:opacity-100 dark:group-hover:text-ember-400"
            strokeWidth={1.75}
            aria-hidden
          />
          {!compact && <span className="hidden lg:inline">{label}</span>}
        </button>
      ))}
    </nav>
  )
}

export function SearchHome() {
  const { isSplitPane, tabId } = useTabPane()
  const reduced = useReducedMotion()
  const clock = useEditorialClock()
  const level = useSearchStore((state) => state.level)
  const userId = useAuthStore((state) => state.user?.id || 'default')
  const attachments = useComposerAttachments(articleDraftKey(userId, 'search', tabId ? `home-${tabId}` : 'home'), userId)
  const [query, setQuery] = useState('')
  const [focused, setFocused] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const [cardRight, setCardRight] = useState<number>()
  const assist = useTextAssist(query, { enabled: focused, count: 8, skip: skipAddresses })

  // Take focus on arrival unless something else (the address bar after ⌘T, a dialog, or another split pane) already has it.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (isSplitPane && useTabStore.getState().activeTabId !== tabId) return
      if (!document.activeElement || document.activeElement === document.body) inputRef.current?.focus()
    })
    return () => cancelAnimationFrame(frame)
  }, [isSplitPane, tabId])

  const navigatePane = (targetUrl: string) => {
    if (isSplitPane && tabId) {
      navigateTabByIdOrActive(tabId, targetUrl)
      return
    }
    openInternalUrl(targetUrl)
  }

  const submit = async (text: string) => {
    const trimmed = text.trim()
    if (!trimmed || sending) return
    assist.dismiss()
    setError('')
    if (looksLikeUrl(trimmed) && !trimmed.startsWith('ron://search') && !attachments.count) {
      navigatePane(trimmed)
      setQuery('')
      return
    }
    let contextId: string | null = null
    if (attachments.count) {
      setSending(true)
      try {
        contextId = useSearchAttachmentsStore.getState().save(await attachments.forSend())
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause))
        return
      } finally {
        setSending(false)
      }
    }
    navigatePane(buildSearchRonUrl(trimmed, level, contextId))
    setQuery('')
    if (contextId) attachments.clearContexts()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (handleAssistKey(event, assist, (text) => void submit(text), (text) => { setQuery(text); assist.dismiss() })) return
    if (event.key === 'Escape') inputRef.current?.blur()
  }

  const canSubmit = Boolean(query.trim()) && !sending
  const onSubmit = (event: FormEvent) => { event.preventDefault(); void submit(query) }
  const rise = (delay: number) => reduced ? {} : {
    initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.65, ease: EASE, delay },
  }

  return (
    <div
      className={cn(
        'ron-grain relative flex min-h-full flex-col items-center text-ink dark:text-ink-inverse',
        isSplitPane ? 'px-3 pb-3.5 pt-4' : 'px-6 pb-8 pt-[14vh]',
      )}
    >
      <AmbientAtmosphere compact={isSplitPane} />

      {/* Four-corner editorial header strip (hidden inside compact split panes) */}
      {!isSplitPane && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between px-7 pt-5 sm:px-9"
        >
          <div className="flex items-center gap-3 font-mono text-[10.5px] uppercase tracking-[0.16em] text-ink-muted dark:text-ink-inverse-muted">
            <span className="h-px w-6 bg-ember-500/75" />
            <span className="tabular-nums">{clock.day}</span>
            <span className="opacity-40">·</span>
            <span className="tabular-nums text-ink-secondary dark:text-ink-inverse-secondary">{clock.time}</span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.18em] text-ink-muted dark:text-ink-inverse-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-ember-500 shadow-[0_0_8px_rgba(255,107,26,0.9)]" />
            <span>01 // HOME</span>
          </div>
        </div>
      )}

      {/* Monumental thin O U B L I Wordmark + ultra-tracked editorial subtitle */}
      <motion.div {...rise(0)} className="relative flex flex-col items-center">
        <h1 className="relative">
          <OubliWordmark
            variant="hairline"
            className={cn(
              'text-ink dark:text-ink-inverse dark:drop-shadow-[0_10px_36px_rgb(255_107_26/0.16)]',
              isSplitPane ? 'text-[38px]' : 'text-[58px] sm:text-[78px]',
            )}
          />
        </h1>
        {!isSplitPane && (
          <p className="mt-4 font-masthead text-[9.5px] font-light uppercase tracking-[0.46em] text-ink-muted [text-indent:0.46em] dark:text-ink-inverse-muted">
            Forget the busywork
          </p>
        )}
      </motion.div>

      {/* Smoked-glass search monolith */}
      <motion.form
        {...rise(0.08)}
        role="search"
        onSubmit={onSubmit}
        className={cn('relative w-full max-w-[700px]', isSplitPane ? 'mt-4' : 'mt-11')}
      >
        <div
          ref={cardRef}
          className={cn(
            'ron-field oubli-smoke-glass rounded-[22px] transition-all duration-250 ease-smooth',
            focused
              ? 'border-ember-500/75 ring-[3px] ring-ember-500/15 dark:border-ember-400/70 dark:shadow-[0_22px_62px_-18px_rgba(255,107,26,0.28),inset_0_1px_0_rgba(255,255,255,0.14)] dark:ring-ember-400/15'
              : 'hover:border-surface-300 dark:hover:border-white/[0.15]',
          )}
        >
          <ComposerAttachmentTray attachments={attachments} className="px-5 pt-4" />
          <label className={cn('flex items-center gap-3.5 px-5 pb-2', isSplitPane ? 'pt-3' : 'pt-4')}>
            <Search
              className={cn(
                'h-[19px] w-[19px] shrink-0 transition-colors duration-200',
                focused ? 'text-ember-500 dark:text-ember-400' : 'text-ink-muted dark:text-ink-inverse-muted',
              )}
              strokeWidth={1.75}
              aria-hidden
            />
            <span className="sr-only">Search the web or ask Oubli</span>
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onKeyDown={onKeyDown}
              id={isSplitPane && tabId ? `home-search-bar-${tabId}` : 'home-search-bar'}
              data-testid="home-search-input"
              placeholder="Search the web or ask Oubli"
              autoComplete="off"
              spellCheck={false}
              className={cn(
                'min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-muted focus-visible:ring-0 focus-visible:ring-offset-0 dark:text-ink-inverse dark:placeholder:text-ink-inverse-muted',
                isSplitPane ? 'h-9 text-[15.5px]' : 'h-11 text-[17px]',
              )}
            />
          </label>
          <div className="flex items-center gap-1.5 border-t border-ink/[0.05] px-3.5 py-2.5 dark:border-white/[0.06]">
            <span
              onPointerDownCapture={() => setCardRight(cardRef.current?.getBoundingClientRect().right)}
              onKeyDownCapture={() => setCardRight(cardRef.current?.getBoundingClientRect().right)}
            >
              <ContextPicker
                selectedContexts={attachments.contexts}
                onContextsChange={attachments.setContexts}
                anchor="bottom"
                width={320}
                maxListHeight={260}
                boundsRight={cardRight}
              />
            </span>
            <div className="flex-1" />
            <SearchDepthSelector size="md" />
            <button
              type="submit"
              disabled={!canSubmit}
              aria-label="Search"
              title="Search"
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all duration-200 ease-smooth',
                canSubmit
                  ? 'oubli-cta text-[#101115]'
                  : 'bg-surface-100 text-ink-muted dark:bg-white/[0.06] dark:text-ink-inverse-muted',
              )}
            >
              {sending ? <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden /> : <ArrowUp className="h-[18px] w-[18px]" strokeWidth={2.25} />}
            </button>
          </div>
        </div>
        {focused && (
          <TextAssist
            assist={assist}
            placement="below"
            className="z-20"
            onPick={(text) => void submit(text)}
            onCorrect={(text) => { setQuery(text); assist.dismiss(); inputRef.current?.focus() }}
          />
        )}
        {error && <p role="alert" className="mt-3 text-center text-[12.5px] text-red-600 dark:text-red-400">{error}</p>}
      </motion.form>

      {/* Smoked-glass Quick Dial favorites */}
      <motion.div {...rise(0.16)} className={cn('relative w-full max-w-[700px]', isSplitPane ? 'mt-4' : 'mt-10')}>
        <FavoriteLinks variant="dial" />
      </motion.div>

      {/* Floating editorial Environment Dock */}
      <motion.div {...rise(0.24)} className={cn('relative mt-auto', isSplitPane ? 'pt-4' : 'pt-12')}>
        <EnvironmentDock compact={isSplitPane} />
      </motion.div>
    </div>
  )
}
