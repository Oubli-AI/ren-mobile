import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useConversation, useConversationClientTool, type ClientTools } from '@elevenlabs/react'
import { Confirmation, ConfirmationAction, ConfirmationActions, ConfirmationRequest, ConfirmationTitle } from '@/components/ai-elements/confirmation'
import { buildSearchRonUrl, looksLikeUrl } from '@/components/chrome/UrlBar'
import { toNavigableUrl } from '@/lib/navigable-url'
import { useVoiceAwake } from '@/lib/voice-awake'
import { useSearchStore } from '@/stores/searchStore'
import type { PanelMessage, ToolPart } from '@/lib/panel-stream'
import { AGENT_IDS, approvalResult, BROWSER_TOOLS, ELEVENLABS_MODEL, ELEVENLABS_PROVIDER, sessionVariables } from '@/lib/elevenlabs-agents'
import { useElevenLabsStore } from '@/stores/elevenLabsStore'
import { ModelPicker } from './ModelPicker'
import { VoiceScreen } from './VoiceScreen'

interface Approval { id: string; action: string; details: string }

function message(role: PanelMessage['role'], text: string): PanelMessage {
  return { id: `elevenlabs-${crypto.randomUUID()}`, role, parts: [{ kind: 'text', key: crypto.randomUUID(), path: [], text }] }
}

/** A client tool call as a tool card in the conversation, as the panel shows every other provider's tools. */
function toolMessage(part: ToolPart): PanelMessage {
  return { id: `elevenlabs-tool-${part.id}`, role: 'assistant', parts: [part] }
}

const words = (value: unknown) => typeof value === 'string' ? value : value === undefined ? '' : JSON.stringify(value)

/** The address a browser tool opens: a URL as the address bar takes it, anything else as a search at the user's level. */
function address(parameters: Record<string, unknown>): Record<string, unknown> {
  const url = typeof parameters['url'] === 'string' ? parameters['url'].trim() : ''
  if (!url) return parameters
  return { ...parameters, url: looksLikeUrl(url) ? toNavigableUrl(url) : buildSearchRonUrl(url, useSearchStore.getState().level) }
}

/**
 * The owner's ElevenLabs agents in the agent panel, through ElevenLabs' own SDK and nothing between: typing talks to
 * the text agent (a text-only session, opened by the first message), the voice view to the voice agent, each on the
 * models the person picked for it (`elevenLabsStore`). The desktop
 * answers the client tools it can: the 12 `browser_*` tools on this window's tabs, and `request_approval` as a card. The
 * phone's tools stay unregistered, so the SDK tells the agent they aren't
 * defined here. `tools` adds a page's own client tools for the conversation's `sessionId` (Build's project files).
 * Must be used inside a `ConversationProvider`.
 */
export function useElevenLabsAgents(
  userId: string,
  tools?: (sessionId: string) => Record<string, (parameters: Record<string, unknown>) => Promise<string>>,
  contextualUpdate?: string | (() => string | undefined),
) {
  const [sessionId, setSessionId] = useState(() => crypto.randomUUID())
  const [messages, setMessages] = useState<PanelMessage[]>([])
  const [error, setError] = useState('')
  const [approval, setApproval] = useState<Approval | null>(null)
  const [running, setRunning] = useState<ReadonlySet<string>>(new Set())
  const [voice, setVoice] = useState(false)
  // A start first waits for what opens it. `starts` counts them, so one still waiting ends with its conversation.
  const [opening, setOpening] = useState(false)
  const starts = useRef(0)
  const spoken = useRef(false)
  const queued = useRef<string[]>([])
  const answer = useRef<((approved: boolean) => void) | null>(null)
  const add = useCallback((role: PanelMessage['role'], text: string) => {
    if (text.trim()) setMessages((list) => [...list, message(role, text)])
  }, [])
  const decide = useCallback((approved: boolean) => {
    answer.current?.(approved)
    answer.current = null
    setApproval(null)
  }, [])
  const sendRef = useRef<(text: string) => void>(() => {})
  const sendContextRef = useRef<(text: string) => void>(() => {})
  const contextualRef = useRef(contextualUpdate)
  contextualRef.current = contextualUpdate
  const conversation = useConversation({
    onConnect: () => {
      const ctx = typeof contextualRef.current === 'function' ? contextualRef.current() : contextualRef.current
      if (ctx?.trim()) sendContextRef.current(ctx.trim())
      for (const text of queued.current.splice(0)) sendRef.current(text)
    },
    // A typed message shows when it is sent; a spoken one when the agent hears it.
    onMessage: ({ message: text, role }) => { if (role === 'agent') add('assistant', text); else if (spoken.current) add('user', text) },
    onAgentToolRequest: ({ tool_call_id }) => setRunning((current) => new Set(current).add(tool_call_id)),
    onAgentToolResponse: ({ tool_call_id }) => setRunning((current) => { const next = new Set(current); next.delete(tool_call_id); return next }),
    onError: (text) => setError(text),
    onDisconnect: (details) => {
      setRunning(new Set())
      decide(false)
      if (details.reason === 'error') setError(`ElevenLabs ended the conversation: ${details.message}`)
    },
  })
  sendRef.current = conversation.sendUserMessage
  sendContextRef.current = conversation.sendContextualUpdate
  const { status, isSpeaking, isMuted, setMuted, startSession, endSession, sendContextualUpdate, getInputVolume, getOutputVolume } = conversation

  const shown = useCallback(
    (name: string, call: (parameters: Record<string, unknown>) => Promise<string>) => async (parameters: Record<string, unknown>) => {
      const part: ToolPart = { kind: 'tool', key: crypto.randomUUID(), id: crypto.randomUUID(), name, path: [], input: parameters, progress: [], finished: false }
      const settle = (done: Partial<ToolPart>) => setMessages((list) => list.map((item) => item.id === toolMessage(part).id ? toolMessage({ ...part, ...done, finished: true }) : item))
      setMessages((list) => [...list, toolMessage(part)])
      try {
        const output = await call(parameters)
        settle({ status: 'success', output })
        return output
      } catch (failure) {
        settle({ status: 'error', output: failure instanceof Error ? failure.message : String(failure) })
        throw failure
      }
    },
    [],
  )

  const runBrowser = useCallback((name: string) => shown(name, (parameters) => {
    const browser = window.electron?.agentBrowser
    if (!browser) throw new Error("Oubli's browser isn't available here.")
    return browser.run(name, address(parameters))
  }), [shown])

  // Register every built-in desktop client tool natively with @elevenlabs/react's registry.
  for (const name of BROWSER_TOOLS) {
    // eslint-disable-next-line react-hooks/rules-of-hooks -- BROWSER_TOOLS is a static 12-item constant tuple
    useConversationClientTool(name, runBrowser(name))
  }
  useConversationClientTool('request_approval', (parameters: Record<string, unknown>) => new Promise<string>((resolve) => {
    answer.current?.(false)
    answer.current = (approved) => resolve(approvalResult(approved))
    setApproval({ id: crypto.randomUUID(), action: words(parameters['action_type']), details: words(parameters['details']) })
  }))

  const start = useCallback((isVoice: boolean) => {
    setError('')
    setVoice(isVoice)
    spoken.current = isVoice
    const extraEntries = Object.entries(tools?.(sessionId) ?? {}).map(([name, call]) => [name, shown(name, call)] as const)
    const clientTools: ClientTools | undefined = extraEntries.length ? Object.fromEntries(extraEntries) : undefined
    const kind = isVoice ? 'voice' : 'text'
    const started = ++starts.current
    setOpening(true)
    void useElevenLabsStore.getState().session(kind, userId).then((own) => {
      if (started !== starts.current) return
      startSession({
        ...(own ?? { agentId: AGENT_IDS[kind] }), textOnly: !isVoice, userId, dynamicVariables: sessionVariables(userId),
        ...(clientTools ? { clientTools } : {}), stripAudioTags: true,
      })
    }).catch((failure: unknown) => {
      if (started === starts.current) setError(failure instanceof Error ? failure.message : String(failure))
    }).finally(() => {
      if (started === starts.current) setOpening(false)
    })
  }, [startSession, userId, tools, sessionId, shown])

  /** Sends a typed message to the active ElevenLabs session (voice or text), opening a text session when none is open. */
  const send = useCallback((text: string) => {
    add('user', text)
    if (status === 'connected') { sendRef.current(text); return }
    queued.current.push(text)
    if (opening || status === 'connecting') return
    start(false)
  }, [add, opening, status, start])

  const end = useCallback(() => {
    queued.current = []
    starts.current += 1
    setOpening(false)
    endSession()
  }, [endSession])
  /** A new chat: the session ends and the conversation clears. */
  const reset = useCallback(() => {
    end()
    setSessionId(crypto.randomUUID())
    setMessages([])
    setError('')
  }, [end])
  useEffect(() => () => { starts.current += 1; endSession() }, [endSession])
  useVoiceAwake(voice && (opening || status === 'connected' || status === 'connecting'))

  const speaking = voice && status === 'connected' && isSpeaking

  /** How loud whoever is talking is: the agent while it speaks, else the microphone (ElevenLabs' own meters). */
  const level = useCallback(() => isSpeaking ? getOutputVolume() : getInputVolume(), [isSpeaking, getInputVolume, getOutputVolume])

  return { sessionId, messages, status: opening ? 'connecting' as const : status, error, voice, approval, decide, send, sendContextualUpdate, start, end, reset, speaking, working: running.size > 0, muted: isMuted, setMuted, level }
}

export type ElevenLabsAgents = ReturnType<typeof useElevenLabsAgents>

/** `request_approval` as a card: what the agent wants to do, with Approve and Deny. */
export function ElevenLabsApproval({ agents }: { agents: ElevenLabsAgents }) {
  if (!agents.approval) return null
  return (
    <Confirmation
      approval={{ id: 'elevenlabs-approval' }}
      state="approval-requested"
      role="alertdialog"
      aria-label="Oubli needs your OK"
      className="mx-4 mt-3 text-xs"
    >
      <ConfirmationRequest>
        <ConfirmationTitle className="block">
          <p className="font-semibold text-ink dark:text-ink-inverse">
            Oubli needs your OK{agents.approval.action ? `: ${agents.approval.action.replaceAll('_', ' ')}` : ''}
          </p>
          {agents.approval.details && (
            <p className="mt-1 whitespace-pre-wrap break-words text-ink-secondary dark:text-ink-inverse-secondary">
              {agents.approval.details}
            </p>
          )}
        </ConfirmationTitle>
      </ConfirmationRequest>
      <ConfirmationActions>
        <ConfirmationAction variant="outline" onClick={() => agents.decide(false)}>Deny</ConfirmationAction>
        <ConfirmationAction onClick={() => agents.decide(true)}>Approve</ConfirmationAction>
      </ConfirmationActions>
    </Confirmation>
  )
}

/** The text of a message, as the voice screen shows it. */
const said = (message: PanelMessage) => message.parts.flatMap((part) => part.kind === 'text' ? [part.text] : []).join(' ').trim()

/**
 * The voice view for the ElevenLabs voice agent: Oubli's voice screen, with `tools` (its tool cards) in the drawer, whose
 * Voice tile opens the model picker on what the agent talks with. A pick counts from the next conversation.
 */
export function ElevenLabsVoice({ agents, tools }: { agents: ElevenLabsAgents; tools: ReactNode }) {
  const [picking, setPicking] = useState(false)
  const live = agents.voice && (agents.status === 'connected' || agents.status === 'connecting')
  const connected = live && agents.status === 'connected'
  const offline = !live && Boolean(agents.error)
  const spoken = agents.messages.flatMap((message) => {
    const text = said(message)
    return text ? [{ id: message.id, who: message.role === 'user' ? 'you' as const : 'oubli' as const, text }] : []
  })
  const approval = agents.approval
  const screen = offline ? { look: 'asleep' as const, word: 'No connection', mic: 'off' as const }
    : !live ? { look: 'idle' as const, word: 'Tap to talk', mic: 'ready' as const }
    : !connected ? { look: 'thinking' as const, word: 'Connecting', mic: 'ready' as const }
    : approval ? { look: 'listening' as const, word: 'Tap to approve', mic: 'quiet' as const }
    : agents.speaking ? { look: 'speaking' as const, word: 'Speaking', mic: 'stop' as const }
    : agents.working ? { look: 'thinking' as const, word: 'Thinking', mic: 'stop' as const }
    : agents.muted ? { look: 'asleep' as const, word: 'Muted', mic: 'off' as const }
    : { look: 'listening' as const, word: 'Listening', mic: 'on' as const }
  const none = { label: '', disabled: true, onClick: () => {} }
  return <div className="flex min-h-0 w-full flex-1">
    <VoiceScreen {...screen}
      onMic={() => !live ? agents.start(true) : connected && screen.mic !== 'stop' && screen.mic !== 'quiet' ? agents.setMuted(!agents.muted) : undefined}
      end={{ label: 'End', disabled: !live, onClick: agents.end }}
      said={spoken.at(-1) ?? null} lines={spoken} level={connected ? agents.level : undefined}
      card={approval ? {
        id: approval.id, action: approval.action ? approval.action.charAt(0).toUpperCase() + approval.action.slice(1).replaceAll('_', ' ') : 'Oubli needs your OK',
        details: approval.details, done: { yes: 'Approved', no: 'Not approved' }, decide: agents.decide,
      } : null}
      aside={screen.word === 'Muted' ? 'Tap the microphone when you want me.' : offline ? agents.error : undefined}
      offer={offline ? { label: 'Try again', onClick: () => agents.start(true) } : null}
      tools={{ screen: none, camera: none, page: none, voice: { label: 'Voice', disabled: live, onClick: () => setPicking(true) } }}
      onSend={connected ? (text) => { agents.send(text); return true } : undefined}
      more={<div className="dark flex flex-col gap-3 text-ink-inverse">{tools}</div>} />
    <ModelPicker voice open={picking} onOpenChange={setPicking} value={ELEVENLABS_MODEL} provider={ELEVENLABS_PROVIDER}
      providers={{ [ELEVENLABS_PROVIDER]: true }} onChange={() => {}} />
  </div>
}
