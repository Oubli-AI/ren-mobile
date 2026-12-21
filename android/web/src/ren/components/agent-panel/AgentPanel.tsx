import { createContext, useState, useRef, useEffect, useCallback, useContext, useMemo, Fragment, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { Transition } from '@headlessui/react'
import { XMarkIcon, PlusIcon, QueueListIcon, LightBulbIcon, HandRaisedIcon, BookmarkIcon, ChatBubbleOvalLeftIcon, MicrophoneIcon } from '@heroicons/react/24/outline'
import { useContextAgentStore } from '@/stores/contextAgentStore'
import type { TakeoverStatePayload } from '@/pages/types/electron'
import { ThreadsList } from './ThreadsList'
import { MemoryPanel } from './MemoryPanel'
import { useAgentUi } from '@/context/AgentUiContext'
import { usePanelAgentStore } from '@/stores/panelAgentStore'
import { PageBackground } from '@/components/shared/PageBackground'
import { cn } from '@/utils/cn'
import type { BundledLanguage } from 'shiki'
import { Artifact, ArtifactContent, ArtifactHeader, ArtifactTitle } from '@/components/ai-elements/artifact'
import { CodeBlock, CodeBlockCopyButton } from '@/components/ai-elements/code-block'
import { FileTree, FileTreeFile } from '@/components/ai-elements/file-tree'
import { Message, MessageContent, MessageResponse } from '@/components/ai-elements/message'
import { Task, TaskContent, TaskItem, TaskTrigger, type TaskStatus } from '@/components/ai-elements/task'
import { Terminal, TerminalActions, TerminalContent, TerminalCopyButton, TerminalHeader, TerminalStatus, TerminalTitle } from '@/components/ai-elements/terminal'
import { Tool, ToolHeader, ToolContent, ToolInput, ToolOutput } from '@/components/ai-elements/tool'
import { WebPreview, WebPreviewBody, WebPreviewNavigation, WebPreviewUrl } from '@/components/ai-elements/web-preview'
import { ChainOfThought, ChainOfThoughtContent, ChainOfThoughtHeader, ChainOfThoughtImage, ChainOfThoughtSearchResult, ChainOfThoughtSearchResults, ChainOfThoughtStep } from '@/components/ai-elements/chain-of-thought'
import { displayValue, FIXER_AGENT, fixerSummary, groupThinkParts, plainText, repairChainId, toolResultDisplay, repairToolTitle, isBrowserUnavailable, isHitlApproval, RENDER_UI_TOOL, runningAgents, SUBAGENT, type RunningAgent, type ServerToolCall, type SteeringRecord, supersededUiParts, uiActionText, uiViewFromOutput, type NativePart, type PanelInterrupt, type PanelMessage, type PanelPart, type RunStatus, type RuntimeOptions, type ThinkStep, type ToolPart } from '@/lib/panel-stream'
import { mcpAppFromToolPart } from '@/lib/mcp-app'
import { McpAppView } from './McpAppView'
import { UiView } from './UiView'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { ContextMentionList, ContextPicker, type ContextItem } from './ContextPicker'
import { ComposerAttachmentTray, SentAttachments } from './PromptAttachments'
import { useComposerAttachments, type ComposerAttachmentsState } from './useComposerAttachments'
import { messageTitle, parseAttachmentBlock, withAttachmentBlocks } from '@/lib/prompt-attachments'
import { useContextSources } from './useContextSources'
import { mentionAt, removeMention, searchContexts, type ContextCategory } from '@/lib/chat-context'
import { DEFAULT_AGENT_MODEL, DEFAULT_SELECTION, ModelSelector, useAgentModels, withElevenLabs, type AgentModelSelection } from './ModelSelector'
import { usePanelChat, type PanelChat, type WorkspaceChat } from './usePanelChat'
import { useElementWidth } from '@/hooks/useElementWidth'
import { DEFAULT_RUNTIME_OPTIONS, panelStatusText } from '@/lib/panel-chat'
import { useAuthStore } from '@/stores/authStore'
import { AGENT_LABELS, parseArticle, type AgentDestination } from '@/lib/articles'
import { articleDraftKey, EMPTY_ARTICLE_DRAFT, useArticleDraftStore } from '@/stores/articleDraftStore'
import { ArticleAttachmentCard } from '@/components/interests/ArticleAttachmentCard'
import { VoiceAgent } from './VoiceAgent'
import { ConversationProvider } from '@elevenlabs/react'
import { ElevenLabsApproval, ElevenLabsVoice, useElevenLabsAgents } from './ElevenLabsAgent'
import { ELEVENLABS_PROVIDER } from '@/lib/elevenlabs-agents'
import { Checkpoint, CheckpointIcon, CheckpointTrigger } from '@/components/ai-elements/checkpoint'
import { PANEL_COMMANDS, parsePanelCommand } from '@/lib/panel-commands'
import { RepairPanel } from './RepairPanel'
import { useTextAssist } from '@/hooks/useTextAssist'
import { TextAssist, handleAssistKey } from '@/components/shared/TextAssist'
import { OubliMark } from '@/components/brand'
import { ArrowLeft, ArrowUp, ArrowUpRight, GlobeIcon, ImageIcon, Maximize2, Minimize2, SearchIcon, SparklesIcon, Square } from 'lucide-react'
import { agentFromSelection, projectChoices, RON_AGENT, specialistChoices, type AgentChoice } from '@/lib/panel-agents'
import { createContextClient } from '@/lib/context-api'
import { API_BASE_URL } from '@/lib/api-base'
import { buildClientTools, createBuildRequest } from '@/lib/build-api'
import { useProjectsStore } from '@/stores/projectsStore'

const compactInput = 'w-full rounded-lg border border-surface-200 bg-surface-0 px-2 py-1.5 text-xs dark:border-surface-700 dark:bg-surface-850 focus:outline-none focus:ring-2 focus:ring-blurple-500/30'
export const smallButton = 'rounded-lg border border-surface-200 px-3 py-1.5 text-xs font-medium hover:bg-surface-100 disabled:opacity-50 dark:border-surface-700 dark:hover:bg-surface-800'
/** The model picker's trigger inside the composer's tool row. */
export const MODEL_SELECTOR_CLASS = 'h-8 min-w-0 max-w-[210px] rounded-full border-surface-200 bg-surface-50 px-3 text-[12px] font-medium shadow-none dark:border-surface-700 dark:bg-surface-800/70'
/** A quiet square icon button in a panel header. */
const headerIconButton = 'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-secondary transition-colors hover:bg-surface-100 hover:text-ink dark:text-ink-inverse-secondary dark:hover:bg-surface-800 dark:hover:text-ink-inverse'
/** What the header calls each conversation (the panel names the agent itself). */
const HEADER_TITLES: Partial<Record<AgentDestination, string>> = { build: 'Build', search: 'Search' }
/** GLM 5.3 Flash on NVIDIA NIM and on Mistral: the Build Agent runs it at max reasoning unless another level is picked. */
const GLM_53_FLASH = new Set(['z-ai/glm-5.3-flash', 'zai-glm-5-3-flash'])
const defaultEffort = (destination: AgentDestination, model: string) => (destination === 'build' || destination === 'vibe') && GLM_53_FLASH.has(model) ? 'max' : ''
/** Prompt starters for an empty conversation: they fill the composer, they never send on their own. */
const STARTERS: Partial<Record<AgentDestination, string[]>> = {
  panel: ['Summarize this page', 'Research a topic and cite sources', 'Fill in this form for me', 'Make me a song to focus to'],
  search: ['Compare the top options for…', 'Explain this like I am new to it', 'Find the primary sources on…'],
}
/** JSON-mode text for a sibling interrupt during a quick reply; malformed text is sent as-is so the server reports it. */
const safeJson = (text: string | undefined): unknown => { try { return JSON.parse(text ?? '') as unknown } catch { return text ?? '' } }
const focusComposer = (element: HTMLTextAreaElement | null) => {
  if (document.activeElement?.id !== 'main-search-bar') element?.focus()
}

export function AgentPanel() {
  const { isPanelOpen } = useAgentUi()
  const user = useAuthStore((state) => state.user?.id || 'default')
  // Keep the conversation mounted once opened so closing the panel slides it out via Transition.Root
  // without aborting an active stream, ending an ElevenLabs session, or resetting model selection.
  const [mounted, setMounted] = useState(isPanelOpen)
  useEffect(() => {
    if (isPanelOpen) setMounted(true)
  }, [isPanelOpen])
  return mounted ? <AgentConversation key={user} destination="panel" /> : null
}

/** `onChat` receives the conversation's live chat state (session, messages, status, send) on every change,
 * so a host page (the Build workbench) can render the same session's files, preview and plan beside it. */
export function AgentWorkspace({ destination, onChat, hero, heroFooter }: {
  destination: AgentDestination; onChat?: ((chat: WorkspaceChat) => void) | undefined
  /** Replaces the empty state; while the conversation is empty the composer sits under it, centred. */
  hero?: ((pick: (prompt: string) => void) => ReactNode) | undefined
  /** Rendered under the hero's composer (starter prompts); `pick` puts a prompt in the composer. */
  heroFooter?: ((pick: (prompt: string) => void) => ReactNode) | undefined
}) {
  const user = useAuthStore((state) => state.user?.id || 'default')
  return <AgentConversation key={`${user}:${destination}`} destination={destination} embedded onChat={onChat} hero={hero} heroFooter={heroFooter} />
}

type ConversationProps = {
  destination: AgentDestination; embedded?: boolean | undefined; onChat?: ((chat: WorkspaceChat) => void) | undefined
  hero?: ((pick: (prompt: string) => void) => ReactNode) | undefined
  heroFooter?: ((pick: (prompt: string) => void) => ReactNode) | undefined
}

/** ElevenLabs' SDK keeps its conversation in a provider, which the panel's ElevenLabs agents need around them. */
export function AgentConversation(props: ConversationProps) {
  return <ConversationProvider><PanelConversation {...props} /></ConversationProvider>
}

function PanelConversation({ destination, embedded = false, onChat, hero, heroFooter }: ConversationProps) {
  const { isPanelOpen, closePanel, askRonPendingPrompt, consumeAskRonPendingPrompt,
    closeAskRon, agentPanelQueuedPrompts, consumeAgentPanelPrompt, agentPanelQueuedAttachments, consumeAgentPanelAttachments,
    interactionMode, setInteractionMode, liveDuplex, endDuplex } = useAgentUi()
  const voice = interactionMode === 'voice'
  // Ask Oubli's voice and Play Oubli open a Gemini Live 1 Duplex conversation in the panel's voice view.
  const duplex = destination === 'panel' && voice ? liveDuplex : null
  const liveHandOff = useRef<(() => Promise<boolean>) | null>(null)
  const registerHandOff = useCallback((handOff: (() => Promise<boolean>) | null) => { liveHandOff.current = handOff }, [])
  const [modeNotice, setModeNotice] = useState('')
  const { panelWidth, setPanelWidth, setPanelMode, requestedAgent, requestAgent, requestedThread, requestThread, requestedSend, requestSend, requestedModel, requestModel } = usePanelAgentStore()
  const user = useAuthStore((state) => state.user?.id || 'default')
  const draftKey = articleDraftKey(user, destination)
  const draft = useArticleDraftStore((state) => state.drafts[draftKey] || EMPTY_ARTICLE_DRAFT)
  const setInput = useCallback((value: string | ((current: string) => string)) => {
    const store = useArticleDraftStore.getState()
    store.setText(draftKey, typeof value === 'function' ? value(store.drafts[draftKey]?.text || '') : value)
  }, [draftKey])
  const { defaultModel, defaultProvider, refresh: refreshModels, ...modelCatalogue } = useAgentModels()
  // Opens on the backend's default model (Mistral 5 Flash); the owner's ElevenLabs agents stay a choice.
  const [selection, setSelection] = useState<AgentModelSelection>(DEFAULT_SELECTION)
  // In Build they also work on the conversation's project files, which the Studio shows.
  const buildTools = useCallback((sessionId: string) => buildClientTools(createBuildRequest(API_BASE_URL), user, sessionId), [user])
  const elevenLabs = useElevenLabsAgents(user, destination === 'build' || destination === 'vibe' ? buildTools : undefined)
  // Who the panel talks to. Always Oubli, unless a chat was started for a specialist or a project agent elsewhere
  // (Chat in the Context widget, Ask the project agent); the known agents below name such a chat when it reopens.
  const [agentChoice, setAgentChoice] = useState<AgentChoice>(RON_AGENT)
  const [specialists, setSpecialists] = useState<AgentChoice[]>([])
  const projects = useProjectsStore().projects
  const agentChoices = useMemo(() => destination === 'panel'
    ? [RON_AGENT, ...specialists, ...projectChoices(projects.filter((project) => project.lifecycle !== 'archived'))] : undefined,
  [destination, specialists, projects])
  const loadSpecialists = useCallback(async () => {
    if (destination !== 'panel') return
    try {
      setSpecialists(specialistChoices((await createContextClient(API_BASE_URL, user).agents()).agents))
    } catch {
      // Names only: a pinned specialist chat still opens, titled "Specialist agent".
    }
  }, [destination, user])
  useEffect(() => { void loadSpecialists() }, [loadSpecialists])
  // Long pastes and picked context ride with the next message as attachment cards (`useComposerAttachments`).
  const attachments = useComposerAttachments(draftKey, user)
  const [options, setOptions] = useState<RuntimeOptions>(DEFAULT_RUNTIME_OPTIONS)
  const [threadsOpen, setThreadsOpen] = useState(false)
  const sectionRef = useRef<HTMLElement>(null)
  const sectionWidth = useElementWidth(sectionRef)
  const [memoryOpen, setMemoryOpen] = useState(false)
  const [takeoverState, setTakeoverState] = useState<TakeoverStatePayload>({ active: false, url: '', title: '', breadcrumbs: [] })
  const [giveBackPromptOpen, setGiveBackPromptOpen] = useState(false)
  // The tool fixer's window: minimized below the conversation, or maximized in its place (the conversation stays
  // mounted underneath, untouched). `fixerSeen` stops the finished window blinking once it has been opened.
  const [fixerOpen, setFixerOpen] = useState(false)
  const [fixerSeen, setFixerSeen] = useState('')
  const [giveBackFeedback, setGiveBackFeedback] = useState('')
  const giveBackInputRef = useRef<HTMLTextAreaElement>(null)
  // Chat and Live are two agents over the same native thread (`session_id`): each restores the
  // thread's messages from the SDK snapshot, so no history is bridged between them in the renderer.
  const chat = usePanelChat({ ...selection, agent: agentChoice, destination, attachments: draft.articles,
    promptAttachments: { count: attachments.count, resolve: attachments.forSend }, options })
  // The full header is the title block (50px + ~100px of status, so "Paused at checkpoint" fits) beside the labelled
  // mode selector, a divider and 34px per icon button (measured: 115 + 34n). Narrower, the selector shows icons and
  // the buttons tighten, which leaves the status 108px in the default 420px panel. The bookmark button counts before
  // the first message, so the header does not change size when it appears.
  const headerButtons = 4 + (voice ? 1 : 0) + (embedded ? 0 : 1)
  const headerFullWidth = 302 + 34 * headerButtons + (chat.browser === 'cloud' ? 100 : 0) + (takeoverState.active ? 68 : 0)
  const tight = sectionWidth > 0 && sectionWidth < headerFullWidth
  const iconButton = tight ? cn(headerIconButton, 'w-7') : headerIconButton
  const onChatRef = useRef(onChat)
  onChatRef.current = onChat
  const latestChat = useRef(chat)
  latestChat.current = chat
  // `chat.sendMessage` closes over this render's selection, so it is a new function on every render: a host
  // gets stable ones that call the latest. Published only when what a host renders changes; a host that stores
  // `chat` in state would otherwise re-render this conversation forever ("Maximum update depth exceeded").
  const sendLatest = useCallback<PanelChat['sendMessage']>((...args) => latestChat.current.sendMessage(...args), [])
  const currentAgent = chat.configuration?.agent ? agentFromSelection({ agent: chat.configuration.agent }, agentChoices ?? []) : agentChoice
  const model = chat.configuration?.model ?? selection.model
  const provider = chat.configuration?.provider ?? selection.provider
  const effort = chat.configuration?.effort ?? selection.effort
  const runtimeOptions = { ...options, ...chat.configuration?.options }
  const eleven = provider === ELEVENLABS_PROVIDER
  useEffect(() => {
    if (!eleven) onChatRef.current?.({ sessionId: chat.sessionId, messages: chat.messages, status: chat.status, recoveryRequired: chat.recoveryRequired, sendMessage: sendLatest })
  }, [eleven, chat.sessionId, chat.messages, chat.status, chat.recoveryRequired, sendLatest])
  const latestElevenLabs = useRef(elevenLabs)
  latestElevenLabs.current = elevenLabs
  const sendElevenLabs = useCallback<WorkspaceChat['sendMessage']>(async (text, _action, _responses, onAccepted) => {
    latestElevenLabs.current.send(text)
    onAccepted?.()
    return true
  }, [])
  useEffect(() => {
    if (eleven) onChatRef.current?.({ sessionId: elevenLabs.sessionId, messages: elevenLabs.messages, status: elevenLabs.working ? 'running' : 'idle', recoveryRequired: false, sendMessage: sendElevenLabs })
  }, [eleven, elevenLabs.sessionId, elevenLabs.messages, elevenLabs.working, sendElevenLabs])
  // Another configuration picked: an ElevenLabs session still open ends.
  const endElevenLabs = elevenLabs.end
  useEffect(() => { if (!eleven) endElevenLabs() }, [eleven, endElevenLabs])
  const pickerCatalogue = withElevenLabs(modelCatalogue)
  const configurationLocked = Boolean(chat.configurationLocked) || chat.connection === 'loading'
  const { status, sendMessage } = chat
  const messages = eleven ? elevenLabs.messages : chat.messages
  // render_ui: a later render with the same view_id replaces the earlier one; an interaction inside
  // a view becomes a user turn (or steering while a run is active) so the agent can react to it.
  const supersededViews = useMemo(() => supersededUiParts(messages), [messages])
  const onUiAction = useCallback((viewId: string, action: unknown, payload: unknown) => {
    void sendMessage(uiActionText(viewId, action, payload))
  }, [sendMessage])
  const onMcpMessage = useCallback((text: string) => {
    void sendMessage(text)
  }, [sendMessage])
  const active = status === 'running'
  const paused = status === 'checkpointed' || status === 'interrupted'
  const unavailable = !eleven && (chat.connection !== 'connected' || chat.controlBusy || paused || chat.recoveryRequired)
  const input = draft.text
  const inputRef = useRef<HTMLTextAreaElement>(null)
  // `@` in the message mentions the same context the link button offers; it loads only while a mention is typed.
  const [mentionOpen, setMentionOpen] = useState(false)
  const mentionSources = useContextSources(mentionOpen)
  const composer = usePanelComposer(input, setInput, inputRef, active ? undefined
    : { categories: mentionSources.categories, selected: attachments.contexts, onPick: attachments.addContext, onOpenChange: setMentionOpen })
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const sessionRef = useRef(chat.sessionId)
  sessionRef.current = chat.sessionId
  const scrollRef = useRef<HTMLDivElement>(null)
  const followOutput = useRef(true)

  useEffect(() => window.electron?.browser?.onPanelModeChanged?.((data) => {
    if (data?.width) setPanelWidth(data.width)
    if (data?.mode) setPanelMode(data.mode)
  }), [setPanelWidth, setPanelMode])

  useEffect(() => {
    void window.electron?.browser?.getTakeover?.().then((state) => {
      if (state) setTakeoverState(state)
    }).catch(() => undefined)
    return window.electron?.browser?.onTakeoverChanged?.((state) => {
      if (state) setTakeoverState(state)
    })
  }, [])

  const handleToggleTakeover = async () => {
    if (!takeoverState.active) {
      if (active) void chat.stop()
      setGiveBackPromptOpen(false)
      const next = await window.electron?.browser?.setTakeover?.(true)
      if (next) setTakeoverState(next)
      else setTakeoverState((prev) => ({ ...prev, active: true }))
    } else {
      const next = await window.electron?.browser?.setTakeover?.(false)
      if (next) setTakeoverState(next)
      else setTakeoverState((prev) => ({ ...prev, active: false }))
      setGiveBackPromptOpen(true)
      setTimeout(() => giveBackInputRef.current?.focus(), 50)
    }
  }

  const handleSendGiveBack = () => {
    const feedback = giveBackFeedback.trim()
    const crumbs = takeoverState.breadcrumbs ?? []
    const breadcrumbSummary = crumbs.length > 0
      ? `\nVisited pages during takeover:\n${crumbs.map((c) => `- ${c.title || c.url} (${c.url})`).join('\n')}`
      : takeoverState.url
        ? `\nCurrent browser page: ${takeoverState.title || takeoverState.url} (${takeoverState.url})`
        : ''
    const message = `[User Browser Handback]${breadcrumbSummary}\n\n${feedback || 'Please continue from the current browser state.'}`
    setGiveBackFeedback('')
    setGiveBackPromptOpen(false)
    followOutput.current = true
    if (eleven) { elevenLabs.send(message); return }
    void sendMessage(message)
  }

  useEffect(() => {
    setSelection((current) => current.model === DEFAULT_AGENT_MODEL && !current.provider
      ? { model: defaultModel, provider: defaultProvider, effort: defaultEffort(destination, defaultModel) } : current)
  }, [defaultModel, defaultProvider, destination])

  useEffect(() => {
    if (!isPanelOpen) return
    const timer = setTimeout(() => focusComposer(inputRef.current), 300)
    return () => clearTimeout(timer)
  }, [isPanelOpen])

  useEffect(() => {
    if (followOutput.current) messagesEndRef.current?.scrollIntoView({ behavior: 'instant' })
  }, [messages])

  const dispatchExternal = useCallback((text: string) => {
    // Native steering applies immediately; no second /chat invocation while running.
    const id = sessionRef.current
    // The composer's cards (what Ask Oubli opened there) go with it and leave the composer once the send is accepted.
    const sentPastes = attachments.pasted.map((item) => item.id)
    const sentItems = [...attachments.contexts, ...attachments.given].map((item) => item.id)
    if (eleven) {
      elevenLabs.send(withAttachmentBlocks(text, attachments.given))
      attachments.clearContexts(sentItems)
      return
    }
    void sendMessage(text, 'message', undefined, () => {
      for (const pasted of sentPastes) attachments.removePasted(pasted)
      attachments.clearContexts(sentItems)
    }).then((sent) => { if (!sent && sessionRef.current === id) setInput((current) => current || text) })
  }, [sendMessage, attachments, setInput, eleven, elevenLabs.send])
  // What another surface opens in Oubli (Ask Oubli on a selection, saved context) lands in the composer as cards.
  useEffect(() => {
    if (destination !== 'panel' || !agentPanelQueuedAttachments.length) return
    attachments.addGiven(consumeAgentPanelAttachments())
    if (!voice) focusComposer(inputRef.current)
  }, [destination, voice, agentPanelQueuedAttachments, consumeAgentPanelAttachments, attachments])
  // The model picked in the shortcut's prompt window: set once the requested agent's new chat has started.
  useEffect(() => {
    if (destination !== 'panel' || !requestedModel || requestedAgent || chat.connection === 'loading') return
    requestModel(null)
    setSelection(requestedModel)
  }, [destination, requestedModel, requestModel, requestedAgent, chat.connection])
  // External prompts go to the VISIBLE mode only. While Live is shown they are
  // handed to VoiceAgent (below); the hidden Chat session never receives them.
  // A prompt waits until the cards queued with it are in the composer, so they go with it.
  useEffect(() => {
    if (voice || destination !== 'panel' || unavailable || chat.connection !== 'connected' || !agentPanelQueuedPrompts.length) return
    if (agentPanelQueuedAttachments.length) return
    // A requested agent starts its own new chat first; the prompt then goes to that conversation.
    if (draft.articles.length || requestedAgent || requestedModel) return
    const prompt = consumeAgentPanelPrompt()
    if (prompt) dispatchExternal(prompt)
  }, [voice, destination, draft.articles.length, agentPanelQueuedPrompts, agentPanelQueuedAttachments.length, consumeAgentPanelPrompt, dispatchExternal, unavailable, chat.connection, requestedAgent, requestedModel])
  useEffect(() => {
    if (voice || destination !== 'panel' || unavailable || chat.connection !== 'connected' || !askRonPendingPrompt) return
    if (draft.articles.length || agentPanelQueuedAttachments.length) return
    const prompt = consumeAskRonPendingPrompt()
    if (prompt) { dispatchExternal(prompt); closeAskRon() }
  }, [voice, destination, draft.articles.length, agentPanelQueuedAttachments.length, askRonPendingPrompt, consumeAskRonPendingPrompt, dispatchExternal, closeAskRon, unavailable, chat.connection])
  // Live takes text only: the opened cards go to it as the attachment blocks Chat would send, and leave the composer.
  const liveExternalText = destination === 'panel' && voice && !agentPanelQueuedAttachments.length
    ? (askRonPendingPrompt ?? agentPanelQueuedPrompts[0] ?? null) : null
  const liveExternalPrompt = liveExternalText === null ? null : withAttachmentBlocks(liveExternalText, attachments.given)
  const liveSentItems = useRef<string[]>([])
  liveSentItems.current = attachments.given.map((item) => item.id)
  const clearComposerItems = attachments.clearContexts
  const consumeLiveExternal = useCallback(() => {
    clearComposerItems(liveSentItems.current)
    if (consumeAskRonPendingPrompt()) { closeAskRon(); return }
    consumeAgentPanelPrompt()
  }, [consumeAskRonPendingPrompt, consumeAgentPanelPrompt, closeAskRon, clearComposerItems])
  const switchMode = async (next: 'voice' | 'text') => {
    if (next === interactionMode) return
    setModeNotice('')
    if (next === 'text' && liveHandOff.current) {
      // Capture stops first; pending Live tools must finish (or be stopped explicitly) before Chat shows.
      const done = await liveHandOff.current()
      if (!done) { setModeNotice('Live is still working. Wait for pending tools or press Stop in Live before switching.'); return }
    }
    if (next === 'voice' && active) {
      setModeNotice('A Chat run is in progress. Stop it or wait before switching to Live so nothing runs hidden.')
      return
    }
    // The text and voice agents are two ElevenLabs agents: the one in use ends with its mode.
    elevenLabs.end()
    setInteractionMode(next)
  }

  const [workspaceTab, setWorkspaceTab] = useState<'files' | 'terminal' | 'preview'>('files')
  const [selectedWorkspaceFile, setSelectedWorkspaceFile] = useState<string | undefined>()
  const workspaceState = useMemo(() => {
    const files = new Map<string, { path: string; code: string }>()
    let output = ''
    let previewUrl: string | undefined
    const flatten = (out: unknown) => {
      if (typeof out === 'string') return out
      const blocks = (out as { content?: { text?: string }[] } | undefined)?.content
      return Array.isArray(blocks) ? blocks.map((b) => (typeof b?.text === 'string' ? b.text : '')).filter(Boolean).join('') : ''
    }
    for (const message of messages) for (const part of message.parts) {
      if (part.kind !== 'tool' || part.path.length) continue
      const outText = part.finished ? flatten({ content: part.output }) : ''
      if (part.name === 'shell' || part.name === 'sandbox_shell') {
        const cmd = (part.input as { command?: string } | undefined)?.command
        if (cmd) output += `$ ${cmd}\n`
        if (outText) output += `${outText}\n`
        const match = output.match(/https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?[^\s"'<>]*/)
        if (match?.[0]) previewUrl = match[0]
      } else if (part.name.endsWith('list_dir')) {
        const base = ((part.input as { dir_path?: string } | undefined)?.dir_path ?? '').replace(/\/+$/, '')
        if (base) for (const line of outText.split('\n')) {
          const [kind, name] = line.split('\t')
          if (kind?.trim() === 'file' && name?.trim()) {
            const path = `${base}/${name.trim()}`
            if (!files.has(path)) files.set(path, { path, code: '' })
          }
        }
      } else if (part.name.endsWith('write_file') || part.name.endsWith('read_file')) {
        const args = (part.input ?? {}) as { file_path?: string; content?: string }
        if (args.file_path) {
          const code = part.name.endsWith('write_file')
            ? (args.content ?? '')
            : outText.split('\n').map((l) => l.replace(/^\s*\d+\t/, '')).join('\n')
          files.set(args.file_path, { path: args.file_path, code })
        }
      }
    }
    return { files: Array.from(files.values()), output, previewUrl }
  }, [messages])
  const activeWorkspaceFile = workspaceState.files.find((f) => f.path === selectedWorkspaceFile) ?? workspaceState.files[0]
  const activeWorkspaceTab =
    (workspaceTab === 'files' && workspaceState.files.length > 0) ||
    (workspaceTab === 'terminal' && Boolean(workspaceState.output)) ||
    (workspaceTab === 'preview' && Boolean(workspaceState.previewUrl))
      ? workspaceTab
      : workspaceState.files.length > 0
        ? 'files'
        : workspaceState.output
          ? 'terminal'
          : 'preview'

  // Open an existing thread in the current view. Chat restores it from the server snapshot; Live
  // (VoiceAgent keyed by sessionId) reconnects and its BidiAgent restores the same native session.
  const handleOpenThread = async (id: string) => {
    if (id === chat.sessionId) { setThreadsOpen(false); return }
    if (liveHandOff.current) {
      const done = await liveHandOff.current()
      if (!done) { setModeNotice('Live is still working. Wait for pending tools or press Stop in Live before opening another thread.'); return }
    }
    setModeNotice('')
    elevenLabs.reset()
    sessionRef.current = ''
    chat.openThread(id)
    attachments.clearContexts()
    composer.setCommandFeedback('')
    setThreadsOpen(false)
  }

  const handleNewChat = async (startWith?: AgentChoice) => {
    // A new conversation must not tear down a Live session through the
    // conversationId prop effect while tools are pending: hand off first.
    if (liveHandOff.current) {
      const done = await liveHandOff.current()
      if (!done) { setModeNotice('Live is still working. Wait for pending tools or press Stop in Live before starting a new chat.'); return }
    }
    setModeNotice('')
    // Every agent starts on the default model (Mistral 5 Flash); a plain new chat is with Oubli and keeps the model in use.
    setSelection(startWith ? { model: defaultModel, provider: defaultProvider, effort: defaultEffort(destination, defaultModel) } : { model, provider, effort })
    setAgentChoice(startWith ?? RON_AGENT)
    setOptions(runtimeOptions)
    elevenLabs.reset()
    sessionRef.current = ''
    chat.newChat()
    attachments.clearContexts()
    // A chat opened for an agent from elsewhere keeps what the user was typing (and pasted).
    if (!startWith) useArticleDraftStore.getState().resetComposer(draftKey)
    composer.reset()
    followOutput.current = true
    focusComposer(inputRef.current)
  }
  // "Chat" on a specialist (Agents tab) or "Ask the project agent" on a project: a new chat with that agent.
  const startRequested = useRef(handleNewChat)
  startRequested.current = handleNewChat
  useEffect(() => {
    if (destination !== 'panel' || !requestedAgent || chat.connection === 'loading') return
    requestAgent(null)
    void startRequested.current(requestedAgent)
  }, [destination, requestedAgent, requestAgent, chat.connection])
  // A chat referenced in a page ("/" Reference a chat): open that thread here.
  const openRequested = useRef(handleOpenThread)
  openRequested.current = handleOpenThread
  useEffect(() => {
    if (destination !== 'panel' || !requestedThread || chat.connection === 'loading') return
    requestThread(null)
    void openRequested.current(requestedThread)
  }, [destination, requestedThread, requestThread, chat.connection])
  // Ask Oubli on an article: a new chat with the requested agent, then exactly that message and article. The composer
  // keeps what the user was writing. The message goes only once the new chat is the one shown (its session changed).
  const sendStarted = useRef<{ id: string; from: string } | null>(null)
  useEffect(() => {
    if (!requestedSend || requestedSend.destination !== destination || voice || chat.connection === 'loading') return
    if (sendStarted.current?.id !== requestedSend.id) {
      sendStarted.current = { id: requestedSend.id, from: chat.sessionId }
      void startRequested.current(requestedSend.agent)
      return
    }
    if (chat.sessionId === sendStarted.current.from || chat.messages.length || unavailable) return
    requestSend(null)
    followOutput.current = true
    const { text, articles } = requestedSend
    void sendLatest(text, 'message', undefined, undefined, articles).then((sent) => {
      if (sent) return
      // Not accepted: the request lands in the composer instead of being lost.
      const store = useArticleDraftStore.getState()
      for (const article of articles) store.attach(draftKey, article)
      setInput((current) => current || text)
    })
  }, [requestedSend, requestSend, destination, voice, chat.connection, chat.sessionId, chat.messages.length, unavailable, sendLatest, draftKey, setInput])
  // Attachments go with a new message, never with steering.
  const attachmentCount = draft.articles.length + attachments.count
  const message = attachments.messageFor(input)
  const handleSend = () => {
    const text = input.trim()
    if (text) {
      const command = parsePanelCommand(text, runtimeOptions, configurationLocked)
      if (command.kind !== 'message') {
        composer.setCommandFeedback(command.message)
        if (command.kind === 'configure') {
          setOptions(command.options)
          setInput('')
        }
        return
      }
    }
    if (!message.trim() || unavailable || (active && attachmentCount > 0)) return
    composer.setCommandFeedback('')
    followOutput.current = true
    const sentIds = [...draft.articles.map((article) => article.id), ...attachments.pasted.map((item) => item.id)]
    const sentContexts = [...attachments.contexts, ...attachments.given].map((item) => item.id)
    if (eleven) {
      // The agent gets the message as Chat would send it: the text, then one attachment block per card.
      const typed = input
      void attachments.forSend().then((items) => {
        elevenLabs.send(withAttachmentBlocks(message, items))
        useArticleDraftStore.getState().clearSent(draftKey, typed, sentIds)
        attachments.clearContexts(sentContexts)
      }, (error: unknown) => composer.setCommandFeedback(error instanceof Error ? error.message : 'Attachments could not be read'))
      return
    }
    void sendMessage(message, 'message', undefined, () => {
      useArticleDraftStore.getState().clearSent(draftKey, input, sentIds)
      attachments.clearContexts(sentContexts)
    })
  }

  // A host hero (Build) owns the empty conversation: the composer sits under it, centred, until the first message.
  const heroMode = Boolean(hero) && !messages.length && !active
  const pickStarter = (prompt: string) => {
    setInput(prompt)
    requestAnimationFrame(() => {
      const element = inputRef.current
      if (!element) return
      element.focus()
      element.setSelectionRange(prompt.length, prompt.length)
    })
  }
  const composerBlock = <>
    <div className="max-h-48 overflow-auto">{draft.articles.map((article) => <ArticleAttachmentCard key={article.id} article={article}
      onRemove={() => useArticleDraftStore.getState().remove(draftKey, article.id)} />)}</div>
    {active && attachmentCount > 0 && <p className="mb-2 text-xs text-ink-muted dark:text-ink-inverse-muted">Your attachments are saved for the next message. Wait for this run to finish or stop it.</p>}
    <PanelComposer composer={composer} active={active} large={heroMode} onPaste={attachments.onPaste}
      label={active ? 'Steer the active run' : 'Message Oubli'}
      placeholder={paused ? 'Resume the run above…' : active ? 'Steer Oubli while it works…' : heroMode ? 'Describe what you want to build…' : 'Ask Oubli anything…'}
      disabled={paused || chat.recoveryRequired} onSend={handleSend} sendDisabled={!message.trim() || unavailable || (active && attachmentCount > 0)}
      onStop={() => void chat.stop()} stopDisabled={chat.controlBusy}
      before={<ComposerAttachmentTray attachments={attachments} className="pb-2.5" />}
      tools={<>
        {!active && <ContextPicker selectedContexts={attachments.contexts} onContextsChange={attachments.setContexts} />}
        <button type="button" onClick={() => setMemoryOpen((open) => !open)} aria-pressed={memoryOpen}
          className={cn('inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface-100 hover:text-ink dark:text-ink-inverse-muted dark:hover:bg-surface-800 dark:hover:text-ink-inverse', memoryOpen && 'bg-surface-100 text-ink dark:bg-surface-800 dark:text-ink-inverse')}
          title="Memory" aria-label="Memory"><LightBulbIcon className="w-4 h-4" /></button>
        <ModelSelector value={model} provider={provider} effort={effort} {...pickerCatalogue}
          disabled={configurationLocked || (eleven && elevenLabs.messages.length > 0)}
          onChange={(model, provider, effort) => setSelection({ model, provider, effort })}
          onOpen={refreshModels} className={MODEL_SELECTOR_CLASS} />
      </>} />
  </>

  return (
    <Transition.Root show={embedded || isPanelOpen} as={Fragment}>
      <div className={embedded ? 'relative flex h-full min-h-0' : 'absolute inset-0 z-50 flex pointer-events-none'}>
        <Transition.Child as={Fragment}
          enter="transform transition ease-smooth duration-400" enterFrom="translate-x-full" enterTo="translate-x-0"
          leave="transform transition ease-smooth duration-400" leaveFrom="translate-x-0" leaveTo="translate-x-full">
          <section ref={sectionRef} data-agent-panel="true" aria-label={AGENT_LABELS[destination]} className="relative ml-auto h-full max-w-full pointer-events-auto transition-all duration-300 ease-in-out" style={{ width: embedded ? '100%' : panelWidth }}>
            <div className="ron-glass-panel h-full flex flex-col bg-surface-0/95 dark:bg-surface-900/90 dark:backdrop-blur-xl text-ink dark:text-ink-inverse border-l border-surface-200 dark:border-white/[0.08] shadow-[-24px_0_54px_-24px_rgb(6_7_10/0.65)]">
              <header className="flex-shrink-0 border-b border-surface-200/80 bg-surface-0 px-3.5 dark:border-surface-800 dark:bg-surface-900">
                <div className="flex h-[52px] items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {destination === 'panel' && currentAgent.kind !== 'ron'
                      ? <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] bg-ink font-display text-[13px] font-medium text-surface-0 dark:bg-ink-inverse dark:text-ink">{currentAgent.name.charAt(0).toUpperCase()}</span>
                      : <OubliMark className="h-7 w-7" />}
                    <div className="min-w-0 leading-none">
                      <h2 className="truncate font-display text-[15px] font-medium tracking-[-0.015em]"
                        title={destination === 'panel' && currentAgent.kind !== 'ron' ? `${currentAgent.name}: ${currentAgent.description}` : undefined}>
                        {destination === 'panel' ? currentAgent.kind !== 'ron' ? currentAgent.name : 'Oubli' : HEADER_TITLES[destination] ?? AGENT_LABELS[destination]}
                      </h2>
                      <p role="status" className="mt-1 flex min-w-0 items-center gap-1.5 text-[11px] text-ink-muted dark:text-ink-inverse-muted">
                        <span aria-hidden className={cn('h-1.5 w-1.5 shrink-0 rounded-full', eleven ? elevenLabsDotClass(elevenLabs.status) : statusDotClass(chat.connection, status))} />
                        <span className="truncate">{eleven ? elevenLabsStatusText(elevenLabs.status) : panelStatusText({ connection: chat.connection, status, background: runtimeOptions.background })}</span>
                      </p>
                    </div>
                    {chat.browser === 'cloud' && <span role="status" title="This thread's work moved to the cloud browser when the app disconnected; it is not driving this window."
                      className="shrink-0 rounded-full border border-amber-300/60 bg-amber-50/80 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">Cloud browser</span>}
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <ModeSelector value={interactionMode} onChange={(next) => void switchMode(next)} compact={tight} />
                    <span aria-hidden className={cn('mx-1 h-4 w-px bg-surface-200 dark:bg-surface-800', tight && 'mx-0.5')} />
                    <button
                      type="button"
                      onClick={() => void handleToggleTakeover()}
                      aria-pressed={takeoverState.active}
                      aria-label={takeoverState.active ? 'Give the browser back to Oubli' : 'Take over the browser'}
                      title={takeoverState.active ? 'Give browser control back to Oubli and tell it what you did' : 'Pause Oubli and drive the browser yourself'}
                      className={takeoverState.active
                        ? 'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-amber-400 px-3 text-[12px] font-semibold text-ink transition-colors hover:bg-amber-300'
                        : iconButton}
                    >
                      <HandRaisedIcon className="h-[18px] w-[18px]" />
                      {takeoverState.active && <span>Give back</span>}
                    </button>
                    {voice && <button onClick={() => setMemoryOpen((open) => !open)} aria-pressed={memoryOpen} className={cn(iconButton, memoryOpen && 'bg-surface-100 text-ink dark:bg-surface-800 dark:text-ink-inverse')} title="Memory" aria-label="Memory"><LightBulbIcon className="h-[18px] w-[18px]" /></button>}
                    <button onClick={() => setThreadsOpen((open) => !open)} aria-pressed={threadsOpen} className={cn(iconButton, threadsOpen && 'bg-surface-100 text-ink dark:bg-surface-800 dark:text-ink-inverse')} title="Threads" aria-label="Threads"><QueueListIcon className="h-[18px] w-[18px]" /></button>
                    {chat.messages.length > 0 && <button onClick={() => void useContextAgentStore.getState().addContext({ kind: 'thread', sessionId: chat.sessionId, title: messageTitle(chat.messages.find((message) => message.role === 'user')?.parts.flatMap((part) => part.kind === 'text' ? [part.text] : []) ?? []).slice(0, 80) || 'Chat thread' })}
                      className={iconButton} title="Add this conversation to Oubli's context" aria-label="Add this conversation to Oubli's context"><BookmarkIcon className="h-[18px] w-[18px]" /></button>}
                    <button onClick={() => void handleNewChat()} className={iconButton} title="New chat" aria-label="New chat"><PlusIcon className="h-[18px] w-[18px]" /></button>
                    {!embedded && <button onClick={closePanel} className={iconButton} title="Close" aria-label="Close agent panel"><XMarkIcon className="h-[18px] w-[18px]" /></button>}
                  </div>
                </div>
                {voice && !eleven && <p className="-mt-1 pb-2.5 truncate text-[11px] text-ink-muted dark:text-ink-inverse-muted">Live model, voice and effort are chosen below · Chat model unchanged</p>}
                {modeNotice && <p role="status" className="-mt-1 pb-2.5 text-xs text-amber-700 dark:text-amber-300">{modeNotice}</p>}
              </header>
              {memoryOpen && <MemoryPanel userId={user} onClose={() => setMemoryOpen(false)} />}
              {threadsOpen && <ThreadsList userId={user} destination={destination} currentId={chat.sessionId} onClose={() => setThreadsOpen(false)}
                onOpen={(id) => { void handleOpenThread(id) }} />}
              {takeoverState.active && (
                <div role="status" className="mx-4 mt-3 rounded-xl border border-amber-300/70 bg-amber-50/80 dark:border-amber-800 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200">
                  <p className="font-semibold">You have taken over the browser</p>
                  <p className="mt-1 text-amber-800/90 dark:text-amber-300/90">
                    Oubli is paused while you interact with the tab. Click <strong>Give Back</strong> above when you are ready to hand control back.
                  </p>
                </div>
              )}
              {giveBackPromptOpen && !takeoverState.active && (
                <form
                  className="mx-4 mt-3 rounded-xl border border-blurple-600/40 bg-surface-50/95 dark:border-blurple-400/40 dark:bg-surface-850/95 p-3 text-xs shadow-sm"
                  onSubmit={(event) => {
                    event.preventDefault()
                    handleSendGiveBack()
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-ink dark:text-ink-inverse">Hand back to Oubli</p>
                    <button
                      type="button"
                      onClick={() => setGiveBackPromptOpen(false)}
                      className="text-ink-muted hover:text-ink dark:text-ink-inverse-muted dark:hover:text-ink-inverse"
                      aria-label="Dismiss handback prompt"
                    >
                      <XMarkIcon className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="mt-1 text-ink-muted dark:text-ink-inverse-muted">
                    Describe what you did in the browser, share context, or give directions to resume in this session.
                  </p>
                  <textarea
                    ref={giveBackInputRef}
                    value={giveBackFeedback}
                    onChange={(event) => setGiveBackFeedback(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                        event.preventDefault()
                        handleSendGiveBack()
                      }
                    }}
                    aria-label="Give back feedback"
                    placeholder="e.g., I signed in and navigated to the dashboard — please continue from here…"
                    rows={3}
                    className={`${compactInput} mt-2`}
                  />
                  <div className="mt-2.5 flex items-center justify-end gap-2">
                    <button type="button" onClick={() => setGiveBackPromptOpen(false)} className={smallButton}>
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={unavailable}
                      className="rounded-lg bg-ink dark:bg-ink-inverse text-white dark:text-surface-900 px-3 py-1.5 text-xs font-semibold shadow-sm hover:opacity-90 disabled:opacity-40"
                    >
                      Send &amp; Resume
                    </button>
                  </div>
                </form>
              )}

              {eleven && <ElevenLabsApproval agents={elevenLabs} />}
              {voice && eleven && !duplex ? <ElevenLabsVoice agents={elevenLabs} transcript={messages.map((message) =>
                <MessageBubble key={message.id} message={message} status="completed" onUiAction={onUiAction} superseded={supersededViews} />)} />
              : voice ? <div className="flex min-h-0 flex-1">
                <VoiceAgent key={duplex?.id ?? 'live'} userId={user} agentScope={destination} sessionId={chat.sessionId} owner={`${destination}-panel`}
                  registerHandOff={registerHandOff} duplex={duplex ?? undefined} onDuplexEnd={endDuplex}
                  externalPrompt={duplex ? null : liveExternalPrompt} onExternalPromptConsumed={consumeLiveExternal} />
              </div> : <>
              {fixerOpen && chat.repair && <FixerView chat={chat} onBack={() => setFixerOpen(false)} />}
              <div ref={scrollRef} className={cn('relative flex-1 min-h-0 overflow-y-auto scrollbar-thin', heroMode ? 'flex flex-col px-6 py-10' : 'space-y-5 px-4 py-5', fixerOpen && chat.repair && 'hidden')} onScroll={() => {
                const element = scrollRef.current
                if (element) followOutput.current = element.scrollHeight - element.scrollTop - element.clientHeight < 100
              }}>
                {heroMode && <PageBackground />}
                {heroMode ? <div className="relative m-auto w-full max-w-[720px]">
                  {hero?.(pickStarter)}
                  <div className="mt-9">{composerBlock}</div>
                  {heroFooter?.(pickStarter)}
                </div> : <>
                {!messages.length && !active && <div className="flex h-full min-h-40 flex-col justify-center px-1.5 pb-4">
                  <p className="tag-label tag-label-slash">{destination === 'search' ? 'Search' : 'Ask Oubli'}</p>
                  <h3 className="mt-3 font-display text-[30px] font-medium leading-[1.02] tracking-[-0.035em]">What’s the move?</h3>
                  <p className="mt-2.5 max-w-[36ch] text-[14px] leading-relaxed text-ink-secondary dark:text-ink-inverse-secondary">
                    {destination === 'search' ? 'Ask a question. Oubli searches, reads the sources and cites every claim.' : 'Ask about this page, search the web, or hand Oubli a task. Oubli can drive this browser for you.'}
                  </p>
                  {(STARTERS[destination] ?? []).length > 0 && <div className="mt-6 grid gap-2">
                    {(STARTERS[destination] ?? []).map((starter) => <button key={starter} type="button" onClick={() => pickStarter(starter)}
                      className="oubli-smoke-glass group flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left text-[13px] font-medium text-ink transition-all duration-200 ease-smooth hover:-translate-y-px hover:border-ember-500/45 dark:text-ink-inverse dark:hover:border-ember-400/50">
                      <span className="truncate">{starter}</span>
                      <ArrowUpRight aria-hidden className="h-4 w-4 shrink-0 text-ink-muted transition-all duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-ember-500 dark:text-ink-inverse-muted dark:group-hover:text-ember-400" />
                    </button>)}
                  </div>}
                </div>}
                <PanelSteering chat={chat}>
                  {messages.map((message) => <MessageBubble key={message.id} message={message} status={!eleven && message.runId === chat.runId ? status : 'completed'} onUiAction={onUiAction} onSendMessage={onMcpMessage} superseded={supersededViews} />)}
                  {eleven && elevenLabs.error && <p role="alert" className="text-xs text-amber-700 dark:text-amber-300">{elevenLabs.error}</p>}
                </PanelSteering>
                {!hero && (workspaceState.files.length > 0 || workspaceState.output) && <details className="rounded-xl border border-surface-200 dark:border-surface-700 p-3">
                  <summary className="cursor-pointer text-xs font-medium">Workspace · files and terminal</summary>
                  <Artifact className="mt-3 max-h-[420px]">
                    <ArtifactHeader className="px-3 py-2">
                      <ArtifactTitle className="text-xs">Workspace</ArtifactTitle>
                      <div className="flex items-center gap-1 text-xs">
                        {workspaceState.files.length > 0 && <button type="button" onClick={() => setWorkspaceTab('files')} className={cn('rounded px-2 py-0.5', activeWorkspaceTab === 'files' ? 'bg-surface-200 font-medium dark:bg-surface-700' : 'text-muted-foreground')}>Files</button>}
                        {workspaceState.output && <button type="button" onClick={() => setWorkspaceTab('terminal')} className={cn('rounded px-2 py-0.5', activeWorkspaceTab === 'terminal' ? 'bg-surface-200 font-medium dark:bg-surface-700' : 'text-muted-foreground')}>Terminal</button>}
                        {workspaceState.previewUrl && <button type="button" onClick={() => setWorkspaceTab('preview')} className={cn('rounded px-2 py-0.5', activeWorkspaceTab === 'preview' ? 'bg-surface-200 font-medium dark:bg-surface-700' : 'text-muted-foreground')}>Preview</button>}
                      </div>
                    </ArtifactHeader>
                    <ArtifactContent className="p-2">
                      {activeWorkspaceTab === 'files' ? (
                        <div className="grid gap-2 md:grid-cols-[160px_1fr]">
                          <FileTree selectedPath={activeWorkspaceFile?.path} onSelect={setSelectedWorkspaceFile} className="max-h-[320px] overflow-auto">
                            {workspaceState.files.map((file) => (
                              <FileTreeFile key={file.path} path={file.path} name={file.path.split('/').pop() || file.path} />
                            ))}
                          </FileTree>
                          {activeWorkspaceFile && (
                            <CodeBlock
                              code={activeWorkspaceFile.code}
                              language={((activeWorkspaceFile.path.split('.').pop()?.toLowerCase() === 'py' ? 'python' : activeWorkspaceFile.path.split('.').pop()?.toLowerCase() === 'ts' ? 'typescript' : activeWorkspaceFile.path.split('.').pop()?.toLowerCase() === 'tsx' ? 'tsx' : activeWorkspaceFile.path.split('.').pop()?.toLowerCase() === 'js' ? 'javascript' : activeWorkspaceFile.path.split('.').pop()?.toLowerCase() === 'json' ? 'json' : 'text') as BundledLanguage)}
                              showLineNumbers
                              className="max-h-[320px] overflow-auto"
                            >
                              <CodeBlockCopyButton />
                            </CodeBlock>
                          )}
                        </div>
                      ) : activeWorkspaceTab === 'preview' && workspaceState.previewUrl ? (
                        <WebPreview defaultUrl={workspaceState.previewUrl} className="h-[320px]">
                          <WebPreviewNavigation><WebPreviewUrl /></WebPreviewNavigation>
                          <WebPreviewBody />
                        </WebPreview>
                      ) : (
                        <Terminal output={workspaceState.output} isStreaming={active} className="max-h-[320px]">
                          <TerminalHeader>
                            <TerminalTitle />
                            <div className="flex items-center gap-1">
                              <TerminalStatus />
                              <TerminalActions><TerminalCopyButton /></TerminalActions>
                            </div>
                          </TerminalHeader>
                          <TerminalContent />
                        </Terminal>
                      )}
                    </ArtifactContent>
                  </Artifact>
                </details>}
                {active && <div role="status" className="flex items-center gap-2 text-xs text-ink-muted dark:text-ink-inverse-muted"><span className="h-1.5 w-1.5 rounded-full bg-volt" />Oubli is working · send a message to steer</div>}
                <div ref={messagesEndRef} />
                </>}
              </div>

              {!heroMode && <>
              <PanelRunNotices chat={chat} fixer={{ open: fixerOpen, seen: fixerSeen,
                onOpen: () => { setFixerOpen(true); if (chat.repair) setFixerSeen(`${chat.repair.rev}:${chat.repair.state}`) } }} />

              <footer className={cn('flex-shrink-0 border-t border-surface-200/80 bg-surface-0 px-3.5 pb-3 pt-3 dark:border-surface-800 dark:bg-surface-900', fixerOpen && chat.repair && 'hidden')}>
                {composerBlock}
              </footer>
              </>}
              </>}
            </div>
          </section>
        </Transition.Child>
      </div>
    </Transition.Root>
  )
}

/**
 * Composer behaviour shared by every panel-protocol chat (Agent Panel, Build, the issue chat): Brave Suggest +
 * Spellcheck (off while the text starts with "/" or the command list shows), the `/` command list (↑/↓, Tab or
 * Enter to pick, Esc to dismiss) and Enter to send.
 */
export interface ComposerMentions {
  /** Where `@` mentions come from (`useContextSources`). */
  categories: ContextCategory[]
  /** Already attached, shown checked. */
  selected: ContextItem[]
  onPick: (item: ContextItem) => void
  /** True while an `@query` is being typed, so the sources load only then. */
  onOpenChange?: (open: boolean) => void
}

export function usePanelComposer(input: string, setInput: (value: string) => void, inputRef: RefObject<HTMLTextAreaElement | null>,
  mentions?: ComposerMentions) {
  const [commandFeedback, setCommandFeedback] = useState('')
  const [commandIndex, setCommandIndex] = useState(0)
  const [commandsDismissed, setCommandsDismissed] = useState(false)
  const [caret, setCaret] = useState(input.length)
  const [mentionIndex, setMentionIndex] = useState(0)
  const [mentionDismissedAt, setMentionDismissedAt] = useState<number | null>(null)
  const commandSuggestions = !commandsDismissed && /^\/\S*$/.test(input)
    ? PANEL_COMMANDS.filter((command) => command.name.startsWith(input)) : []
  const typed = mentions && !commandSuggestions.length ? mentionAt(input, Math.min(caret, input.length)) : null
  const typedResults = typed && typed.start !== mentionDismissedAt && mentions ? searchContexts(mentions.categories, typed.query, 8) : []
  // A query with a space that matches nothing is ordinary text after an `@`, not a mention.
  const mention = typed && typed.start !== mentionDismissedAt && (typedResults.length || !/\s/.test(typed.query)) ? typed : null
  const mentionResults = mention ? typedResults : []
  const selectedMention = Math.min(mentionIndex, Math.max(0, mentionResults.length - 1))
  const mentionLoading = Boolean(mentions?.categories.some((category) => category.loading))
  const onMentionOpenChange = mentions?.onOpenChange
  const mentionOpen = mention !== null
  useEffect(() => { onMentionOpenChange?.(mentionOpen) }, [mentionOpen, onMentionOpenChange])
  const skipAssist = useCallback((value: string) => value.trimStart().startsWith('/'), [])
  const assist = useTextAssist(mentionOpen ? '' : input, { skip: skipAssist, count: 5 })
  const selectedCommand = Math.min(commandIndex, Math.max(0, commandSuggestions.length - 1))
  const chooseCommand = (name: string) => {
    setInput(`${name} `)
    setCommandFeedback('')
    focusComposer(inputRef.current)
  }
  /** Attach the mentioned item and take the `@query` out of the message. */
  const chooseMention = (item: ContextItem) => {
    if (!mention || !mentions) return
    const next = removeMention(input, mention.start, Math.min(caret, input.length))
    setInput(next.text)
    setCaret(next.caret)
    mentions.onPick(item)
    requestAnimationFrame(() => {
      const element = inputRef.current
      if (!element) return
      element.focus()
      element.setSelectionRange(next.caret, next.caret)
    })
  }
  const trackCaret = () => setCaret(inputRef.current?.selectionStart ?? input.length)
  const change = (value: string) => {
    setInput(value); setCommandIndex(0); setCommandsDismissed(false); setCommandFeedback('')
    setCaret(inputRef.current?.selectionStart ?? value.length); setMentionIndex(0)
    if (mentionDismissedAt !== null && !mentionAt(value, inputRef.current?.selectionStart ?? value.length)) setMentionDismissedAt(null)
  }
  const keyDown = (event: KeyboardEvent<HTMLTextAreaElement>, send: () => void) => {
    if (event.nativeEvent.isComposing) return
    if (mention) {
      // Esc, or Enter on an empty match list, closes the list and keeps the text; the next Enter sends.
      if (event.key === 'Escape' || (event.key === 'Enter' && !event.shiftKey && !mentionResults.length)) {
        event.preventDefault(); setMentionDismissedAt(mention.start); return
      }
      if (mentionResults.length) {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          setMentionIndex((selectedMention + (event.key === 'ArrowDown' ? 1 : -1) + mentionResults.length) % mentionResults.length)
          return
        }
        if (event.key === 'Tab' || (event.key === 'Enter' && !event.shiftKey)) {
          event.preventDefault()
          const picked = mentionResults[selectedMention]
          if (picked) chooseMention(picked.item)
          return
        }
      }
    }
    if (!commandSuggestions.length && handleAssistKey(event, assist, (text) => { setInput(text); assist.dismiss() })) return
    if (commandSuggestions.length) {
      if (event.key === 'Escape') { event.preventDefault(); setCommandsDismissed(true); return }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        setCommandIndex((selectedCommand + (event.key === 'ArrowDown' ? 1 : -1) + commandSuggestions.length) % commandSuggestions.length)
        return
      }
      if (event.key === 'Tab' || (event.key === 'Enter' && !event.shiftKey)) {
        event.preventDefault()
        const pickedCommand = commandSuggestions[selectedCommand]
        if (pickedCommand) chooseCommand(pickedCommand.name)
        return
      }
    }
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault(); assist.dismiss(); send()
    }
  }
  /** A new conversation clears the last command's feedback and re-enables the command list. */
  const reset = () => { setCommandFeedback(''); setCommandsDismissed(false); setMentionDismissedAt(null) }
  return { input, setInput, inputRef, assist, commandSuggestions, selectedCommand, chooseCommand, commandFeedback, setCommandFeedback, change, keyDown, reset,
    mention, mentionResults, selectedMention, setMentionIndex, chooseMention, mentionLoading, trackCaret,
    mentionSelectedIds: new Set((mentions?.selected ?? []).map((item) => item.id)) }
}

export type PanelComposerState = ReturnType<typeof usePanelComposer>

/** The panel composer card: suggestions above, the message box, then tools (left) and Stop / Send or Steer (right). */
export function PanelComposer({ composer, active, label, placeholder, disabled, onSend, sendDisabled, onStop, stopDisabled, before, tools, onPaste, large = false }: {
  composer: PanelComposerState; active: boolean; label: string; placeholder: string; disabled?: boolean | undefined
  onSend: () => void; sendDisabled?: boolean | undefined
  /** Without it there is no Stop key (a running subagent can't be stopped alone). */
  onStop?: (() => void) | undefined; stopDisabled?: boolean | undefined
  /** A long paste becomes an attachment card (`useComposerAttachments.onPaste`). */
  onPaste?: ComposerAttachmentsState['onPaste'] | undefined
  /** Rendered inside the card above the message box (selected contexts). */
  before?: ReactNode
  /** Left side of the tool row (context picker, memory, model selector). */
  tools?: ReactNode
  /** The hero composer (Build's empty state): a taller box and a larger type size. */
  large?: boolean | undefined
}) {
  const { input, setInput, inputRef, assist, commandSuggestions, selectedCommand } = composer
  // The sent words lift off the box as it empties (the brand's one motion: handed over, so forgotten).
  const [lifted, setLifted] = useState('')
  useEffect(() => {
    if (!lifted) return
    const timer = setTimeout(() => setLifted(''), 620)
    return () => clearTimeout(timer)
  }, [lifted])
  const send = () => { setLifted(input.trim()); onSend() }
  const textClass = large ? 'text-[16px]' : 'text-[14px]'
  return <>
    <div className={cn('ron-field oubli-smoke-glass relative rounded-2xl px-3.5 pb-2.5 pt-3 transition-colors duration-200 ease-smooth',
      'focus-within:border-ink/45 dark:focus-within:border-white/40',
      !input && 'hover:border-surface-300 dark:hover:border-white/[0.15]')}>
      <span aria-hidden data-state={active ? 'working' : 'idle'} className="oubli-meridian absolute inset-x-5 top-[-1px]" />
      {composer.mention && <ContextMentionList query={composer.mention.query} results={composer.mentionResults}
        activeIndex={composer.selectedMention} loading={composer.mentionLoading} selectedIds={composer.mentionSelectedIds}
        onPick={composer.chooseMention} onHover={composer.setMentionIndex} />}
      {!commandSuggestions.length && !composer.mention && <TextAssist assist={assist} placement="above"
        onPick={(text) => { setInput(text); assist.dismiss(); focusComposer(inputRef.current) }}
        onCorrect={(text) => { setInput(text); assist.dismiss(); focusComposer(inputRef.current) }} />}
      {commandSuggestions.length > 0 && <div className="absolute bottom-full left-0 right-0 mb-2 rounded-xl border border-surface-200 bg-surface-0 p-1 shadow-[0_18px_48px_-18px_rgb(26_25_23/0.28)] dark:border-surface-700 dark:bg-surface-850" aria-label="Prompt commands">
        {commandSuggestions.map((command, index) => <button key={command.name} type="button"
          aria-current={selectedCommand === index ? 'true' : undefined}
          onMouseDown={(event) => event.preventDefault()} onClick={() => composer.chooseCommand(command.name)}
          className={cn('block w-full rounded-lg px-3 py-2 text-left text-xs', selectedCommand === index && 'bg-surface-100 dark:bg-surface-800')}>
          <span className="font-semibold">{command.usage}</span><span className="mt-1 block text-ink-muted dark:text-ink-inverse-muted">{command.description}</span>
        </button>)}
      </div>}
      {before}
      <div className="relative">
        <textarea ref={inputRef} value={input} onChange={(event) => composer.change(event.target.value)} onKeyDown={(event) => composer.keyDown(event, send)} onPaste={onPaste}
          onSelect={composer.trackCaret} aria-expanded={composer.mention ? true : undefined}
          aria-label={label} placeholder={lifted && !input ? '' : placeholder}
          disabled={disabled} rows={large ? 3 : 2}
          className={cn('block w-full min-w-0 resize-none bg-transparent px-0.5 py-1 leading-relaxed caret-ember-500 outline-none placeholder:text-ink-muted/70 focus-visible:ring-0 focus-visible:ring-offset-0 dark:placeholder:text-ink-inverse-muted/70',
            large ? 'min-h-[84px] max-h-64' : 'min-h-[48px] max-h-40', textClass)} />
        {lifted && !input && <p aria-hidden className={cn('oubli-forget pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words px-0.5 py-1 leading-relaxed text-ink dark:text-ink-inverse', textClass)}>{lifted}</p>}
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-1">{tools}</div>
        <div className="flex shrink-0 items-center gap-1.5">
          {active && onStop && <button type="button" onClick={onStop} disabled={stopDisabled} aria-label="Stop agent run" title="Stop"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-ink text-surface-0 transition-opacity hover:opacity-85 disabled:opacity-40 dark:bg-ink-inverse dark:text-ink"><Square aria-hidden className="h-3 w-3 fill-current" /></button>}
          <button type="button" onClick={send} disabled={sendDisabled} aria-label={active ? 'Send steering' : 'Send message'} title={active ? 'Steer' : 'Send'}
            className={cn('inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-full transition-all duration-200 ease-smooth',
              sendDisabled
                ? 'bg-surface-200 text-ink-muted dark:bg-white/[0.06] dark:text-ink-inverse-muted'
                : 'oubli-cta',
              active ? 'px-3 text-[12px] font-semibold' : 'w-8')}>
            {active && 'Steer'}<ArrowUp aria-hidden className="h-4 w-4" strokeWidth={2.25} />
          </button>
        </div>
      </div>
    </div>
    {composer.commandFeedback && <p role="status" className="mt-2 text-xs text-ink-muted dark:text-ink-inverse-muted">{composer.commandFeedback}</p>}
    <p className="mt-2 text-center text-[10.5px] tracking-[0.01em] text-ink-muted/80 dark:text-ink-inverse-muted/80">
      {active ? 'Steering updates the current run' : <>↵ send <span aria-hidden className="mx-1 opacity-50">·</span> ⇧↵ new line <span aria-hidden className="mx-1 opacity-50">·</span> / commands <span aria-hidden className="mx-1 opacity-50">·</span> @ context</>}
    </p>
  </>
}

/** The status dot beside the conversation's name: connected (success), working (volt), waiting (signal), failed. */
/** The header's status while the panel talks to the ElevenLabs agents. */
export function elevenLabsStatusText(status: string): string {
  return status === 'connected' ? 'ElevenLabs · connected' : status === 'connecting' ? 'ElevenLabs · connecting…' : status === 'error' ? 'ElevenLabs · error' : 'ElevenLabs · ready'
}
function elevenLabsDotClass(status: string): string {
  return status === 'connected' ? 'bg-volt' : status === 'connecting' ? 'bg-amber-400' : status === 'error' ? 'bg-red-500' : 'bg-emerald-500'
}

function statusDotClass(connection: PanelChat['connection'], status: RunStatus) {
  if (connection !== 'connected') return connection === 'detached' ? 'bg-red-500' : 'bg-amber-400'
  if (status === 'running') return 'bg-volt'
  if (status === 'error') return 'bg-red-500'
  if (status === 'interrupted' || status === 'checkpointed') return 'bg-amber-400'
  return 'bg-emerald-500'
}

/** Run state below the conversation: replay gap, errors (with Reconnect), checkpoint resume, interrupts and tool repair. */
export function PanelRunNotices({ chat, fixer }: { chat: PanelChat; fixer?: { open: boolean; seen: string; onOpen: () => void } | undefined }) {
  const { status, sendMessage } = chat
  const active = status === 'running'
  return <>
    {chat.historyIncomplete && <div role="status" className="mx-4 mb-3 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-950/20 p-3 text-xs">
      {active || chat.followPending
        ? 'Replay gap: some live text and progress are unavailable. Completed SDK messages are shown; canonical history refreshes when the run finishes.'
        : 'Replay gap: canonical history has been refreshed. Some live progress and nested events could not be recovered.'}
    </div>}
    {/* Bounded: a long provider error scrolls inside the alert instead of pushing the panel past the window. */}
    {(chat.error || chat.transportError) && <div role="alert" className="mx-4 mb-3 max-h-48 shrink-0 overflow-y-auto rounded-xl border border-red-300/60 bg-red-50/80 p-3 text-xs text-red-800 scrollbar-thin dark:bg-red-950/30 dark:text-red-200">
      <p className="whitespace-pre-wrap break-words">{chat.error || chat.transportError}</p>
      {chat.error && chat.transportError && <p className="mt-1">{chat.transportError}</p>}
      {chat.error && chat.errorDetails && <details className="mt-2">
        <summary className="cursor-pointer select-none font-medium">Details</summary>
        <pre className="mt-1 whitespace-pre-wrap break-words font-mono text-[11px] opacity-80">{chat.errorDetails}</pre>
      </details>}
      {chat.connection === 'detached' && <button className={`${smallButton} mt-2`} onClick={chat.reconnect}>Reconnect</button>}
    </div>}
    {status === 'checkpointed' && <Checkpoint className="mx-4 mb-3" aria-label="Native checkpoint">
      <CheckpointIcon />
      <CheckpointTrigger disabled={chat.connection !== 'connected' || chat.controlBusy || chat.recoveryRequired}
        onClick={() => void sendMessage('', 'checkpoint_resume')}>Resume checkpoint</CheckpointTrigger>
    </Checkpoint>}
    {status === 'interrupted' && <InterruptForm key={`${chat.sessionId}-${chat.runId}`} interrupts={chat.interrupts}
      onSubmit={(responses) => sendMessage('', 'interrupt_response', responses)} />}
    {chat.repair && fixer && !fixer.open && <FixerWindow repair={chat.repair} summary={fixerSummary(chat.repair, chat.fixer)}
      blinking={chat.repair.state !== 'investigating' && fixer.seen !== `${chat.repair.rev}:${chat.repair.state}`} onOpen={fixer.onOpen} />}
    {chat.repair && !fixer && <RepairPanel repair={chat.repair} busy={chat.controlBusy}
      onApprove={() => void chat.repairAction('approve', chat.repair!.tool, chat.repair!.rev, chat.repair!.approvalToken)}
      onDecline={() => void chat.repairAction('decline', chat.repair!.tool, chat.repair!.rev)}
      onCancel={() => void chat.repairAction('cancel', chat.repair!.tool)}
      onRollback={() => void chat.repairAction('rollback', chat.repair!.tool)}
      onDismiss={() => void chat.repairAction('dismiss', chat.repair!.tool)} />}
  </>
}

/** The tool fixer, minimized: its tool and a live three to five word summary. Finished, it blinks until opened. */
function FixerWindow({ repair, summary, blinking, onOpen }: { repair: NonNullable<PanelChat['repair']>; summary: string; blinking: boolean; onOpen: () => void }) {
  return <button type="button" onClick={onOpen} aria-label={`Open the tool fixer: ${summary}`} data-tool-fixer data-state={repair.state}
    className={cn('mx-4 mb-3 flex shrink-0 items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors',
      blinking ? 'animate-pulse border-volt bg-volt text-white' : 'border-surface-200 bg-surface-0 hover:bg-surface-100 dark:border-surface-700 dark:bg-surface-900 dark:hover:bg-surface-800')}>
    <span aria-hidden className={cn('h-1.5 w-1.5 shrink-0 rounded-full', blinking ? 'bg-white' : 'bg-volt', repair.state === 'investigating' && 'animate-pulse')} />
    <span className="min-w-0 flex-1">
      <span className={cn('block text-[10px] font-semibold uppercase tracking-wide', blinking ? 'text-white/80' : 'text-ink-muted dark:text-ink-inverse-muted')}>Tool fixer · {repair.tool}</span>
      <span className="block truncate text-[12px] font-medium">{summary}</span>
    </span>
    <Maximize2 aria-hidden className="h-4 w-4 shrink-0" />
  </button>
}

/** The tool fixer, maximized in the panel: its own run in the same UI as every agent, a composer that messages it,
 *  and its decision. The conversation stays mounted underneath and comes back unchanged. */
function FixerView({ chat, onBack }: { chat: PanelChat; onBack: () => void }) {
  const repair = chat.repair!
  const working = repair.state === 'investigating'
  const message = chat.fixer ?? { id: 'fixer', role: 'assistant' as const, parts: [] }
  return <PanelSteering chat={chat}>
    <div className="flex min-h-0 flex-1 flex-col" data-tool-fixer-view>
      <div className="flex shrink-0 items-center gap-2 border-b border-surface-200/80 bg-volt/10 px-3 py-2 dark:border-surface-800">
        <button type="button" onClick={onBack} className="flex items-center gap-1.5 rounded-lg bg-ink px-2.5 py-1.5 text-[12px] font-semibold text-surface-0 hover:bg-ink/85 dark:bg-ink-inverse dark:text-surface-900">
          <ArrowLeft aria-hidden className="h-3.5 w-3.5" />Back to chat
        </button>
        <p className="min-w-0 flex-1 truncate text-[12px] font-semibold text-ink dark:text-ink-inverse">Tool fixer · {repair.tool}</p>
        <button type="button" onClick={onBack} aria-label="Minimize the tool fixer" className="rounded-md p-1.5 text-ink-muted hover:bg-surface-100 hover:text-ink dark:text-ink-inverse-muted dark:hover:bg-surface-800 dark:hover:text-ink-inverse">
          <Minimize2 aria-hidden className="h-4 w-4" />
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-5 scrollbar-thin">
        {message.parts.length ? <MessageBubble message={message} status={working ? 'running' : 'completed'} onUiAction={() => undefined} superseded={NO_SUPERSEDED} />
          : <p className="text-xs text-ink-muted dark:text-ink-inverse-muted">{fixerSummary(repair, chat.fixer)}</p>}
      </div>
      <div className="shrink-0 border-t border-surface-200/80 dark:border-surface-800">
        <RepairPanel repair={repair} busy={chat.controlBusy} compact
          onApprove={() => void chat.repairAction('approve', repair.tool, repair.rev, repair.approvalToken)}
          onDecline={() => void chat.repairAction('decline', repair.tool, repair.rev)}
          onCancel={() => void chat.repairAction('cancel', repair.tool)}
          onRollback={() => void chat.repairAction('rollback', repair.tool)}
          onDismiss={() => { onBack(); void chat.repairAction('dismiss', repair.tool) }} />
        {working && <div className="px-3 pb-3"><FixerComposer /></div>}
      </div>
    </div>
  </PanelSteering>
}

/** The panel's own composer, addressed to the running tool fixer. */
function FixerComposer() {
  const steering = useContext(PanelSteeringContext)
  const [input, setInput] = useState('')
  const target = steering?.running.find((item) => item.agent === FIXER_AGENT)
  return steering && target ? <AgentComposer target={target} input={input} setInput={setInput} steering={steering} /> : null
}

const NO_SUPERSEDED: ReadonlySet<string> = new Set()

const MODES: readonly { id: 'text' | 'voice'; label: string; title: string }[] = [
  { id: 'text', label: 'Chat', title: 'Text chat with the panel agent' },
  { id: 'voice', label: 'Live', title: 'Gemini Live voice session sharing this conversation' },
]

const MODE_ICONS = { text: ChatBubbleOvalLeftIcon, voice: MicrophoneIcon }

/** Chat / Live segmented control. The parent gates the switch on in-flight work. `compact` (a narrow conversation)
 *  shows the two as icons, named by their aria-label and tooltip. */
export function ModeSelector({ value, onChange, compact = false }: { value: 'text' | 'voice'; onChange: (value: 'text' | 'voice') => void; compact?: boolean }) {
  return <div role="group" aria-label="Interaction mode"
    className="inline-flex h-8 shrink-0 items-center gap-0.5 rounded-full bg-surface-100 p-0.5 text-[12px] dark:bg-surface-800/80">
    {MODES.map((mode) => {
      const selected = mode.id === value
      const Icon = MODE_ICONS[mode.id]
      return <button key={mode.id} type="button" aria-pressed={selected} title={compact ? `${mode.label}: ${mode.title}` : mode.title} onClick={() => onChange(mode.id)}
        aria-label={compact ? mode.label : undefined}
        className={cn('inline-flex h-full items-center justify-center rounded-full font-semibold transition-colors', compact ? 'w-8' : 'px-3',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blurple-500 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-surface-900',
          selected ? 'bg-surface-0 text-ink shadow-sm dark:bg-surface-700 dark:text-ink-inverse' : 'text-ink-muted hover:text-ink dark:text-ink-inverse-muted dark:hover:text-ink-inverse')}>
        {compact ? <Icon aria-hidden className="h-4 w-4" /> : mode.label}
      </button>
    })}
  </div>
}

export function InterruptForm({ interrupts, onSubmit }: {
  interrupts: PanelInterrupt[]; onSubmit: (responses: { interruptId: string; response: unknown }[]) => Promise<boolean>
}) {
  const [values, setValues] = useState<Record<string, string>>({})
  const [jsonMode, setJsonMode] = useState<Record<string, boolean>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = (responses: { interruptId: string; response: unknown }[]) => {
    setError(''); setBusy(true)
    void onSubmit(responses).finally(() => setBusy(false))
  }
  // browser_unavailable (BrowserAvailabilityHook): one-click continue / cancel for that interrupt,
  // any others in the same batch keep their typed answers.
  const quickReply = (target: PanelInterrupt, response: string) => submit(interrupts.map((interrupt) => ({
    interruptId: interrupt.id,
    response: interrupt.id === target.id ? response : (jsonMode[interrupt.id] ? safeJson(values[interrupt.id]) : values[interrupt.id] ?? ''),
  })))
  return <form className="mx-4 mb-3 max-h-64 overflow-y-auto rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50/60 dark:bg-amber-950/20 p-3 text-xs" onSubmit={(event) => {
    event.preventDefault()
    try {
      submit(interrupts.map((interrupt) => ({ interruptId: interrupt.id,
        response: jsonMode[interrupt.id] ? JSON.parse(values[interrupt.id] ?? '') as unknown : values[interrupt.id] ?? '',
      })))
    } catch { setError('Enter valid JSON for each response marked JSON.') }
  }}>
    <p className="font-semibold">The agent needs your input</p>
    {!interrupts.length && <p className="mt-2">No pending input details were returned. Reconnect to refresh the session.</p>}
    {interrupts.map((interrupt) => <div key={interrupt.id} className="mt-3 space-y-2">
      {isBrowserUnavailable(interrupt.reason) && <div className="flex flex-wrap items-center gap-2" data-browser-unavailable>
        <span className="font-semibold">{(interrupt.reason as { question: string }).question}</span>
        <button type="button" className={smallButton} disabled={busy} onClick={() => quickReply(interrupt, 'continue')}>Continue</button>
        <button type="button" className={smallButton} disabled={busy} onClick={() => quickReply(interrupt, 'cancel')}>Cancel action</button>
      </div>}
      {isHitlApproval(interrupt.reason) && <div className="flex flex-wrap items-center gap-2" data-hitl-approval>
        <span className="whitespace-pre-wrap break-words font-semibold">{interrupt.reason as string}</span>
        <button type="button" className={smallButton} disabled={busy} onClick={() => quickReply(interrupt, 'yes')}>Approve</button>
        <button type="button" className={smallButton} disabled={busy} onClick={() => quickReply(interrupt, 'no')}>Deny</button>
      </div>}
      {!isHitlApproval(interrupt.reason) && <label className="block"><span className="block whitespace-pre-wrap break-words mb-2">{displayValue(interrupt.reason) || interrupt.id}</span>
        <textarea aria-label={`Response to ${interrupt.id}`} rows={2} className={compactInput} value={values[interrupt.id] ?? ''} onChange={(event) => setValues({ ...values, [interrupt.id]: event.target.value })} />
      </label>}
      {!isHitlApproval(interrupt.reason) && <label className="flex items-center gap-2"><input type="checkbox" checked={jsonMode[interrupt.id] ?? false} onChange={(event) => setJsonMode({ ...jsonMode, [interrupt.id]: event.target.checked })} />JSON response (object, list, number, boolean, or null)</label>}
    </div>)}
    {error && <p role="alert" className="mt-2 text-red-600">{error}</p>}
    <button className={`${smallButton} mt-3`} disabled={busy || !interrupts.length} type="submit">{busy ? 'Resuming…' : 'Submit and resume'}</button>
  </form>
}

export type UiActionHandler = (viewId: string, action: unknown, payload: unknown) => void

/** One panel message (Agent Panel, Build, and Ask Ron's writing chats). */
export interface PanelSteeringValue {
  running: RunningAgent[]
  records: SteeringRecord[]
  busy: boolean
  steer: (agent: string, message: string) => Promise<boolean>
  /** Why the last message was refused, where the page has no error line of its own. */
  error?: string | undefined
  /** Chains still working after their run ended: the tool fixer's `repair:<rev>`. */
  live?: ReadonlySet<string> | undefined
}
const NO_LIVE: ReadonlySet<string> = new Set()
const PanelSteeringContext = createContext<PanelSteeringValue | null>(null)

/** The running agents `SteerTarget` can message, for a page that isn't a panel chat (Squad's run page). */
export function SteeringProvider({ value, children }: { value: PanelSteeringValue; children: ReactNode }) {
  return <PanelSteeringContext.Provider value={value}>{children}</PanelSteeringContext.Provider>
}

/** Lets the conversation's running subagents and graph or swarm nodes take a message of their own (`SteerTarget`). */
export function PanelSteering({ chat, children }: { chat: PanelChat; children: ReactNode }) {
  const message = chat.status === 'running'
    ? chat.messages.find((item) => item.role === 'assistant' && item.runId === chat.runId) : undefined
  const fixing = chat.repair?.state === 'investigating' ? chat.repair : undefined
  const running = useMemo(() => [...runningAgents(message),
    ...(fixing ? [{ agent: FIXER_AGENT, label: 'the tool fixer', detail: fixing.tool, count: 1 }] : [])], [message, fixing])
  const live = useMemo(() => fixing ? new Set([repairChainId(fixing.rev)]) : NO_LIVE, [fixing])
  const { steering, runId, controlBusy, steerAgent } = chat
  const value = useMemo(() => ({ running, busy: controlBusy, steer: steerAgent, live,
    records: (steering ?? []).filter((item) => item.runId === runId) }), [running, controlBusy, steerAgent, steering, runId, live])
  return <PanelSteeringContext.Provider value={value}>{children}</PanelSteeringContext.Provider>
}

/**
 * A running agent in the conversation. Hovering it (a mouse) or tapping it (touch) opens the panel's own composer
 * for that agent; the message reaches it at its next model call (Strands' `Guide` intervention).
 */
export function SteerTarget({ agent, children }: { agent: string; children: ReactNode }) {
  const steering = useContext(PanelSteeringContext)
  const [open, setOpen] = useState(false)
  const [focusOnOpen, setFocusOnOpen] = useState(false)
  const [input, setInput] = useState('')
  const closing = useRef<number | undefined>(undefined)
  const content = useRef<HTMLDivElement>(null)
  const target = steering?.running.find((item) => item.agent === agent)
  if (!steering || !target) return <>{children}</>
  const hold = () => window.clearTimeout(closing.current)
  const leave = (event: PointerEvent<HTMLElement>) => {
    if (event.pointerType !== 'mouse') return
    hold()
    closing.current = window.setTimeout(() => {
      if (!input.trim() && !content.current?.contains(document.activeElement)) setOpen(false)
    }, 300)
  }
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverAnchor asChild>
      <div onPointerEnter={(event) => { if (event.pointerType === 'mouse') { hold(); setFocusOnOpen(false); setOpen(true) } }}
        onPointerLeave={leave}
        onPointerUp={(event) => { if (event.pointerType !== 'mouse') { setFocusOnOpen(true); setOpen(true) } }}>
        {children}
      </div>
    </PopoverAnchor>
    <PopoverContent ref={content} align="start" side="top" onPointerEnter={hold} onPointerLeave={leave}
      onOpenAutoFocus={(event) => { if (!focusOnOpen) event.preventDefault() }}
      className="w-[min(26rem,calc(100vw-2rem))] rounded-2xl border-surface-200 bg-surface-0 p-3 dark:border-surface-700 dark:bg-surface-900">
      <AgentComposer target={target} input={input} setInput={setInput} steering={steering} />
    </PopoverContent>
  </Popover>
}

function AgentComposer({ target, input, setInput, steering }: {
  target: RunningAgent; input: string; setInput: (value: string) => void; steering: PanelSteeringValue
}) {
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const composer = usePanelComposer(input, setInput, inputRef)
  const last = steering.records.filter((item) => item.agent === target.agent).at(-1)
  const send = () => {
    const text = input.trim()
    if (text) void steering.steer(target.agent, text).then((sent) => { if (sent) setInput('') })
  }
  return <>
    <p className="mb-2 flex items-center gap-2 text-[12px] font-semibold text-ink dark:text-ink-inverse">
      <span aria-hidden className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-volt" />
      Message {target.label}
      {target.count > 1 && <span className="font-normal text-ink-muted dark:text-ink-inverse-muted">· {target.count} running; the first to take its next step reads it</span>}
    </p>
    <PanelComposer composer={composer} active label={`Message ${target.label}`} placeholder={`Tell ${target.label} what to focus on`}
      onSend={send} sendDisabled={steering.busy || !input.trim()} />
    {steering.error && <p role="alert" className="mt-2 text-[11px] text-red-700 dark:text-red-300">{steering.error}</p>}
    {last && <p role="status" className="mt-2 text-[11px] text-ink-secondary dark:text-ink-inverse-secondary">
      {last.status === 'queued' ? `Sent. ${target.label} reads it at its next step.`
        : last.status === 'applied' ? `${target.label} read your message.` : `${target.label} finished before reading it.`}
      <span className="ml-1 text-ink-muted dark:text-ink-inverse-muted">“{last.message}”</span>
    </p>}
  </>
}

export function MessageBubble({ message, status, onUiAction, onSendMessage, superseded }: { message: PanelMessage; status: RunStatus; onUiAction: UiActionHandler; onSendMessage?: ((text: string) => void) | undefined; superseded: ReadonlySet<string> }) {
  // A user message's prompt attachments (pastes, picked context) show as cards above its bubble.
  const sent = useMemo(() => {
    const cards = new Map<string, NonNullable<ReturnType<typeof parseAttachmentBlock>>>()
    if (message.role === 'user') for (const part of message.parts) {
      const attachment = part.kind === 'text' ? parseAttachmentBlock(part.text) : null
      if (attachment) cards.set(part.key, attachment)
    }
    return cards
  }, [message.parts, message.role])
  // Nested output of a chain tool (`think`, the tool fixer's `repair`) renders as a
  // chain-of-thought block; every other part renders flat.
  const live = useContext(PanelSteeringContext)?.live ?? NO_LIVE
  const items = useMemo(() => groupThinkParts(message.parts.filter((part) => !sent.has(part.key)), status === 'running', live), [message.parts, sent, status, live])
  return <Message from={message.role}>
    {sent.size > 0 && <SentAttachments attachments={[...sent.values()]} />}
    {items.length > 0 && <MessageContent variant={message.role === 'assistant' ? 'flat' : 'contained'} className={cn('min-w-0 w-full', message.role === 'user' && 'group-[.is-user]:bg-surface-100 group-[.is-user]:text-ink dark:group-[.is-user]:bg-surface-800 dark:group-[.is-user]:text-ink-inverse')}>
      {items.map((item) => item.kind === 'think'
        ? item.tool.name === SUBAGENT || item.tool.name === 'repair'
          ? <SteerTarget key={item.tool.key} agent={item.tool.name === 'repair' ? FIXER_AGENT : SUBAGENT}><ThinkChain tool={item.tool} steps={item.steps} running={status === 'running' || live.has(item.tool.id)} /></SteerTarget>
          : <ThinkChain key={item.tool.key} tool={item.tool} steps={item.steps} running={status === 'running'} />
        : <PartView key={item.part.key} part={item.part} allParts={message.parts} isUser={message.role === 'user'} status={status} onUiAction={onUiAction} onSendMessage={onSendMessage} superseded={superseded.has(item.part.key)} />)}
    </MessageContent>}
  </Message>
}

const DEFAULT_CHAIN_LABEL = { streaming: 'Thinking…', title: 'Chain of Thought', input: 'Thought', output: 'Conclusion' }

/** Chain-tool labels: `think`, `repair`, and delegated subagents (`subagent`, `run_skill`, `use_skill`). */
const CHAIN_LABELS: Record<string, { streaming: string; title: string; input: string; output: string }> = {
  think: DEFAULT_CHAIN_LABEL,
  repair: { streaming: 'Repairing…', title: 'Repair', input: 'Tool', output: 'Result' },
  subagent: { streaming: 'Subagent working…', title: 'Subagent', input: 'Task', output: 'Result' },
  run_skill: { streaming: 'Running skill…', title: 'Skill', input: 'Task', output: 'Result' },
  use_skill: { streaming: 'Running skill…', title: 'Skill', input: 'Task', output: 'Result' },
}

/** A tool result as plain lines: its text, its values as `key: value` lines, and a count of pictures. */
function plainResult(output: unknown): string {
  const display = toolResultDisplay(output)
  const images = display.images.length ? [display.images.length === 1 ? '1 image' : `${display.images.length} images`] : []
  return plainText([display.text, ...display.values, ...display.documents.map((document) => `Document: ${document.name}`), ...images])
}

const SEARCH_TOOLS: Record<string, string> = {
  brave_web_search: 'Brave Web Search',
  brave_news_search: 'Brave News Search',
  brave_image_search: 'Brave Image Search',
  brave_video_search: 'Brave Video Search',
  brave_local_search: 'Brave Local Search',
  brave_place_search: 'Brave Place Search',
  brave_poi_search: 'Brave Place Search',
  brave_llm_context: 'Brave Grounded Context',
  brave_answers: 'Brave Answers',
  brave_answer: 'Brave Answers',
  brave_summarizer: 'Brave Summarizer',
  exa_search: 'Exa Search',
  exa_get_contents: 'Exa Page Contents',
  search_engine: 'Bright Data Search',
  places_search: 'Places Search',
  web_search: 'Web Search',
}

const SEARCH_NATIVE: Record<string, string> = {
  web_search_call: 'Web Search',
  search_results: 'Web Search',
  x_search_results: 'X Search',
  image_search_results: 'Image Search',
  fetch_url_results: 'Browse Page',
  people_search_results: 'People Search',
  finance_results: 'Finance Search',
  'response.reasoning.search_web': 'Searching the web',
  'response.reasoning.x_search': 'Searching X',
  'response.reasoning.fetch_url': 'Reading page',
  'response.reasoning.people_search': 'Looking up people',
  'response.reasoning.finance_search': 'Looking up market data',
  'response.reasoning.image_search_queries': 'Searching for images',
  'response.reasoning.image_search_results': 'Image results',
}

const XAI_STEPS: Record<string, string> = {
  web_search: 'Web search',
  x_keyword_search: 'X keyword search',
  x_semantic_search: 'X semantic search',
  x_user_search: 'X user search',
  x_thread_fetch: 'X thread fetch',
  browse_page: 'Browse page',
  view_image: 'View image',
  collections_search: 'Collections search',
}

const X_SKIP = new Set([
  'i', 'search', 'hashtag', 'explore', 'home', 'intent', 'messages', 'notifications', 'settings', 'compose',
])
const SERP_HOSTS = new Set(['google.com', 'www.google.com', 'bing.com', 'www.bing.com', 'duckduckgo.com'])

type SearchRec = Record<string, unknown>
const isSearchRec = (v: unknown): v is SearchRec => v !== null && typeof v === 'object' && !Array.isArray(v)
const trimStr = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined)

function isHttpUrl(v: unknown): v is string {
  if (typeof v !== 'string' || !/^https?:\/\//i.test(v.trim())) return false
  try {
    return Boolean(new URL(v.trim()).hostname)
  } catch {
    return false
  }
}

function parseJsonValue(v: unknown): unknown {
  if (typeof v !== 'string') return v
  const trimmed = v.trim()
  if (!trimmed || (trimmed[0] !== '{' && trimmed[0] !== '[')) return undefined
  try {
    return JSON.parse(trimmed)
  } catch {
    return undefined
  }
}

function asSearchRec(v: unknown): SearchRec {
  if (isSearchRec(v)) return v
  const parsed = parseJsonValue(v)
  return isSearchRec(parsed) ? parsed : {}
}

function pickHttpUrl(...candidates: unknown[]): string | undefined {
  for (const candidate of candidates) {
    if (isHttpUrl(candidate)) return candidate.trim()
    if (isSearchRec(candidate)) {
      const nested = pickHttpUrl(candidate['src'], candidate['original'], candidate['url'])
      if (nested) return nested
    }
  }
  return undefined
}

const canonicalToolName = (name: string): string =>
  (name.trim().split('__').pop()?.split(':').pop() ?? '').trim().toLowerCase()

export function isSearchToolCall(name: string, input?: unknown): boolean {
  const canonical = canonicalToolName(name)
  if (canonical in SEARCH_TOOLS) return true
  return canonical === 'bright_data' && trimStr(asSearchRec(input)['action'])?.toLowerCase() === 'search_engine'
}

function citationLabel(title: string | undefined, url: string, domain?: string): string {
  const trimmed = title?.trim() ?? ''
  if (trimmed && !/^\s*\[?#?\d+\]?\s*$/.test(trimmed) && !/^https?:\/\//i.test(trimmed)) {
    return trimmed
  }
  try {
    const parsed = new URL(url.trim())
    const host = parsed.hostname.toLowerCase().replace(/^(?:www|mobile|m)\./, '')
    if (host === 'x.com' || host === 'twitter.com') {
      const handle = (parsed.pathname.split('/').filter(Boolean)[0] ?? '').replace(/^@/, '')
      if (handle && !X_SKIP.has(handle.toLowerCase()) && /^[A-Za-z0-9_]{1,30}$/.test(handle)) {
        return `@${handle}`
      }
      return 'x.com'
    }
    if (host) return host
  } catch {
    // Fall through to domain/title/url fallback.
  }
  return domain?.trim().replace(/^(?:www|mobile|m)\./i, '') || trimmed || url.trim() || 'source'
}

export interface SearchView {
  title: string
  description?: string | undefined
  status: TaskStatus
  queries: string[]
  results: { label: string; url?: string | undefined; hint?: string | undefined }[]
  images: { url: string; originUrl?: string | undefined; caption?: string | undefined }[]
  summary?: string | undefined
}

export function extractSearchView(params: {
  name: string
  input?: unknown
  output?: unknown
  outputPreview?: string | undefined
  structuredContent?: unknown
  finished?: boolean | undefined
  status?: string | undefined
}): SearchView {
  const canonical = canonicalToolName(params.name)
  const title = SEARCH_TOOLS[canonical] ?? SEARCH_NATIVE[params.name] ?? (canonical === 'bright_data' ? 'Bright Data Search' : 'Search')
  const rawStatus = params.status?.trim().toLowerCase()
  const status: TaskStatus =
    rawStatus === 'error' || rawStatus === 'failed' || (isSearchRec(params.output) && params.output['isError'] === true)
      ? 'error'
      : params.finished === false
        ? (rawStatus === 'pending' ? 'pending' : 'running')
        : (params.finished || rawStatus === 'success' || rawStatus === 'completed' || params.structuredContent !== undefined || params.output !== undefined)
          ? 'success'
          : 'running'

  const args = asSearchRec(params.input)
  const queries: string[] = []
  const addQuery = (value?: string) => {
    if (value && !queries.includes(value)) queries.push(value)
  }
  const queryKeys = ['query', 'q', 'search_query', 'location', ...(canonical === 'brave_summarizer' ? ['key'] : [])]
  for (const key of queryKeys) addQuery(trimStr(args[key]))
  if (Array.isArray(args['queries'])) {
    for (const q of args['queries']) addQuery(trimStr(q))
  }
  const urlInputs = [...(Array.isArray(args['urls']) ? args['urls'] : []), args['url']]
  for (const entry of urlInputs) {
    const s = trimStr(entry)
    if (s) addQuery(isHttpUrl(s) ? citationLabel(undefined, s) : s)
  }

  const results: SearchView['results'] = []
  const seenResults = new Set<string>()
  const images: SearchView['images'] = []
  const seenImages = new Set<string>()
  let summary: string | undefined

  const addResult = (label: string, url?: string, hint?: string) => {
    if (!label) return
    if (url && isHttpUrl(url) && (canonical === 'bright_data' || canonical === 'search_engine')) {
      if (SERP_HOSTS.has(new URL(url).hostname.toLowerCase())) return
    }
    const key = url ? `u:${url}` : `l:${label.toLowerCase()}`
    if (!seenResults.has(key)) {
      seenResults.add(key)
      results.push({ label, url, hint })
    }
  }

  const addImage = (url?: string, caption?: string, originUrl?: string) => {
    if (url && isHttpUrl(url) && !seenImages.has(url)) {
      seenImages.add(url)
      images.push({ url, caption, ...(isHttpUrl(originUrl) ? { originUrl } : {}) })
    }
  }

  const walk = (value: unknown): boolean => {
    if (!value) return false
    if (Array.isArray(value)) return value.map(walk).some(Boolean)
    if (typeof value === 'string') {
      const trimmed = value.trim()
      if (!trimmed || /^Summarizer key:|^No \w+ results found/i.test(trimmed)) return false
      const parsed = parseJsonValue(trimmed)
      if (parsed !== undefined && walk(parsed)) return true
      for (const match of trimmed.matchAll(/^\[\^[^\]]+\]:\s*(?:\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/\S+))(?:\s*[—–-]\s*(.+))?$/gm)) {
        const u = match[2] ?? match[3]
        if (u && isHttpUrl(u)) addResult(citationLabel(match[1], u), u, match[4])
      }
      for (const match of trimmed.matchAll(/(?<!!)\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)) {
        if (match[2] && isHttpUrl(match[2])) {
          addResult(citationLabel(match[1]?.replace(/^\^+/, ''), match[2]), match[2])
        }
      }
      if ((canonical === 'brave_answers' || canonical === 'brave_answer' || canonical === 'brave_summarizer') && !summary) {
        summary = trimmed.replace(/^\[\^[^\]]+\]:.*$/gm, '').replace(/\[\^[^\]]+\]/g, '').trim() || undefined
      }
      return results.length > 0 || Boolean(summary)
    }
    if (!isSearchRec(value)) return false
    if (
      (value['structuredContent'] !== undefined && walk(value['structuredContent'])) ||
      (Array.isArray(value['content']) && value['content'].map(walk).some(Boolean)) ||
      (value['json'] !== undefined && walk(value['json']))
    ) {
      return true
    }
    if (typeof value['text'] === 'string' && !value['url'] && !value['title'] && !value['question']) {
      return walk(value['text'])
    }
    if (isSearchRec(value['grounding']) || isSearchRec(value['sources'])) {
      const grounding = asSearchRec(value['grounding'])
      const sourcesMap = asSearchRec(value['sources'])
      const entries = [
        ...(Array.isArray(grounding['generic']) ? grounding['generic'] : []),
        ...(isSearchRec(grounding['poi']) ? [grounding['poi']] : []),
        ...(Array.isArray(grounding['map']) ? grounding['map'] : []),
      ].filter(isSearchRec)
      for (const entry of entries) {
        const u = pickHttpUrl(entry['url'])
        const meta = u ? asSearchRec(sourcesMap[u]) : {}
        const snippet = Array.isArray(entry['snippets']) ? trimStr(entry['snippets'][0]) : undefined
        if (snippet && !summary) summary = snippet
        if (u || trimStr(entry['title'])) {
          addResult(citationLabel(trimStr(entry['title']) ?? trimStr(entry['name']), u ?? '', trimStr(meta['hostname'])), u, snippet)
        }
      }
      for (const [u, meta] of Object.entries(sourcesMap)) {
        if (isHttpUrl(u)) addResult(citationLabel(isSearchRec(meta) ? trimStr(meta['title']) : undefined, u), u)
      }
      return true
    }
    let hit = false
    for (const key of ['items', 'results', 'organic', 'cities', 'regions', 'countries', 'neighborhoods', 'addresses', 'streets', 'sources', 'citations']) {
      if (Array.isArray(value[key])) {
        hit = true
        for (const entry of value[key]) walk(entry)
      }
    }
    for (const key of ['web', 'news', 'videos', 'discussions', 'faq', 'locations']) {
      const section = asSearchRec(value[key])
      if (Array.isArray(section['results'])) {
        hit = true
        for (const entry of section['results']) walk(entry)
      }
    }
    if (hit) return true
    if (typeof value['answer'] === 'string' && !value['url'] && !value['question']) {
      summary = summary ?? value['answer'].trim()
      return true
    }
    const img = pickHttpUrl(asSearchRec(value['properties'])['url'], value['thumbnail_url'], value['thumbnail'], value['image_url'], value['image'])
    const url = pickHttpUrl(value['url'], value['link'], value['origin_url'], value['provider_url'], asSearchRec(value['place'])['maps_url'])
    const itemTitle = trimStr(value['title']) ?? trimStr(value['name']) ?? trimStr(value['question'])
    if (img) addImage(img, itemTitle ?? url, url)
    if (url || itemTitle) {
      const label = url && canonical !== 'brave_image_search'
        ? citationLabel(itemTitle, url)
        : (itemTitle ?? citationLabel(undefined, url ?? ''))
      addResult(label, url, trimStr(value['description']) ?? trimStr(value['snippet']) ?? trimStr(value['answer']) ?? trimStr(value['address']))
      return true
    }
    return false
  }

  const structured = parseJsonValue(params.structuredContent) ?? params.structuredContent
  if (!(structured !== undefined && structured !== null && walk(structured))) {
    walk(params.output ?? params.outputPreview)
  }
  if (status === 'error' && !summary) {
    summary = typeof params.output === 'string' ? params.output : params.outputPreview
  }
  const countText = status === 'success'
    ? (results.length ? `${results.length} result${results.length === 1 ? '' : 's'}` : images.length ? `${images.length} image${images.length === 1 ? '' : 's'}` : undefined)
    : undefined

  return {
    title,
    description: [queries[0], countText].filter(Boolean).join(' · ') || undefined,
    status,
    queries,
    results,
    images,
    summary,
  }
}

const renderSearchPills = (items: SearchView['results']) => (
  <ChainOfThoughtSearchResults>
    {items.map((result, index) => (
      result.url ? (
        <a key={result.url} href={result.url} target="_blank" rel="noopener noreferrer" title={result.hint ?? result.url}>
          <ChainOfThoughtSearchResult>{result.label}</ChainOfThoughtSearchResult>
        </a>
      ) : (
        <ChainOfThoughtSearchResult key={`${result.label}-${index}`} title={result.hint}>
          {result.label}
        </ChainOfThoughtSearchResult>
      )
    ))}
  </ChainOfThoughtSearchResults>
)

const renderSearchImages = (items: SearchView['images']) =>
  items.map((img) => {
    const picture = (
      <img
        src={img.url}
        alt={img.caption ?? 'Search result'}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="max-h-48 max-w-full object-contain"
      />
    )
    return (
      <ChainOfThoughtImage key={img.url} caption={img.caption}>
        {img.originUrl ? (
          <a href={img.originUrl} target="_blank" rel="noopener noreferrer" className="block max-h-full max-w-full">
            {picture}
          </a>
        ) : picture}
      </ChainOfThoughtImage>
    )
  })

/** Interleaved reasoning + tool use from a chain tool's child agent, rendered with AI Elements components. */
function ThinkChain({ tool, steps, running }: { tool: ToolPart; steps: ThinkStep[]; running: boolean }) {
  const labels = CHAIN_LABELS[tool.name] ?? DEFAULT_CHAIN_LABEL
  const streaming = running && !tool.finished
  const input = tool.input as { thought?: unknown; tool?: unknown; task?: unknown; prompt?: unknown; request?: unknown } | undefined
  const thought = displayValue(
    tool.name === 'repair'
      ? input?.tool
      : input?.thought ?? input?.task ?? input?.prompt ?? input?.request,
  )
  const fixer = tool.name === 'repair'
  // The fixer's result is its report (`{json: {summary, status, ...}}`): its summary is the conclusion, never JSON.
  const conclusion = !tool.finished ? '' : fixer
    ? plainText(toolResultDisplay(tool.output).values.map((value) => (value as { summary?: unknown } | null)?.summary ?? value))
    : displayValue(Array.isArray(tool.output) ? (tool.output as { text?: unknown }[]).map((b) => b.text ?? '').join('') : tool.output)
  const failed = tool.status === 'error' || tool.status === 'failed'
  return <ChainOfThought className="my-3 space-y-2 text-xs" defaultOpen={streaming} isStreaming={streaming}>
    <ChainOfThoughtHeader>{streaming ? labels.streaming : failed ? `${labels.title} · failed` : labels.title}</ChainOfThoughtHeader>
    <ChainOfThoughtContent>
      {thought && <ChainOfThoughtStep label={labels.input} status="complete"><p className="whitespace-pre-wrap break-words text-xs text-ink-muted dark:text-ink-inverse-muted">{thought}</p></ChainOfThoughtStep>}
      {steps.map((step) => {
        if (step.kind === 'tool') {
          if (!fixer && isSearchToolCall(step.tool.name, step.tool.input)) {
            const sv = extractSearchView({
              name: step.tool.name,
              input: step.tool.input,
              output: step.tool.output,
              structuredContent: step.tool.structuredContent,
              finished: step.tool.finished,
              status: step.tool.status,
            })
            const stepRunning = sv.status === 'running' || sv.status === 'pending'
            return (
              <ChainOfThoughtStep key={step.key} icon={SearchIcon} label={sv.title} description={sv.description} status={stepRunning ? 'active' : 'complete'}>
                <Task defaultOpen={stepRunning || sv.images.length > 0}>
                  <TaskTrigger title={sv.title} description={sv.description} status={sv.status} />
                  <TaskContent>
                    {sv.queries.length > 0 && (
                      <ChainOfThoughtStep icon={SearchIcon} label="Queries" status={stepRunning && !sv.results.length ? 'active' : 'complete'}>
                        <ChainOfThoughtSearchResults>
                          {sv.queries.map((q) => <ChainOfThoughtSearchResult key={q}>{q}</ChainOfThoughtSearchResult>)}
                        </ChainOfThoughtSearchResults>
                      </ChainOfThoughtStep>
                    )}
                    {sv.results.length > 0 && (
                      <ChainOfThoughtStep icon={GlobeIcon} label={`Sources (${sv.results.length})`} status={stepRunning ? 'active' : 'complete'}>
                        {renderSearchPills(sv.results)}
                      </ChainOfThoughtStep>
                    )}
                    {sv.images.length > 0 && (
                      <ChainOfThoughtStep icon={ImageIcon} label={`Images (${sv.images.length})`} status={stepRunning ? 'active' : 'complete'}>
                        {renderSearchImages(sv.images)}
                      </ChainOfThoughtStep>
                    )}
                    {sv.summary && (
                      <ChainOfThoughtStep icon={SparklesIcon} label={sv.status === 'error' ? 'Error' : 'Summary'} status="complete">
                        <TaskItem>{sv.summary}</TaskItem>
                      </ChainOfThoughtStep>
                    )}
                  </TaskContent>
                </Task>
              </ChainOfThoughtStep>
            )
          }
          const stepFailed = step.tool.status === 'error' || step.tool.status === 'failed'
          const stepState = step.tool.finished ? (stepFailed ? 'output-error' : 'output-available') : (step.active || streaming ? 'input-available' : 'input-streaming')
          return (
            <ChainOfThoughtStep
              key={step.key}
              label={`Tool: ${step.tool.name}`}
              status={step.active ? 'active' : 'complete'}
            >
              <Tool>
                <ToolHeader type="dynamic-tool" toolName={step.tool.name} state={stepState} />
                {fixer
                  ? <ToolContent className="space-y-2 p-3 text-xs">
                    {plainText(step.tool.input) && <p className="whitespace-pre-wrap break-words font-mono text-ink-muted dark:text-ink-inverse-muted">{plainText(step.tool.input)}</p>}
                    {step.tool.finished && <p className={cn('whitespace-pre-wrap break-words font-mono', stepFailed && 'text-red-700 dark:text-red-300')}>{plainResult(step.tool.output) || (stepFailed ? 'Tool failed' : '(empty result)')}</p>}
                  </ToolContent>
                  : <ToolContent>
                    <ToolInput input={step.tool.input} />
                    {step.tool.finished && (
                      <ToolOutput
                        output={stepFailed ? null : (step.tool.output ?? '(empty result)')}
                        errorText={stepFailed ? (displayValue(step.tool.output) || 'Tool failed') : undefined}
                      />
                    )}
                  </ToolContent>}
              </Tool>
            </ChainOfThoughtStep>
          )
        }
        return (
          <ChainOfThoughtStep key={step.key} label={step.kind === 'reasoning' ? 'Thinking' : 'Reasoning'} status={step.active ? 'active' : 'complete'}>
            <p className="whitespace-pre-wrap break-words text-xs text-ink-muted dark:text-ink-inverse-muted">{step.text}</p>
          </ChainOfThoughtStep>
        )
      })}
      {tool.finished && <ChainOfThoughtStep label={failed ? 'Failed' : labels.output} status="complete">
        <p className="whitespace-pre-wrap break-words text-xs">{conclusion || '(no conclusion)'}</p>
      </ChainOfThoughtStep>}
    </ChainOfThoughtContent>
  </ChainOfThought>
}

function imageSearchFinalItemPresent(parts: PanelPart[]): boolean {
  return parts.some((p) => p.kind === 'native' && p.itemType === 'image_search_results' && (p as NativePart).item)
}

function webSearchFinalItemPresent(parts: PanelPart[]): boolean {
  return parts.some((p) => p.kind === 'native' && p.itemType === 'search_results' && (p as NativePart).item)
}

function xSearchFinalItemPresent(parts: PanelPart[]): boolean {
  return parts.some((p) => p.kind === 'native' && p.itemType === 'x_search_results' && (p as NativePart).item)
}

function PartView({ part, allParts, isUser, status, onUiAction, onSendMessage, superseded }: { part: PanelPart; allParts: PanelPart[]; isUser: boolean; status: RunStatus; onUiAction: UiActionHandler; onSendMessage?: ((text: string) => void) | undefined; superseded: boolean }) {
  const path = part.path.length ? part.path.map(displayValue).join(' / ') : ''
  if (part.kind === 'tool' && part.name === RENDER_UI_TOOL && part.finished) {
    // The agent built a view: render it (sandboxed iframe or the component kit) instead of its JSON result.
    const view = uiViewFromOutput(part.output)
    if (view) return <UiView view={view} superseded={superseded} onAction={(action, payload) => onUiAction(view.viewId, action, payload)} />
  }
  if (part.kind === 'tool') {
    const mcpApp = mcpAppFromToolPart(part)
    const handleMcpMessage = onSendMessage ?? ((text: string) => onUiAction(mcpApp?.toolName ?? part.name, 'message', { text }))
    if (isSearchToolCall(part.name, part.input)) {
      const sv = extractSearchView({
        name: part.name,
        input: part.input,
        output: part.output,
        structuredContent: part.structuredContent,
        finished: part.finished,
        status: part.status,
      })
      const running = sv.status === 'running' || sv.status === 'pending'
      return <>
        {mcpApp && <McpAppView app={mcpApp} part={part} onSendMessage={handleMcpMessage} />}
        <Task className="my-3" defaultOpen={running || sv.images.length > 0}>
          <TaskTrigger title={path ? `${sv.title} · ${path}` : sv.title} description={sv.description} status={sv.status} />
          <TaskContent>
            {sv.queries.length > 0 && (
              <ChainOfThoughtStep icon={SearchIcon} label="Queries" status={running && !sv.results.length ? 'active' : 'complete'}>
                <ChainOfThoughtSearchResults>
                  {sv.queries.map((q) => <ChainOfThoughtSearchResult key={q}>{q}</ChainOfThoughtSearchResult>)}
                </ChainOfThoughtSearchResults>
              </ChainOfThoughtStep>
            )}
            {sv.results.length > 0 && (
              <ChainOfThoughtStep icon={GlobeIcon} label={`Sources (${sv.results.length})`} status={running ? 'active' : 'complete'}>
                {renderSearchPills(sv.results)}
              </ChainOfThoughtStep>
            )}
            {sv.images.length > 0 && (
              <ChainOfThoughtStep icon={ImageIcon} label={`Images (${sv.images.length})`} status={running ? 'active' : 'complete'}>
                {renderSearchImages(sv.images)}
              </ChainOfThoughtStep>
            )}
            {sv.summary && (
              <ChainOfThoughtStep icon={SparklesIcon} label={sv.status === 'error' ? 'Error' : 'Summary'} status="complete">
                <TaskItem>{sv.summary}</TaskItem>
              </ChainOfThoughtStep>
            )}
          </TaskContent>
        </Task>
      </>
    }
    const failed = part.status === 'error' || part.status === 'failed'
    const toolState = part.finished ? failed ? 'output-error' : 'output-available' : status === 'running' ? 'input-available' : 'input-streaming'
    return <>
      {mcpApp && <McpAppView app={mcpApp} part={part} onSendMessage={handleMcpMessage} />}
      <Tool className="my-3 overflow-hidden border-surface-200 dark:border-surface-700">
        <ToolHeader type="dynamic-tool" toolName={part.name} title={repairToolTitle(part) ?? part.name} state={toolState} />
        {!part.finished && status !== 'running' && <p className="px-3 pb-2 text-xs text-ink-muted dark:text-ink-inverse-muted">{status === 'interrupted' || status === 'checkpointed' ? 'Paused' : 'No result received'} </p>}
        {path && <p className="px-3 pb-2 text-[10px] text-ink-muted dark:text-ink-inverse-muted break-words">Node · {path}</p>}
        <ToolContent>
          <ToolInput input={part.input} />
          {part.progress.length > 0 && <div className="max-h-48 overflow-auto"><h4 className="text-xs font-medium mb-2">Progress</h4><pre className="whitespace-pre-wrap break-words text-xs">{part.progress.join('\n')}</pre></div>}
          {part.finished && <ToolOutput output={part.output ?? '(empty result)'} errorText={failed ? displayValue(part.output) || 'Tool failed' : undefined} />}
        </ToolContent>
      </Tool>
    </>
  }
  if (part.kind === 'native') {
    const streaming = status === 'running'
    if (!streaming && (part.itemType === 'response.reasoning.image_search_queries' || part.itemType === 'response.reasoning.image_search_results') && imageSearchFinalItemPresent(allParts)) {
      return null
    }
    if (!streaming && part.itemType === 'response.reasoning.search_web' && webSearchFinalItemPresent(allParts)) {
      return null
    }
    if (!streaming && part.itemType === 'response.reasoning.x_search' && xSearchFinalItemPresent(allParts)) {
      return null
    }
    return <NativeToolCard part={part} path={path} streaming={streaming} />
  }
  if (part.kind === 'chain_of_thought') {
    const streaming = status === 'running'
    const steps = part.serverToolCalls.map((call: ServerToolCall) => {
      const canonical = call.name.trim().toLowerCase()
      const args = parseJsonValue(call.arguments)
      const pills: string[] = []
      const imgs: SearchView['images'] = []
      const addPill = (s?: string) => {
        if (s && !pills.includes(s)) pills.push(s)
      }
      if (isSearchRec(args)) {
        for (const key of ['query', 'q', 'queries', 'keywords', 'collection_id', 'collection_ids']) {
          const vals = Array.isArray(args[key]) ? args[key] : [args[key]]
          for (const val of vals) addPill(trimStr(val))
        }
        for (const key of ['username', 'handle', 'user', 'usernames', 'handles']) {
          const vals = Array.isArray(args[key]) ? args[key] : [args[key]]
          for (const val of vals) {
            const s = trimStr(val)
            if (s) addPill(s.startsWith('@') ? s : `@${s}`)
          }
        }
        for (const key of ['thread_id', 'post_id', 'tweet_id']) {
          const s = trimStr(args[key])
          if (s) addPill(`#${s}`)
        }
        for (const key of ['image_url', 'image', 'url', 'urls']) {
          const vals = Array.isArray(args[key]) ? args[key] : [args[key]]
          for (const val of vals) {
            const s = trimStr(val)
            if (!s) continue
            if ((key.startsWith('image') || canonical === 'view_image') && isHttpUrl(s)) imgs.push({ url: s })
            addPill(isHttpUrl(s) ? citationLabel(undefined, s) : s)
          }
        }
      } else if (call.arguments.trim() && call.arguments.trim() !== '{}') {
        addPill(call.arguments.trim())
      }
      return {
        id: call.id,
        label: XAI_STEPS[canonical] ?? call.name.replace(/_/g, ' '),
        pills,
        imgs,
        desc: isSearchRec(args) ? (trimStr(args['instructions']) ?? trimStr(args['prompt'])) : undefined,
      }
    })
    const seen = new Set<string>()
    const cites: SearchView['results'] = []
    for (const cit of part.citations) {
      const url = cit.location.web.url
      if (url && !seen.has(url)) {
        seen.add(url)
        cites.push({ label: citationLabel(cit.title, url, cit.location.web.domain), url })
      }
    }
    const desc = [
      steps.length ? `${steps.length} step${steps.length === 1 ? '' : 's'}` : '',
      cites.length ? `${cites.length} source${cites.length === 1 ? '' : 's'}` : '',
    ].filter(Boolean).join(' · ') || undefined
    return (
      <Task className="my-3" defaultOpen={streaming || steps.some((s) => s.imgs.length > 0)}>
        <TaskTrigger title={steps.length ? 'Research & Grounding' : 'Grounded Sources'} description={desc} status={streaming ? 'running' : 'success'} />
        <TaskContent>
          {steps.map((s) => (
            <ChainOfThoughtStep key={s.id} icon={SearchIcon} label={s.label} description={s.desc} status="complete">
              {s.pills.length > 0 && (
                <ChainOfThoughtSearchResults>
                  {s.pills.map((p) => <ChainOfThoughtSearchResult key={p}>{p}</ChainOfThoughtSearchResult>)}
                </ChainOfThoughtSearchResults>
              )}
              {s.imgs.length > 0 && renderSearchImages(s.imgs)}
            </ChainOfThoughtStep>
          ))}
          {cites.length > 0 && (
            <ChainOfThoughtStep icon={GlobeIcon} label={`Sources (${cites.length})`} status={streaming ? 'active' : 'complete'}>
              {renderSearchPills(cites)}
            </ChainOfThoughtStep>
          )}
        </TaskContent>
      </Task>
    )
  }
  if (part.kind === 'retry') return <div className="my-3 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20 p-2 text-xs"><p className="font-medium">{part.text}</p></div>
  if (part.discarded) return <details className="my-2 text-xs text-ink-muted dark:text-ink-inverse-muted"><summary className="cursor-pointer">Discarded attempt · {part.kind === 'reasoning' ? 'reasoning' : 'draft'}</summary><pre className="mt-2 whitespace-pre-wrap break-words opacity-60">{part.text}</pre></details>
  if (part.kind === 'reasoning') return <ReasoningChain text={part.text} path={path} streaming={status === 'running'} />
  if (part.kind === 'activity' && part.node?.phase === 'start') return <SteerTarget agent={part.node.id}><details className="my-2 text-xs"><summary className="cursor-pointer truncate">{part.text.split('\n')[0] || 'Activity'}{path ? ` · ${path}` : ''}</summary><pre className="mt-2 max-h-52 overflow-auto whitespace-pre-wrap break-words">{part.text}</pre></details></SteerTarget>
  if (part.kind === 'activity') return <details className="my-2 text-xs"><summary className="cursor-pointer truncate">{part.text.split('\n')[0] || 'Activity'}{path ? ` · ${path}` : ''}</summary><pre className="mt-2 max-h-52 overflow-auto whitespace-pre-wrap break-words">{part.text}</pre></details>
  if (isUser) {
    const article = parseArticle(part.text)
    return article ? <ArticleAttachmentCard article={article} /> : <p className="text-body-sm leading-relaxed whitespace-pre-wrap">{part.text}</p>
  }
  return <div className="my-2">{path && <p className="text-[10px] text-ink-muted dark:text-ink-inverse-muted">Node · {path}</p>}<MessageResponse>{part.text}</MessageResponse></div>
}

const NATIVE_LABELS: Record<string, string> = {
  search_results: 'Web search', x_search_results: 'X search', people_search_results: 'People search', finance_results: 'Finance search',
  fetch_url_results: 'Fetched page', sandbox_results: 'Sandbox', sandbox_write_file: 'Sandbox · wrote file',
  sandbox_read_file: 'Sandbox · read file', sandbox_edit_file: 'Sandbox · edited file', sandbox_apply_patch: 'Sandbox · patch',
  sandbox_glob: 'Sandbox · glob', sandbox_grep: 'Sandbox · grep', share_file: 'File', mcp_call: 'MCP call',
  mcp_list_tools: 'MCP tools', skill_loaded: 'Skill loaded', advisor_result: 'Advisor',
  'response.reasoning.search_web': 'Searching the web', 'response.reasoning.x_search': 'Searching X', 'response.reasoning.fetch_url': 'Fetching pages',
  'response.reasoning.sandbox': 'Running code', 'response.reasoning.people_search': 'Searching people',
  'response.reasoning.finance_search': 'Searching finance data', 'response.skill.loaded': 'Loading skill',
  image_search_results: 'Image search',
  'response.reasoning.image_search_queries': 'Searching for images',
  'response.reasoning.image_search_results': 'Image search results',
}

const str = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined)
const list = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === 'object') : [])

/** Native provider server-side tool card: web/X/image search results, fetched pages, sandbox runs, files. */
export function NativeToolCard({ part, path, streaming = false }: { part: NativePart; path: string; streaming?: boolean }) {
  if (part.itemType in SEARCH_NATIVE) {
    const queries: string[] = []
    const sources: unknown[] = []
    const scan = (rec: unknown) => {
      if (!isSearchRec(rec)) return
      for (const key of ['query', 'q', 'pattern', 'queries']) {
        const vals = Array.isArray(rec[key]) ? rec[key] : [rec[key]]
        for (const q of vals) {
          const s = trimStr(q)
          if (s && !queries.includes(s)) queries.push(s)
        }
      }
      for (const key of ['sources', 'results', 'citations', 'items']) {
        if (Array.isArray(rec[key])) sources.push(...rec[key])
      }
      if (Array.isArray(rec['urls'])) {
        for (const u of rec['urls']) {
          if (isHttpUrl(u)) sources.push({ url: u })
        }
      }
      scan(rec['action'])
      scan(rec['item'])
    }
    scan(part.item)
    for (const step of part.steps) scan(step)
    const itemStatus = trimStr(part.item?.['status'])?.toLowerCase()
    const itemError = trimStr(part.item?.['error'])
    const nativeStatus =
      itemStatus === 'failed' || itemStatus === 'error' || itemStatus === 'timed_out' || Boolean(itemError)
        ? 'error'
        : itemStatus === 'in_progress' || itemStatus === 'searching' || (streaming && (!part.item || part.itemType.startsWith('response.reasoning.')))
          ? 'running'
          : 'success'
    const sv = extractSearchView({
      name: part.itemType,
      input: { queries },
      output: itemError ? itemError : { results: sources },
      finished: nativeStatus !== 'running',
      status: nativeStatus,
    })
    const running = sv.status === 'running'
    return (
      <Task className="my-3" defaultOpen={running || sv.images.length > 0}>
        <TaskTrigger title={path ? `${sv.title} · ${path}` : sv.title} description={sv.description} status={sv.status} />
        <TaskContent>
          {sv.queries.length > 0 && (
            <ChainOfThoughtStep icon={SearchIcon} label="Queries" status={running && !sv.results.length ? 'active' : 'complete'}>
              <ChainOfThoughtSearchResults>
                {sv.queries.map((q) => <ChainOfThoughtSearchResult key={q}>{q}</ChainOfThoughtSearchResult>)}
              </ChainOfThoughtSearchResults>
            </ChainOfThoughtStep>
          )}
          {sv.results.length > 0 && (
            <ChainOfThoughtStep icon={GlobeIcon} label={`Sources (${sv.results.length})`} status={running ? 'active' : 'complete'}>
              {renderSearchPills(sv.results)}
            </ChainOfThoughtStep>
          )}
          {sv.images.length > 0 && (
            <ChainOfThoughtStep icon={ImageIcon} label={`Images (${sv.images.length})`} status={running ? 'active' : 'complete'}>
              {renderSearchImages(sv.images)}
            </ChainOfThoughtStep>
          )}
          {sv.summary && (
            <ChainOfThoughtStep icon={SparklesIcon} label={sv.status === 'error' ? 'Error' : 'Summary'} status="complete">
              <TaskItem>{sv.summary}</TaskItem>
            </ChainOfThoughtStep>
          )}
        </TaskContent>
      </Task>
    )
  }
  const label = NATIVE_LABELS[part.itemType] ?? part.itemType.replace(/^response\./, '').replace(/[._]/g, ' ')
  const item = part.item
  const status = str(item?.["status"])
  const failed = status === 'failed' || status === 'timed_out'
  return <Tool className="my-3 overflow-hidden border-surface-200 dark:border-surface-700">
    <ToolHeader type="dynamic-tool" toolName={label} title={label} state={item ? (failed ? 'output-error' : 'output-available') : 'input-available'} />
    {path && <p className="px-3 pb-2 text-[10px] text-ink-muted dark:text-ink-inverse-muted break-words">Node · {path}</p>}
    <ToolContent>
      {!item && <ul className="px-3 pb-2 text-xs space-y-1">{part.steps.map((step, i) => {
        const queries = list(step["queries"]).length ? (step["queries"] as string[]) : Array.isArray(step["queries"]) ? step["queries"] as string[] : []
        const urls = Array.isArray(step["urls"]) ? step["urls"] as string[] : []
        return <li key={i} className="truncate">{queries.length ? queries.join(' · ') : urls.length ? urls.join(' · ') : str(step["name"]) ?? displayValue(step)}</li>
      })}</ul>}
      {item?.["type"] === 'sandbox_results' && <div className="px-3 pb-3 text-xs space-y-2">
        <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded bg-surface-100 dark:bg-surface-850 p-2">{str(item["code"])}</pre>
        {list(item["results"]).map((run, i) => <div key={i}>
          <p className="text-[10px] text-ink-muted dark:text-ink-inverse-muted">exit {String(run["exit_code"])} · {String(run["duration_ms"])} ms · {str(run["status"])}</p>
          {str(run["stdout"]) && <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words">{str(run["stdout"])}</pre>}
          {str(run["stderr"]) && <pre className="max-h-32 overflow-auto whitespace-pre-wrap break-words text-red-600 dark:text-red-400">{str(run["stderr"])}</pre>}
        </div>)}
      </div>}
      {(item?.["type"] === 'search_results' || item?.["type"] === 'people_search_results' || item?.["type"] === 'finance_results') && <ol className="px-3 pb-3 text-xs space-y-1 list-decimal list-inside">
        {list(item["results"]).map((r, i) => <li key={i} className="truncate">{str(r["url"]) ? <a href={str(r["url"])} target="_blank" rel="noreferrer" className="underline">{str(r["title"]) ?? str(r["url"])}</a> : str(r["title"]) ?? displayValue(r)}{str(r["snippet"]) ? <span className="text-ink-muted dark:text-ink-inverse-muted"> — {str(r["snippet"])?.slice(0, 140)}</span> : null}</li>)}
      </ol>}
      {item?.["type"] === 'fetch_url_results' && <ul className="px-3 pb-3 text-xs space-y-1">{list(item["results"]).map((r, i) => <li key={i} className="truncate"><a href={str(r["url"])} target="_blank" rel="noreferrer" className="underline">{str(r["title"]) ?? str(r["url"])}</a></li>)}</ul>}
      {item?.["type"] === 'share_file' && <p className="px-3 pb-3 text-xs">{str(item["url"]) ? <a href={str(item["url"])} target="_blank" rel="noreferrer" className="underline">{str(item["filename"]) ?? 'Download file'}</a> : str(item["filename"]) ?? 'File'}{typeof item["bytes"] === 'number' ? <span className="text-ink-muted dark:text-ink-inverse-muted"> · {item["bytes"]} bytes</span> : null}</p>}
      {item && !['sandbox_results', 'search_results', 'people_search_results', 'finance_results', 'fetch_url_results', 'share_file'].includes(str(item["type"]) ?? '') && <ToolOutput output={item} errorText={failed ? status : undefined} />}
    </ToolContent>
  </Tool>
}

/** Split streamed reasoning into steps. Providers (Gemini, xAI) emit summaries as
 *  `**Heading**\n\nbody` blocks; anything unstructured becomes one step. */
function reasoningSteps(text: string): { label: string; body: string }[] {
  const steps: { label: string; body: string }[] = []
  const pattern = /\*\*([^*\n]+)\*\*\s*/g
  let match: RegExpExecArray | null
  let cursor = 0
  let label = ''
  while ((match = pattern.exec(text)) !== null) {
    const body = text.slice(cursor, match.index).trim()
    if (label || body) steps.push({ label: label || 'Thinking', body })
    label = (match[1] ?? '').trim()
    cursor = pattern.lastIndex
  }
  const tail = text.slice(cursor).trim()
  if (label || tail) steps.push({ label: label || 'Thinking', body: tail })
  return steps
}

function ReasoningChain({ text, path, streaming }: { text: string; path: string; streaming: boolean }) {
  const steps = useMemo(() => reasoningSteps(text), [text])
  if (!steps.length) return null
  return <ChainOfThought className="my-3 space-y-2 text-xs" defaultOpen={streaming} isStreaming={streaming}>
    <ChainOfThoughtHeader>{streaming ? 'Thinking…' : 'Chain of Thought'}{path ? ` · ${path}` : ''}</ChainOfThoughtHeader>
    <ChainOfThoughtContent>
      {steps.map((step, index) => <ChainOfThoughtStep key={`${index}-${step.label}`} label={step.label}
        status={streaming && index === steps.length - 1 ? 'active' : 'complete'}>
        {step.body && <p className="whitespace-pre-wrap break-words text-xs text-ink-muted dark:text-ink-inverse-muted">{step.body}</p>}
      </ChainOfThoughtStep>)}
    </ChainOfThoughtContent>
  </ChainOfThought>
}
