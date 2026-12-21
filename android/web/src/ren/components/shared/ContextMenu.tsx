import { motion, AnimatePresence } from 'framer-motion'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useAgentUi } from '@/context/AgentUiContext'
import { useTabStore } from '@/stores/tabStore'
import { Loader } from '@/components/ai-elements/loader'
import { Suggestions, Suggestion } from '@/components/ai-elements/suggestion'
import { PromptInput, PromptInputTextarea, PromptInputFooter, PromptInputTools, PromptInputSubmit } from '@/components/ai-elements/prompt-input'
import { SpeechInput } from '@/components/ai-elements/speech-input'
import { InterestsContextItems } from '@/components/interests/InterestsContextItems'
import { ArrowLeft, X } from 'lucide-react'
import { MOD_KEY } from '@/lib/shortcuts'
import {
  ClipboardDocumentIcon,
  ScissorsIcon,
  ClipboardIcon,
  ChatBubbleLeftIcon,
  CheckIcon,
} from '@heroicons/react/24/outline'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface ContextMenuProps {
  x: number
  y: number
  isOpen: boolean
  onClose: () => void
  selectedText?: string
  /** The text field that was right-clicked: Paste goes into it. */
  pasteTarget?: HTMLElement | null
}

/** The text field a right-click landed in (an input, a textarea or an editable element), if any. */
export function pasteTargetOf(event: MouseEvent): HTMLElement | null {
  return event.target instanceof Element
    ? event.target.closest<HTMLElement>('textarea, input, [contenteditable=""], [contenteditable="true"]')
    : null
}

export function ContextMenu({ x, y, isOpen, onClose, selectedText, pasteTarget }: ContextMenuProps) {
  const {
    startAskRon,
    askRonStep,
    askRonSelectedText,
    askRonSourceUrl,
    askRonOptions,
    askRonThinkingText,
    setAskRonStep,
    selectAskRonOption,
    submitCustomAskRon,
    closeAskRon,
  } = useAgentUi()
  const { getActiveTab } = useTabStore()
  const [copiedFeedback, setCopiedFeedback] = useState<string | null>(null)
  const [customPrompt, setCustomPrompt] = useState('')
  const menuRef = useRef<HTMLDivElement>(null)

  // Adjust position to keep menu within viewport
  const [adjustedPosition, setAdjustedPosition] = useState({ x, y })

  useEffect(() => {
    if (isOpen && menuRef.current) {
      const menuRect = menuRef.current.getBoundingClientRect()
      const viewportWidth = window.innerWidth
      const viewportHeight = window.innerHeight

      let newX = x
      let newY = y

      // Adjust horizontal position
      if (x + menuRect.width > viewportWidth - 10) {
        newX = viewportWidth - menuRect.width - 10
      }

      // Adjust vertical position
      if (y + menuRect.height > viewportHeight - 10) {
        newY = viewportHeight - menuRect.height - 10
      }

      setAdjustedPosition({ x: newX, y: newY })
    } else {
      setAdjustedPosition({ x, y })
    }
  }, [isOpen, x, y])

  // Reset state when context menu opens
  useEffect(() => {
    if (isOpen) {
      setCopiedFeedback(null)
    } else {
      // Close Ask Ron UI when context menu closes
      closeAskRon()
    }
  }, [isOpen, closeAskRon])

  const showFeedback = (action: string) => {
    setCopiedFeedback(action)
    setTimeout(() => setCopiedFeedback(null), 1500)
  }

  const handleCopy = async () => {
    if (selectedText) {
      try {
        await navigator.clipboard.writeText(selectedText)
        showFeedback('Copied')
        setTimeout(onClose, 300)
      } catch (err) {
        console.error('Failed to copy:', err)
        onClose()
      }
    } else {
      onClose()
    }
  }

  const handleCopyMarkdown = async () => {
    if (selectedText) {
      try {
        // Wrap in backticks for markdown code
        await navigator.clipboard.writeText(`\`${selectedText}\``)
        showFeedback('Copied as Markdown')
        setTimeout(onClose, 300)
      } catch (err) {
        console.error('Failed to copy:', err)
        onClose()
      }
    } else {
      onClose()
    }
  }

  const handleCut = async () => {
    if (selectedText) {
      try {
        await navigator.clipboard.writeText(selectedText)
        // Execute cut command to remove selected text
        document.execCommand('cut')
        showFeedback('Cut')
        setTimeout(onClose, 300)
      } catch (err) {
        console.error('Failed to cut:', err)
        onClose()
      }
    } else {
      onClose()
    }
  }

  // Paste is the same paste event ⌘V fires, sent to the field that was right-clicked, so the field's own paste
  // handling runs (Oubli's composer turns it into an attachment card); a field that doesn't handle it gets the text.
  const handlePaste = async () => {
    const target = pasteTarget
    onClose()
    try {
      const text = await navigator.clipboard.readText()
      if (!text || !target?.isConnected) return
      // The menu lets go of focus first.
      await new Promise((resolve) => requestAnimationFrame(resolve))
      target.focus()
      const clipboardData = new DataTransfer()
      clipboardData.setData('text/plain', text)
      const event = new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true })
      if (target.dispatchEvent(event)) document.execCommand('insertText', false, text)
    } catch (err) {
      console.error('Failed to paste:', err)
    }
  }

  const handleAskRon = () => {
    if (!selectedText) return

    // Get the current tab URL
    const activeTab = getActiveTab()
    const sourceUrl = activeTab?.url || window.location.href

    // Start the Ask Ron flow
    startAskRon(selectedText, sourceUrl)
  }

  const handleCloseAskRon = () => {
    setCustomPrompt('')
    closeAskRon()
    onClose()
  }

  // Close on escape key for the custom Ask Ron panel
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }

    if (isOpen && askRonStep !== 'closed') {
      document.addEventListener('keydown', handleKeyDown)
      return () => document.removeEventListener('keydown', handleKeyDown)
    }
    return undefined
  }, [isOpen, askRonStep, onClose])

  // Determine if Ask Ron UI should be shown
  const showAskRonUI = askRonStep !== 'closed'

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop to catch clicks */}
          <div className="fixed inset-0 z-[100]" onClick={showAskRonUI ? handleCloseAskRon : onClose} />

          {/* Ask Ron UI - Options or Custom Prompt */}
          {showAskRonUI ? (
            <motion.div
              data-chrome-overlay="true"
              className="fixed z-[9999] w-[320px] max-w-[calc(100vw-20px)] rounded-xl shadow-float"
              style={{
                left: `${adjustedPosition.x}px`,
                top: `${adjustedPosition.y}px`,
              }}
            >
              <AnimatePresence mode="wait">
                {(askRonStep === 'loading' || askRonStep === 'options' || askRonStep === 'executing') && askRonSelectedText && askRonSourceUrl && (
                  <div key="options" className="w-full overflow-hidden rounded-xl border border-surface-200 bg-surface-50 dark:border-surface-700 dark:bg-surface-850">
                    <div className="flex items-center justify-between border-b border-surface-100 px-3 py-2 dark:border-surface-700">
                      <span className="text-body-xs font-medium text-ink dark:text-ink-inverse">
                        {askRonStep === 'options' ? 'Ask Oubli' : askRonThinkingText}
                      </span>
                      <button type="button" onClick={handleCloseAskRon} aria-label="Close" className="rounded-md p-1 text-ink-muted hover:bg-surface-100 hover:text-ink dark:text-ink-inverse-muted dark:hover:bg-surface-800 dark:hover:text-ink-inverse">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="border-b border-surface-100 px-3 py-2 dark:border-surface-700">
                      <p className="mb-0.5 text-[10px] text-ink-muted dark:text-ink-inverse-muted">
                        From {(() => { try { return new URL(askRonSourceUrl).hostname } catch { return 'this page' } })()}
                      </p>
                      <p className="line-clamp-1 text-body-xs italic text-ink-secondary dark:text-ink-inverse-secondary">
                        "{askRonSelectedText}"
                      </p>
                    </div>
                    <div className="p-2">
                      {askRonStep !== 'options' ? (
                        <div className="flex items-center justify-center gap-2 py-3">
                          <Loader size={16} />
                          <p className="text-body-xs text-ink-muted dark:text-ink-inverse-muted">{askRonThinkingText}</p>
                        </div>
                      ) : (
                        <Suggestions className="w-full flex-col items-stretch gap-1.5">
                          {askRonOptions.map((option) => (
                            <Suggestion
                              key={option.id}
                              suggestion={option.label}
                              onClick={() => void selectAskRonOption(option)}
                              variant="ghost"
                              className="w-full justify-start rounded-lg px-2.5 text-left text-body-xs"
                            />
                          ))}
                          <Suggestion
                            suggestion="Something else..."
                            onClick={() => setAskRonStep('custom-prompt')}
                            variant="outline"
                            className="w-full justify-start rounded-lg px-2.5 text-left text-body-xs text-muted-foreground"
                          />
                        </Suggestions>
                      )}
                    </div>
                  </div>
                )}
                {askRonStep === 'custom-prompt' && askRonSelectedText && askRonSourceUrl && (
                  <div key="prompt" className="w-full overflow-hidden rounded-xl border border-surface-200 bg-surface-0 shadow-lg dark:border-surface-700 dark:bg-surface-900">
                    <div className="flex items-center justify-between border-b border-surface-100 px-3 py-2 dark:border-surface-700">
                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => setAskRonStep('options')} aria-label="Go back" className="rounded-md p-1 text-ink-muted hover:bg-surface-100 hover:text-ink dark:text-ink-inverse-muted dark:hover:bg-surface-800 dark:hover:text-ink-inverse">
                          <ArrowLeft className="h-3.5 w-3.5" />
                        </button>
                        <span className="text-body-xs font-medium text-ink dark:text-ink-inverse">What would you like?</span>
                      </div>
                      <button type="button" onClick={handleCloseAskRon} aria-label="Close" className="rounded-md p-1 text-ink-muted hover:bg-surface-100 hover:text-ink dark:text-ink-inverse-muted dark:hover:bg-surface-800 dark:hover:text-ink-inverse">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="border-b border-surface-100 px-3 py-2 dark:border-surface-700">
                      <p className="mb-0.5 text-[10px] text-ink-muted dark:text-ink-inverse-muted">
                        Selected from {(() => { try { return new URL(askRonSourceUrl).hostname } catch { return 'this page' } })()}
                      </p>
                      <p className="line-clamp-1 text-body-xs italic text-ink-secondary dark:text-ink-inverse-secondary">
                        "{askRonSelectedText}"
                      </p>
                    </div>
                    <div className="p-2.5">
                      <PromptInput
                        onSubmit={({ text }) => {
                          const trimmed = text.trim()
                          if (!trimmed) return
                          setCustomPrompt('')
                          void submitCustomAskRon(trimmed)
                        }}
                      >
                        <PromptInputTextarea
                          autoFocus
                          value={customPrompt}
                          onChange={(e) => setCustomPrompt(e.target.value)}
                          placeholder="Tell Oubli what you want to do with this text..."
                        />
                        <PromptInputFooter>
                          <PromptInputTools>
                            <SpeechInput
                              size="icon"
                              variant="ghost"
                              className="h-7 w-7"
                              onTranscriptionChange={(transcript) => setCustomPrompt((prev) => `${prev}${prev ? ' ' : ''}${transcript}`)}
                            />
                          </PromptInputTools>
                          <PromptInputSubmit disabled={!customPrompt.trim()} />
                        </PromptInputFooter>
                      </PromptInput>
                    </div>
                  </div>
                )}
              </AnimatePresence>
            </motion.div>
          ) : (
            /* Regular Context Menu */
            <DropdownMenu open={isOpen} onOpenChange={(open) => !open && onClose()}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Context menu anchor"
                  className="fixed sr-only"
                  style={{
                    left: `${adjustedPosition.x}px`,
                    top: `${adjustedPosition.y}px`,
                  }}
                />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                ref={menuRef}
                sideOffset={0}
                align="start"
                className="fixed z-[9999] min-w-[232px] overflow-hidden rounded-xl border-border p-1 data-[state=open]:shadow-float"
                onCloseAutoFocus={(event) => event.preventDefault()}
              >
                {/* Feedback toast */}
                <AnimatePresence>
                  {copiedFeedback && (
                    <motion.div
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="absolute inset-x-0 top-0 z-10 flex h-8 items-center justify-center gap-2 bg-muted px-3 text-[12px] font-medium text-foreground"
                    >
                      <CheckIcon className="h-3.5 w-3.5 text-success" />
                      {copiedFeedback}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Standard clipboard actions */}
                {selectedText && (
                  <>
                    <MenuAction
                      icon={<ClipboardDocumentIcon className="w-4 h-4" />}
                      label="Copy"
                      onSelect={handleCopy}
                      shortcut={`${MOD_KEY}C`}
                    />
                    <MenuAction
                      icon={<ClipboardIcon className="w-4 h-4" />}
                      label="Copy as Markdown"
                      onSelect={handleCopyMarkdown}
                    />
                    <MenuAction
                      icon={<ScissorsIcon className="w-4 h-4" />}
                      label="Cut"
                      onSelect={handleCut}
                      shortcut={`${MOD_KEY}X`}
                    />
                  </>
                )}

                <MenuAction
                  icon={<ClipboardIcon className="w-4 h-4" />}
                  label="Paste"
                  onSelect={handlePaste}
                  shortcut={`${MOD_KEY}V`}
                />

                {/* Separator */}
                <div className="-mx-1 my-1 h-px bg-border" />

                {/* Ask Oubli - the menu's one volt action */}
                <DropdownMenuItem
                  onSelect={(event) => {
                    event.preventDefault()
                    handleAskRon()
                  }}
                  className="group flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 py-0 text-left transition-colors duration-150 hover:bg-blurple-50 focus:bg-blurple-50 dark:hover:bg-blurple-950/60 dark:focus:bg-blurple-950/60"
                >
                  <ChatBubbleLeftIcon className="h-4 w-4 flex-shrink-0 text-blurple-700 dark:text-blurple-300" />
                  <span className="text-[13px] font-semibold text-popover-foreground">
                    Ask Oubli
                  </span>
                  <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                    {selectedText ? 'with selection · ' : ''}{MOD_KEY}J
                  </span>
                </DropdownMenuItem>
                <InterestsContextItems onClose={onClose} />
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </>
      )}
    </AnimatePresence>
  )
}

interface MenuActionProps {
  icon: ReactNode
  label: string
  onSelect: () => void | Promise<void>
  shortcut?: string
}

function MenuAction({ icon, label, onSelect, shortcut }: MenuActionProps) {
  return (
    <DropdownMenuItem
      onSelect={(event) => {
        event.preventDefault()
        void onSelect()
      }}
      className="flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 py-0 text-left transition-colors duration-150 hover:bg-muted focus:bg-muted"
    >
      <span className="flex-shrink-0 text-muted-foreground">
        {icon}
      </span>
      <span className="flex-1 text-[13px] text-popover-foreground">
        {label}
      </span>
      {shortcut && (
        <span className="font-mono text-[11px] text-muted-foreground">
          {shortcut}
        </span>
      )}
    </DropdownMenuItem>
  )
}
