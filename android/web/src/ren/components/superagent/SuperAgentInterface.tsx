/**
 * SuperAgent Interface - Revolutionary Redesign
 * 
 * A next-generation AI command interface featuring:
 * - AI Elements library integration (PromptInput, Suggestions, Reasoning)
 * - Orchestration visualization (Graph/Workflow/Swarm task views)
 * - Neural grid ambient background with breathing glow
 * - Holographic tagline with shimmer effect
 * - Orchestration mode selector
 */

import { useState, useRef, useEffect, useMemo, useCallback, memo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { cn } from '@/utils/cn'
import { Gamepad2 } from 'lucide-react'
import { useAgentUi } from '@/context/AgentUiContext'
import { Marker, RenIcon } from '@/components/brand'
import { PageBackground } from '@/components/shared/PageBackground'
import { ConversationProvider } from '@elevenlabs/react'
import { DEFAULT_SELECTION, ModelSelector, useAgentModels, withElevenLabs } from '@/components/agent-panel/ModelSelector'
import { MessageBubble as PanelMessageBubble } from '@/components/agent-panel/AgentPanel'
import { ElevenLabsApproval, useElevenLabsAgents } from '@/components/agent-panel/ElevenLabsAgent'
import { ELEVENLABS_PROVIDER } from '@/lib/elevenlabs-agents'
import { useAuthStore } from '@/stores/authStore'

// AI Elements
import { Suggestions, Suggestion } from '@/components/ai-elements/suggestion'
import { ChainOfThoughtMessage } from '@/components/ai-elements/chain-of-thought-message'
import { TextAttachmentCard } from '@/components/ai-elements/text-attachment-card'
import type { TextAttachment } from '@/components/ai-elements/types'

// Orchestration visualization
import { useOrchestrationStore } from '@/stores/orchestrationStore'
import { handleOrchestrationDataPart } from '@/utils/orchestration-stream'

// Preview Panel
import { PreviewPanel } from '@/components/ai-elements/preview-panel'
import { usePreviewStore } from '@/stores/previewStore'

// Context
import { ContextPicker, type ContextItem } from '@/components/agent-panel/ContextPicker'
import { API_BASE_URL } from '@/lib/api-base'
import { fileToDataUrl, makePastedTextFilename } from '@/utils/file-utils'

import type { UIMessage } from '@ai-sdk/react'
import { type TextUIPart, isDataUIPart } from 'ai'
import { Message, MessageAvatar, MessageContent } from '@/components/ai-elements/message'
import type { Citation } from '@/components/ai-elements/response-with-citations'

type MessagePart = UIMessage['parts'][number]
/** ElevenLabs' replies carry no `render_ui` views. */
const NO_VIEWS: ReadonlySet<string> = new Set()
type OrchestrationMode = 'workflow' | 'swarm' | 'graph'

interface UrlAttachment {
  id: string
  url: string
  domain: string
  favicon: string
}

const EASE = [0.16, 1, 0.3, 1] as const
const LARGE_PASTE_THRESHOLD_CHARS = 2000

const CHAT_API = `${API_BASE_URL}/chat`
const SUPERAGENT_SESSION_STORAGE_KEY = 'ron.superagent.session_id'
const URL_REGEX = /https?:\/\/[^\s<>"{}|\\^`\[\]]+/gi
type SuperAgentStatus = 'ready' | 'submitted' | 'streaming' | 'error'

function generateSuperAgentSessionId(): string {
  return `superagent-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

function persistSuperAgentSessionId(sessionId: string): void {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(SUPERAGENT_SESSION_STORAGE_KEY, sessionId)
}

function getOrCreateSuperAgentSessionId(): string {
  if (typeof window === 'undefined') return generateSuperAgentSessionId()
  const existing = window.localStorage.getItem(SUPERAGENT_SESSION_STORAGE_KEY)
  if (existing && existing.trim()) return existing
  const created = generateSuperAgentSessionId()
  window.localStorage.setItem(SUPERAGENT_SESSION_STORAGE_KEY, created)
  return created
}

/**
 * Read the numbered citations off a terminal AgentPanelResponse data part.
 *
 * The backend emits `citations` already shaped as the native `Citation`
 * interface from response-with-citations.tsx, so there is nothing to normalize:
 * grok fills in number/title/url/snippet against the Pydantic schema.
 */
function extractCitationsFromParts(parts: MessagePart[]): Citation[] {
  const citations: Citation[] = []

  for (const part of parts) {
    if (!isDataUIPart(part)) continue
    const { data } = part as { data?: { citations?: Citation[] } }
    if (Array.isArray(data?.citations)) citations.push(...data.citations)
  }

  return citations
}

function createTextPart(text: string): TextUIPart {
  return { type: 'text', text } as TextUIPart
}

/**
 * The frames emitted by /chat in agent/api/endpoints/chat.py.
 *
 * `panel` carries the schema-validated AgentPanelResponse spread at the top
 * level, so its fields match the Pydantic models one-for-one.
 */
type StreamFrame = {
  type: 'start' | 'delta' | 'reasoning' | 'panel' | 'error' | string
  text?: string
  error?: string
  model_id?: string
  answer?: string
  reasoning?: string
  steps?: unknown[]
  results?: unknown[]
  images?: unknown[]
  citations?: Citation[]
  data?: unknown
}

function getSendText(message: unknown): string {
  if (typeof message === 'string') return message
  if (message && typeof message === 'object' && 'text' in message) {
    const text = (message as { text?: unknown }).text
    return typeof text === 'string' ? text : ''
  }
  return ''
}

function useSuperAgentChat(
  sessionIdRef: React.MutableRefObject<string>,
  selectedModel: string,
  selectedProvider: string,
  selectedEffort: string,
) {
  const [messages, setMessages] = useState<UIMessage[]>([])
  const [status, setStatus] = useState<SuperAgentStatus>('ready')

  const clearError = useCallback(() => {
    setStatus('ready')
  }, [])

  const sendMessage = useCallback(
    async (message: unknown) => {
      const text = getSendText(message).trim()
      if (!text) return

      const userMessage = {
        id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        role: 'user',
        parts: [createTextPart(text)],
      } as UIMessage
      const assistantId = `a-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      const assistantMessage = {
        id: assistantId,
        role: 'assistant',
        parts: [createTextPart('')],
      } as UIMessage

      setMessages((prev) => [...prev, userMessage, assistantMessage])
      setStatus('submitted')

      try {
        console.info('[SuperAgent] sending chat turn', {
          sessionId: sessionIdRef.current,
          requestedModel: selectedModel,
        })
        const response = await fetch(CHAT_API, {
          credentials: 'include',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            session_id: sessionIdRef.current,
            user_id: 'default',
            message: text,
            browser_context: { surface: 'superagent' },
            model: selectedModel,
            provider: selectedProvider,
            reasoning_effort: selectedEffort || null,
          }),
        })

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`)
        }
        if (!response.body) {
          throw new Error('No response body')
        }

        setStatus('streaming')
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let loggedActiveModel = false

        /** Append a streamed delta to the assistant's single text part. */
        const appendText = (chunk: string) => {
          if (!chunk) return
          setMessages((prev) => prev.map((item) => {
            if (item.id !== assistantId) return item
            const others = item.parts.filter((part) => part.type !== 'text')
            const current = item.parts
              .filter((part) => part.type === 'text')
              .map((part) => (part as TextUIPart).text)
              .join('')
            return { ...item, parts: [...others, createTextPart(current + chunk)] } as UIMessage
          }))
        }

        /** Append a reasoning delta to the assistant's single reasoning part. */
        const appendReasoning = (chunk: string) => {
          if (!chunk) return
          setMessages((prev) => prev.map((item) => {
            if (item.id !== assistantId) return item
            const others = item.parts.filter((part) => part.type !== 'reasoning')
            const current = item.parts
              .filter((part) => part.type === 'reasoning')
              .map((part) => (part as { text?: string }).text ?? '')
              .join('')
            return {
              ...item,
              parts: [{ type: 'reasoning', text: current + chunk } as MessagePart, ...others],
            } as UIMessage
          }))
        }

        while (true) {
          const { value, done } = await reader.read()
          if (done) break
          if (!value) continue

          buffer += decoder.decode(value, { stream: true })
          const lines = buffer.split('\n')
          buffer = lines.pop() ?? ''

          for (const rawLine of lines) {
            const line = rawLine.trim()
            if (!line.startsWith('data:')) continue
            const jsonText = line.slice(5).trim()
            if (!jsonText) continue

            if (jsonText === '[DONE]') continue

            const event = JSON.parse(jsonText) as StreamFrame

            if (event.type === 'start') {
              if (!loggedActiveModel && typeof event.model_id === 'string') {
                loggedActiveModel = true
                console.info('[SuperAgent] backend active model', {
                  sessionId: sessionIdRef.current,
                  requestedModel: selectedModel,
                  activeModel: event.model_id,
                })
              }
            } else if (event.type === 'delta') {
              appendText(event.text ?? '')
            } else if (event.type === 'reasoning') {
              appendReasoning(event.text ?? '')
            } else if (event.type === 'panel') {
              // Terminal frame: schema-validated AgentPanelResponse. `answer` is
              // authoritative, so it replaces the streamed deltas rather than
              // appending to them.
              const { type: _type, ...panel } = event
              setMessages((prev) => prev.map((item) => {
                if (item.id !== assistantId) return item
                const reasoningParts = item.parts.filter((part) => part.type === 'reasoning')
                return {
                  ...item,
                  parts: [
                    ...reasoningParts,
                    createTextPart(panel.answer ?? ''),
                    { type: 'data-agent-panel', data: panel } as MessagePart,
                  ],
                } as UIMessage
              }))
            } else if (event.type === 'error') {
              throw new Error(typeof event.error === 'string' ? event.error : 'Agent stream failed')
            } else if (typeof event.type === 'string') {
              handleOrchestrationDataPart(event as { type: string; data?: any })
            }
          }
        }

        setStatus('ready')
      } catch (error) {
        console.error('[SuperAgentInterface] API Error:', error)
        console.error('[SuperAgentInterface] Failed to connect to backend at:', CHAT_API)
        setMessages((prev) => prev.map((item) => {
          if (item.id !== assistantId) return item
          const currentText = item.parts
            .filter((part) => part.type === 'text')
            .map((part) => (part as TextUIPart).text)
            .join('')
          if (currentText) return item
          return {
            ...item,
            parts: [createTextPart(error instanceof Error ? error.message : 'Agent stream failed')],
          } as UIMessage
        }))
        setStatus('error')
      }
    },
    [selectedModel, selectedProvider, selectedEffort, sessionIdRef],
  )

  return { messages, sendMessage, status, setMessages, clearError }
}

// ─────────────────────────────────────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────────────────────────────────────

/** ElevenLabs' SDK keeps its conversation in a provider, which Vibe's ElevenLabs agents need around them. */
export function SuperAgentInterface() {
  return <ConversationProvider><VibeAgent /></ConversationProvider>
}

function VibeAgent() {
  const sessionIdRef = useRef<string>(getOrCreateSuperAgentSessionId())
  const { refresh: refreshModels, ...modelCatalogue } = useAgentModels()
  // Opens on the backend's default model (Mistral 5 Flash); the owner's ElevenLabs agents stay a choice.
  const [selection, setSelection] = useState(DEFAULT_SELECTION)
  const userId = useAuthStore((state) => state.user?.id || 'default')
  const elevenLabs = useElevenLabsAgents(userId)
  const eleven = selection.provider === ELEVENLABS_PROVIDER
  const endElevenLabs = elevenLabs.end
  useEffect(() => { if (!eleven) endElevenLabs() }, [eleven, endElevenLabs])
  const { messages, sendMessage, status: chatStatus, setMessages, clearError } = useSuperAgentChat(
    sessionIdRef,
    selection.model,
    selection.provider,
    selection.effort,
  )

  // State
  const [input, setInput] = useState('')
  const [selectedContexts, setSelectedContexts] = useState<ContextItem[]>([])
  const [textAttachments, setTextAttachments] = useState<TextAttachment[]>([])
  const [urlAttachments, setUrlAttachments] = useState<UrlAttachment[]>([])
  const [isDeepResearch, setIsDeepResearch] = useState(false)
  const [orchestrationMode, setOrchestrationMode] = useState<OrchestrationMode>('workflow')
  const [previewContent, setPreviewContent] = useState<{
    type: 'code' | 'document' | 'browser'
    content: string
    title?: string
  } | null>(null)

  // Orchestration store
  // Preview store (for browser/project automation previews)
  const isPreviewOpen = usePreviewStore(state => state.isOpen)

  const status = eleven ? 'ready' : chatStatus
  const isTyping = status === 'streaming' || status === 'submitted'
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const isEmpty = (eleven ? elevenLabs.messages : messages).length === 0

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    setTimeout(() => inputRef.current?.focus(), 300)
  }, [])


  // ─────────────────────────────────────────────────────────────────────────────
  // Handlers
  // ─────────────────────────────────────────────────────────────────────────────

  const convertBlobUrlToDataUrl = async (url: string): Promise<string | null> => {
    try {
      const response = await fetch(url)
      const blob = await response.blob()
      return new Promise((resolve) => {
        const reader = new FileReader()
        reader.onloadend = () => resolve(reader.result as string)
        reader.onerror = () => resolve(null)
        reader.readAsDataURL(blob)
      })
    } catch {
      return null
    }
  }

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData.items || [])
    const fileItems = items
      .filter((item) => item.kind === 'file')
      .map((item) => item.getAsFile())
      .filter((f): f is File => Boolean(f))

    if (fileItems.length > 0) {
      e.preventDefault()
      const newAttachments = await Promise.all(fileItems.map(async (file) => {
        const dataUrl = await fileToDataUrl(file)
        return {
          id: Math.random().toString(36).substr(2, 9),
          file,
          dataUrl,
          preview: dataUrl,
        } as TextAttachment
      }))
      setTextAttachments(prev => [...prev, ...newAttachments])
      return
    }

    const text = e.clipboardData.getData('text/plain')
    
    // Detect URLs in pasted text
    const urls = text.match(URL_REGEX)
    if (urls && urls.length > 0) {
      e.preventDefault()
      const newUrlAttachments: UrlAttachment[] = urls.map(url => {
        let domain = 'link'
        try {
          domain = new URL(url).hostname.replace(/^www\./, '')
        } catch { /* ignore */ }
        return {
          id: Math.random().toString(36).substr(2, 9),
          url,
          domain,
          favicon: `https://www.google.com/s2/favicons?domain=${domain}&sz=32`,
        }
      })
      // Remove duplicates by URL
      setUrlAttachments(prev => {
        const existing = new Set(prev.map(u => u.url))
        return [...prev, ...newUrlAttachments.filter(u => !existing.has(u.url))]
      })
      // Keep any remaining text after removing URLs
      const remainingText = text.replace(URL_REGEX, '').trim()
      if (remainingText) {
        setInput(prev => prev + remainingText)
      }
      return
    }
    
    if (text && text.length >= LARGE_PASTE_THRESHOLD_CHARS) {
      e.preventDefault()
      const file = new File([text], makePastedTextFilename(), { type: 'text/plain' })
      const dataUrl = await fileToDataUrl(file)
      const newAttachment: TextAttachment = {
        id: Math.random().toString(36).substr(2, 9),
        file,
        dataUrl,
        preview: dataUrl,
      }
      setTextAttachments(prev => [...prev, newAttachment])
    }
  }

  const handleSubmit = async (text?: string) => {
    const messageText = text || input.trim()
    const canSend = status === 'ready' || status === 'error'
    if ((!messageText && textAttachments.length === 0) || !canSend) return

    if (status === 'error') {
      clearError()
    }

    setInput('')
    if (eleven) {
      // The ElevenLabs text agent gets the message as typed, with the links added to it.
      elevenLabs.send(urlAttachments.length ? `${messageText}\n\nReferences:\n${urlAttachments.map(u => u.url).join('\n')}` : messageText)
      setUrlAttachments([])
      return
    }

    let finalMessage = messageText
    let tempFiles: { type: 'file'; mediaType: string; filename: string; url: string }[] = []

    // Include URL attachments in the message
    if (urlAttachments.length > 0) {
      const urlList = urlAttachments.map(u => u.url).join('\n')
      finalMessage = `${messageText}\n\nReferences:\n${urlList}`
    }

    if (selectedContexts.length > 0) {
      // 1. Fetch full data for any 'tab' contexts
      const enrichedContexts = await Promise.all(
        selectedContexts.map(async (c) => {
          if (c.type === 'tab' && typeof window !== 'undefined' && (window as any).electron?.tabs?.getContext) {
            try {
              // Fetch complete context from Electron (DOM, Screenshot, etc.)
              const fullData = await (window as any).electron.tabs.getContext(c.id)
              return { ...c, fullData }
            } catch (err) {
              console.error(`Failed to fetch context for tab ${c.id}:`, err)
              return c
            }
          }
          return c
        })
      )

      // 2. Process contexts into file attachments
      const contextSummaries: string[] = []

      enrichedContexts.forEach(c => {
        if (c.type === 'tab') {
          contextSummaries.push(`[Context: Tab] ${c.title || c.name} (${c.url})`)
          
          const data = (c as any).fullData
          if (data) {
            // Create .txt attachment for page content
            const textContent = [
              `Title: ${data.title}`,
              `URL: ${data.url}`,
              `\n--- PAGE TEXT CONTENT ---\n${data.dom?.text || ''}`,
              `\n--- PAGE HTML SOURCE ---\n${data.dom?.html?.slice(0, 50000) || ''}` // Cap HTML to 50k
            ].join('\n')

            try {
              // Unicode-safe base64 encoding for data URL
              const base64Content = window.btoa(unescape(encodeURIComponent(textContent)))
              
              tempFiles.push({
                type: 'file',
                mediaType: 'text/plain',
                filename: `[Tab] ${c.title || 'Page'}.txt`,
                url: `data:text/plain;base64,${base64Content}`
              })
            } catch (e) {
              console.error('Failed to create text attachment for tab', e)
            }

            // Create .png attachment for screenshot
            if (data.screenshot) {
              tempFiles.push({
                type: 'file',
                mediaType: 'image/png',
                filename: `[Tab] ${c.title || 'Page'}.png`,
                url: `data:image/png;base64,${data.screenshot}`
              })
            }
          }
        } else {
          contextSummaries.push(`[Context: ${c.type}] ${c.name} - ${c.description || ''}`)
        }
      })

      if (contextSummaries.length > 0) {
        finalMessage = `Context:\n${contextSummaries.join('\n')}\n\n${messageText}`
      } else {
        finalMessage = messageText
      }
    }

    if (isDeepResearch) {
      finalMessage = `[Deep Research Mode]\n${finalMessage}`
    }

    // Add orchestration mode context
    finalMessage = `[Orchestration Mode: ${orchestrationMode}]\n${finalMessage}`

    let files: { type: 'file'; mediaType: string; filename: string; url: string }[] | undefined
    
    if (textAttachments.length > 0) {
      files = await Promise.all(
        textAttachments.map(async (item) => {
          let dataUrl = item.dataUrl
          if (dataUrl.startsWith('blob:')) {
            const converted = await convertBlobUrlToDataUrl(dataUrl)
            if (converted) dataUrl = converted
          }
          return {
            type: 'file' as const,
            mediaType: item.file.type || 'text/plain',
            filename: item.file.name,
            url: dataUrl,
          }
        })
      )
    }

    if (tempFiles.length > 0) {
      files = files ? [...files, ...tempFiles] : tempFiles
    }
    
    setTextAttachments([])
    setUrlAttachments([])
    sendMessage({ text: finalMessage || 'Sent with attachments', files } as any)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
  }

  const handleNewChat = () => {
    const newSessionId = generateSuperAgentSessionId()
    sessionIdRef.current = newSessionId
    persistSuperAgentSessionId(newSessionId)
    setMessages([])
    elevenLabs.reset()
    setInput('')
    setSelectedContexts([])
    setTextAttachments([])
    setUrlAttachments([])
    setPreviewContent(null)
    useOrchestrationStore.getState().reset()
    setTimeout(() => inputRef.current?.focus(), 100)
  }

  const handleTextAttachmentRemove = (id: string) => {
    setTextAttachments(prev => prev.filter(att => att.id !== id))
  }

  const handleTextAttachmentUpdate = (
    id: string,
    next: Pick<TextAttachment, 'file' | 'dataUrl' | 'preview'>
  ) => {
    setTextAttachments(prev => prev.map(att =>
      att.id === id ? { ...att, ...next } : att
    ))
  }

  const handleUrlAttachmentRemove = (id: string) => {
    setUrlAttachments(prev => prev.filter(u => u.id !== id))
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────────────────────────────────────

  return (
    <div className="h-full flex flex-col relative isolate overflow-hidden bg-surface-50 dark:bg-surface-900">
      <PageBackground />

      {/* Header */}
      <motion.header
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.1 }}
        className="relative z-10 flex-shrink-0 px-6 py-3.5 flex items-center justify-between border-b border-surface-200/70 dark:border-surface-800/80 bg-surface-0/70 dark:bg-surface-900/70 backdrop-blur-xl"
      >
        <div className="flex items-center gap-2.5">
          <RenIcon aria-hidden size={18} className="text-volt" />
          <span className="text-[13px] font-semibold tracking-[-0.01em] text-ink dark:text-ink-inverse">Vibe</span>
        </div>

        <div className="flex items-center gap-3">
          <ModelSelector
            value={selection.model}
            provider={selection.provider}
            effort={selection.effort}
            {...withElevenLabs(modelCatalogue)}
            disabled={isTyping || (eleven && elevenLabs.messages.length > 0)}
            onChange={(model, provider, effort) => setSelection({ model, provider, effort })}
            onOpen={refreshModels}
            className="ron-field w-[240px]"
          />
          <DeepResearchToggle enabled={isDeepResearch} onChange={setIsDeepResearch} />
          
          <button
            onClick={handleNewChat}
            className="p-2 rounded-lg text-ink-muted dark:text-ink-inverse-muted hover:text-ink dark:hover:text-ink-inverse hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
            title="New conversation"
          >
            <PlusIcon className="w-4 h-4" />
          </button>
        </div>
      </motion.header>

      {/* Main Content */}
      <div className="relative z-10 flex-1 min-h-0 flex">
        <div className="flex-1 flex flex-col min-h-0">
          <AnimatePresence mode="wait">
            {isEmpty ? (
              <EmptyState 
                key="empty" 
                onSuggestionClick={handleSubmit}
                orchestrationMode={orchestrationMode}
                onModeChange={setOrchestrationMode}
              />
            ) : (
              <motion.div
                key="messages"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex-1 min-h-0 overflow-y-auto scrollbar-thin px-6 py-4 space-y-4"
              >
                {eleven ? elevenLabs.messages.map((message) => (
                  <PanelMessageBubble key={message.id} message={message} status="completed" onUiAction={() => {}} superseded={NO_VIEWS} />
                )) : messages.map((message) => (
                  <MessageBubble key={message.id} message={message} />
                ))}
                {eleven && elevenLabs.error && <p role="alert" className="text-xs text-amber-700 dark:text-amber-300">{elevenLabs.error}</p>}
                
                {isTyping && messages[messages.length - 1]?.role === 'user' && (
                  <TypingIndicator />
                )}

                <div ref={messagesEndRef} />
              </motion.div>
            )}
          </AnimatePresence>

          {eleven && <ElevenLabsApproval agents={elevenLabs} />}
          {/* Input Area */}
          <div className={cn(
            "flex-shrink-0 px-6 pb-6 pt-2",
            isEmpty && "flex-1 flex flex-col items-center justify-center"
          )}>
            <div className={cn("w-full", isEmpty ? "max-w-2xl" : "max-w-4xl mx-auto")}>
              {/* Attachments */}
              {textAttachments.length > 0 && (
                <div className="mb-3 flex flex-wrap gap-2">
                  {textAttachments.map(attachment => (
                    <TextAttachmentCard
                      key={attachment.id}
                      attachment={attachment}
                      onRemove={handleTextAttachmentRemove}
                      onUpdate={handleTextAttachmentUpdate}
                    />
                  ))}
                </div>
              )}

              {/* Context chips */}
              {selectedContexts.length > 0 && (
                <div className="mb-3 flex flex-wrap gap-2">
                  {selectedContexts.map(context => (
                    <ContextChip
                      key={context.id}
                      context={context}
                      onRemove={() => setSelectedContexts(prev => prev.filter(c => c.id !== context.id))}
                    />
                  ))}
                </div>
              )}

              {/* URL badges */}
              {urlAttachments.length > 0 && (
                <div className="mb-3 flex flex-wrap gap-2">
                  {urlAttachments.map(urlAtt => (
                    <UrlBadge
                      key={urlAtt.id}
                      attachment={urlAtt}
                      onRemove={() => handleUrlAttachmentRemove(urlAtt.id)}
                    />
                  ))}
                </div>
              )}

              {/* Command Nexus Input — unified Oubli smoked-glass composer */}
              <div 
                className={cn(
                  "ron-field oubli-smoke-glass relative rounded-2xl transition-all duration-200 ease-smooth",
                  "focus-within:border-ember-500/75 focus-within:ring-[3px] focus-within:ring-ember-500/15",
                  "dark:focus-within:border-ember-400/75 dark:focus-within:shadow-[0_18px_48px_-14px_rgba(255,107,26,0.28)] dark:focus-within:ring-ember-400/15",
                  input ? "border-ember-500/40 dark:border-ember-400/40" : "hover:border-surface-300 dark:hover:border-white/[0.15]",
                )}
              >
                <div className="flex items-center gap-2 px-4 py-3">
                  <ContextPicker
                    selectedContexts={selectedContexts}
                    onContextsChange={setSelectedContexts}
                  />

                  <textarea
                    ref={inputRef}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    onPaste={handlePaste}
                    placeholder="What would you like to accomplish?"
                    rows={1}
                    className={cn(
                      "flex-1 resize-none py-1",
                      "bg-transparent",
                      "text-body-md text-ink dark:text-ink-inverse",
                      "placeholder:text-ink-muted/60 dark:placeholder:text-ink-inverse-muted/60",
                      "outline-none focus-visible:ring-0 focus-visible:ring-offset-0",
                      "min-h-[28px] max-h-32",
                    )}
                  />
                  
                  <motion.button
                    onClick={() => handleSubmit()}
                    disabled={(!input.trim() && textAttachments.length === 0) || (status !== 'ready' && status !== 'error')}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className={cn(
                      "flex-shrink-0 w-9 h-9 rounded-full",
                      "flex items-center justify-center",
                      "transition-all duration-200",
                      (input.trim() || textAttachments.length > 0) && status === 'ready'
                        ? "oubli-cta text-[#101115]"
                        : "bg-surface-200 dark:bg-white/[0.06] text-ink-muted/50"
                    )}
                  >
                    <ArrowUpIcon className="w-4 h-4" />
                  </motion.button>
                </div>
              </div>

              <p className="text-center text-[11px] text-ink-muted/40 dark:text-ink-inverse-muted/40 mt-3 tracking-wide">
                ↵ to send{isDeepResearch && ' · Deep Research enabled'}
              </p>
            </div>
          </div>
        </div>

        {/* Preview Panel - Old style (for backward compatibility) */}
        <AnimatePresence>
          {previewContent && (
            <motion.aside
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 420, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.35, ease: EASE }}
              className="flex-shrink-0 border-l border-surface-200/80 dark:border-surface-700/80 bg-surface-50/95 dark:bg-surface-850/95 backdrop-blur-sm overflow-hidden"
            >
              <div className="w-[420px] h-full flex flex-col">
                <div className="flex items-center justify-between px-4 py-3 border-b border-surface-200 dark:border-surface-700">
                  <div className="flex items-center gap-2">
                    {previewContent.type === 'code' && <CodeIcon className="w-4 h-4 text-violet-500" />}
                    {previewContent.type === 'document' && <DocumentIcon className="w-4 h-4 text-violet-500" />}
                    {previewContent.type === 'browser' && <BrowserIcon className="w-4 h-4 text-violet-500" />}
                    <span className="text-body-sm font-medium text-ink dark:text-ink-inverse">
                      {previewContent.title || 'Preview'}
                    </span>
                  </div>
                  <button
                    onClick={() => setPreviewContent(null)}
                    className="p-1.5 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
                    aria-label="Close preview"
                  >
                    <XIcon className="w-3.5 h-3.5 text-ink-muted" />
                  </button>
                </div>
                <div className="flex-1 p-4 overflow-auto">
                  <pre className="text-body-xs text-ink-secondary dark:text-ink-inverse-secondary font-mono whitespace-pre-wrap">
                    {previewContent.content}
                  </pre>
                </div>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>

        {/* New AI Preview Panel (for browser automation & project previews) */}
        <AnimatePresence>
          {isPreviewOpen && !previewContent && (
            <PreviewPanel variant="sliding" />
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Empty State with Mode Selector
// ─────────────────────────────────────────────────────────────────────────────

/** Play Ren: a game against Ren on Gemini Live 1 Duplex, out loud; a board game opens in a tab Ren sees and plays in. */
function PlayRen() {
  const { startDuplex } = useAgentUi()
  return (
    <button type="button" onClick={() => startDuplex('play')}
      className="relative mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-ink px-5 text-[13px] font-semibold text-white transition-colors hover:bg-ink/90 dark:bg-ink-inverse dark:text-ink">
      <Gamepad2 aria-hidden className="h-4 w-4" />Play Ren
    </button>
  )
}

interface EmptyStateProps {
  onSuggestionClick: (text: string) => void
  orchestrationMode: OrchestrationMode
  onModeChange: (mode: OrchestrationMode) => void
}

function EmptyState({ onSuggestionClick, orchestrationMode, onModeChange }: EmptyStateProps) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex-1 flex flex-col items-center justify-center px-6 pb-32"
    >
      {/* Hero: the same poster `.ren-display` statement as Build and Research */}
      <section className="relative mb-8 text-center">
        <div aria-hidden className="halftone pointer-events-none absolute -left-20 -top-14 h-48 w-[26rem] opacity-70 dark:opacity-50" />
        <span className="tag-label tag-label-slash relative">Vibe</span>
        <h1 className="ren-display relative mt-4 text-[clamp(44px,5.6vw,74px)] text-ink dark:text-ink-inverse">
          Spill it.{' '}<span className="spray-halo inline-block"><Marker>I’m listening.</Marker></span>
        </h1>
        <p className="relative mx-auto mt-4 max-w-[34rem] text-[15px] leading-relaxed text-ink-secondary dark:text-ink-inverse-secondary">
          Pick how Oubli’s agents team up, then say what you’re after.
        </p>
        <PlayRen />
      </section>

      {/* Orchestration Mode Selector */}
      <OrchestrationModeSelector mode={orchestrationMode} onModeChange={onModeChange} />

      {/* Suggestions using AI Elements */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.35 }}
      >
          <Suggestions layout="wrap" className="max-w-xl justify-center gap-2">
            <Suggestion suggestion="Research a topic in depth" onClick={onSuggestionClick} />
            <Suggestion suggestion="Analyze and summarize documents" onClick={onSuggestionClick} />
            <Suggestion suggestion="Build a workflow automation" onClick={onSuggestionClick} />
            <Suggestion suggestion="Help me code something" onClick={onSuggestionClick} />
          </Suggestions>
      </motion.div>
    </motion.div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Holographic Tagline
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// Orchestration Mode Selector
// ─────────────────────────────────────────────────────────────────────────────

interface OrchestrationModeSelectorProps {
  mode: OrchestrationMode
  onModeChange: (mode: OrchestrationMode) => void
}

const OrchestrationModeSelector = memo(function OrchestrationModeSelector({ 
  mode, 
  onModeChange 
}: OrchestrationModeSelectorProps) {
  const modes = [
    { id: 'workflow' as const, label: 'Workflow', icon: <SequenceIcon className="w-4 h-4" />, desc: 'Sequential' },
    { id: 'swarm' as const, label: 'Swarm', icon: <SwarmIcon className="w-4 h-4" />, desc: 'Dynamic' },
    { id: 'graph' as const, label: 'Graph', icon: <GraphIcon className="w-4 h-4" />, desc: 'Parallel' },
  ]

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.25 }}
      role="group"
      aria-label="How Oubli's agents team up"
      className="oubli-smoke-glass mb-6 inline-flex items-center gap-1 rounded-full p-1"
    >
      {modes.map((m) => (
        <button
          key={m.id}
          type="button"
          aria-pressed={mode === m.id}
          title={m.desc}
          onClick={() => onModeChange(m.id)}
          className={cn(
            "flex h-8 items-center gap-2 rounded-full px-3.5 transition-all duration-200 ease-smooth",
            mode === m.id
              ? "oubli-cta font-semibold text-[#101115]"
              : "text-ink-secondary hover:bg-ink/[0.05] hover:text-ink dark:text-ink-inverse-secondary dark:hover:bg-white/[0.06] dark:hover:text-ink-inverse"
          )}
        >
          {m.icon}
          <span className="text-[13px] font-medium">{m.label}</span>
        </button>
      ))}
    </motion.div>
  )
})

// ─────────────────────────────────────────────────────────────────────────────
// Deep Research Toggle
// ─────────────────────────────────────────────────────────────────────────────

function DeepResearchToggle({ enabled, onChange }: { enabled: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!enabled)}
      className={cn(
        "flex items-center gap-2 px-3 py-1.5 rounded-full transition-all duration-200",
        "text-[11px] font-medium tracking-wide",
        enabled
          ? "bg-surface-100 dark:bg-surface-800 text-ink dark:text-ink-inverse"
          : "text-ink-muted dark:text-ink-inverse-muted hover:text-ink dark:hover:text-ink-inverse"
      )}
    >
      <div className={cn(
        "w-2 h-2 rounded-full transition-colors",
        enabled ? "bg-ink dark:bg-ink-inverse" : "bg-ink-muted/30 dark:bg-ink-inverse-muted/30"
      )} />
      Deep Research
    </button>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Message Bubble
// ─────────────────────────────────────────────────────────────────────────────

interface MessageBubbleProps {
  message: { id: string; role: string; parts: MessagePart[] }
}

function MessageBubble({ message }: MessageBubbleProps) {
  const isUser = message.role === 'user'
  const citations = useMemo(() => extractCitationsFromParts(message.parts), [message.parts])

  if (isUser) {
    const textParts = message.parts.filter(p => p.type === 'text') as TextUIPart[]
    return (
      <Message from="user">
        <MessageAvatar fallback="U" />
        <MessageContent>
          <p className="text-body-sm leading-relaxed whitespace-pre-wrap">
            {textParts.map(p => p.text).join('')}
          </p>
        </MessageContent>
      </Message>
    )
  }

  const isStreaming = message.parts.some(p => (p as { state?: string }).state === 'streaming')

  return (
    <Message from="assistant">
      <MessageAvatar fallback="R" />
      <MessageContent variant="flat">
        <ChainOfThoughtMessage
          parts={message.parts}
          isStreaming={isStreaming}
          messageId={message.id}
          citations={citations}
        />
      </MessageContent>
    </Message>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Context Chip
// ─────────────────────────────────────────────────────────────────────────────

function ContextChip({ context, onRemove }: { context: ContextItem; onRemove: () => void }) {
  return (
    <div className="inline-flex items-center gap-1.5 pl-2 pr-1 py-1 rounded-full bg-violet-50 dark:bg-violet-900/20 border border-violet-200/60 dark:border-violet-500/30">
      {context.favicon ? (
        <img src={context.favicon} alt="" className="w-3.5 h-3.5 rounded" />
      ) : (
        <GlobeIcon className="w-3.5 h-3.5 text-violet-500" />
      )}
      <span className="text-[11px] text-ink dark:text-ink-inverse max-w-[140px] truncate">
        {context.name}
      </span>
      <button onClick={onRemove} className="p-0.5 rounded-full hover:bg-violet-100 dark:hover:bg-violet-800/40" aria-label="Remove context">
        <XIcon className="w-2.5 h-2.5 text-violet-400" />
      </button>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// URL Badge
// ─────────────────────────────────────────────────────────────────────────────

function UrlBadge({ attachment, onRemove }: { attachment: UrlAttachment; onRemove: () => void }) {
  return (
    <div className="inline-flex items-center gap-1.5 pl-2 pr-1 py-1 rounded-full bg-blue-50 dark:bg-blue-900/20 border border-blue-200/60 dark:border-blue-500/30">
      <img 
        src={attachment.favicon} 
        alt="" 
        className="w-3.5 h-3.5 rounded"
        onError={(e) => {
          e.currentTarget.style.display = 'none'
          e.currentTarget.nextElementSibling?.classList.remove('hidden')
        }}
      />
      <GlobeIcon className="w-3.5 h-3.5 text-blue-500 hidden" />
      <span className="text-[11px] text-ink dark:text-ink-inverse max-w-[160px] truncate">
        {attachment.domain}
      </span>
      <button 
        onClick={onRemove} 
        className="p-0.5 rounded-full hover:bg-blue-100 dark:hover:bg-blue-800/40" 
        aria-label="Remove URL"
      >
        <XIcon className="w-2.5 h-2.5 text-blue-400" />
      </button>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Typing Indicator
// ─────────────────────────────────────────────────────────────────────────────

function TypingIndicator() {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-1.5 px-4 py-3">
      {[0, 1, 2].map((i) => (
        <motion.div
          key={i}
          className="w-1.5 h-1.5 rounded-full bg-violet-400"
          animate={{ opacity: [0.3, 1, 0.3] }}
          transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.15 }}
        />
      ))}
    </motion.div>
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// Icons
// ─────────────────────────────────────────────────────────────────────────────

function PlusIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  )
}

function ArrowUpIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="12" y1="19" x2="12" y2="5" />
      <polyline points="5 12 12 5 19 12" />
    </svg>
  )
}

function XIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  )
}

function GlobeIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="2" y1="12" x2="22" y2="12" />
      <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
    </svg>
  )
}

function CodeIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="16 18 22 12 16 6" />
      <polyline points="8 6 2 12 8 18" />
    </svg>
  )
}

function DocumentIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="16" y1="13" x2="8" y2="13" />
      <line x1="16" y1="17" x2="8" y2="17" />
    </svg>
  )
}

function BrowserIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <line x1="3" y1="9" x2="21" y2="9" />
      <circle cx="7" cy="6" r="1" fill="currentColor" />
      <circle cx="10" cy="6" r="1" fill="currentColor" />
    </svg>
  )
}

function SequenceIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="5" y1="12" x2="19" y2="12" />
      <polyline points="12 5 19 12 12 19" />
    </svg>
  )
}

function SwarmIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <circle cx="6" cy="6" r="2" />
      <circle cx="18" cy="6" r="2" />
      <circle cx="6" cy="18" r="2" />
      <circle cx="18" cy="18" r="2" />
      <line x1="9" y1="9" x2="7" y2="7" />
      <line x1="15" y1="9" x2="17" y2="7" />
      <line x1="9" y1="15" x2="7" y2="17" />
      <line x1="15" y1="15" x2="17" y2="17" />
    </svg>
  )
}

function GraphIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="6" cy="6" r="3" />
      <circle cx="18" cy="6" r="3" />
      <circle cx="12" cy="18" r="3" />
      <line x1="8" y1="8" x2="10" y2="15" />
      <line x1="16" y1="8" x2="14" y2="15" />
    </svg>
  )
}

export default SuperAgentInterface
