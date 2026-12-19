import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useConversation, useConversationClientTool, type ClientTools } from '@elevenlabs/react'
import { PhoneIcon, PhoneOffIcon } from 'lucide-react'
import { Matrix, chevronLeft, chevronRight, digits, loader, pulse, snake, wave, type Frame } from '@/elevenlabs/components/ui/matrix'
import { Confirmation, ConfirmationAction, ConfirmationActions, ConfirmationRequest, ConfirmationTitle } from '@/components/ai-elements/confirmation'
import { buildSearchRonUrl, looksLikeUrl } from '@/components/chrome/UrlBar'
import { toNavigableUrl } from '@/lib/navigable-url'
import { useVoiceAwake } from '@/lib/voice-awake'
import { useSearchStore } from '@/stores/searchStore'
import type { PanelMessage, ToolPart } from '@/lib/panel-stream'
import {
  approvalResult, BROWSER_TOOLS, chosenMatrix, followVoice, frequencyLevels, MATRIX_BANDS, sessionVariables, TEXT_AGENT_ID, VOICE_AGENT_ID,
  type MatrixShow,
} from '@/lib/elevenlabs-agents'
import { cn } from '@/utils/cn'
import './elevenlabs-matrix.css'

/** How often the Matrix reads the agent's audio while it speaks, as ElevenLabs UI's `useMultibandVolume` does. */
const LEVELS_MS = 32

interface Approval { action: string; details: string }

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
 * the text agent (a text-only session, opened by the first message), the voice view to the voice agent. The desktop
 * answers the client tools it can: the 12 `browser_*` tools on this window's tabs, `request_approval` as a card, and
 * `matrix_show` for the voice agent. The phone's tools stay unregistered, so the SDK tells the agent they aren't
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
  const [chosen, setChosen] = useState<MatrixShow | null>(null)
  const [levels, setLevels] = useState<number[]>(() => Array.from({ length: MATRIX_BANDS }, () => 0))
  const [voice, setVoice] = useState(false)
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
      setChosen(null)
      decide(false)
      if (details.reason === 'error') setError(`ElevenLabs ended the conversation: ${details.message}`)
    },
  })
  sendRef.current = conversation.sendUserMessage
  sendContextRef.current = conversation.sendContextualUpdate
  const { status, isSpeaking, getOutputByteFrequencyData, startSession, endSession, sendContextualUpdate } = conversation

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
    setApproval({ action: words(parameters['action_type']), details: words(parameters['details']) })
  }))
  useConversationClientTool('matrix_show', (parameters: Record<string, unknown>) => {
    if (!spoken.current) throw new Error('matrix_show is only available in voice sessions.')
    const result = chosenMatrix(parameters)
    if ('error' in result) throw new Error(result.error)
    setChosen(result.show)
    return 'Shown.'
  })

  const start = useCallback((isVoice: boolean) => {
    setError('')
    setVoice(isVoice)
    spoken.current = isVoice
    const extraEntries = Object.entries(tools?.(sessionId) ?? {}).map(([name, call]) => [name, shown(name, call)] as const)
    const clientTools: ClientTools | undefined = extraEntries.length ? Object.fromEntries(extraEntries) : undefined
    startSession({
      agentId: isVoice ? VOICE_AGENT_ID : TEXT_AGENT_ID, textOnly: !isVoice, userId, dynamicVariables: sessionVariables(userId),
      ...(clientTools ? { clientTools } : {}), stripAudioTags: true,
    })
  }, [startSession, userId, tools, sessionId, shown])

  /** Sends a typed message to the active ElevenLabs session (voice or text), opening a text session when none is open. */
  const send = useCallback((text: string) => {
    add('user', text)
    if (status === 'connected') { sendRef.current(text); return }
    queued.current.push(text)
    if (status === 'connecting') return
    start(false)
  }, [add, status, start])

  const end = useCallback(() => {
    queued.current = []
    endSession()
  }, [endSession])
  /** A new chat: the session ends and the conversation clears. */
  const reset = useCallback(() => {
    end()
    setSessionId(crypto.randomUUID())
    setMessages([])
    setError('')
  }, [end])
  useEffect(() => () => endSession(), [endSession])
  useVoiceAwake(voice && (status === 'connected' || status === 'connecting'))

  const speaking = voice && status === 'connected' && isSpeaking
  useEffect(() => {
    if (!speaking) return
    const timer = setInterval(() => setLevels(frequencyLevels(getOutputByteFrequencyData())), LEVELS_MS)
    return () => clearInterval(timer)
  }, [speaking, getOutputByteFrequencyData])
  const matrix = chosen ?? followVoice({ connecting: status === 'connecting', tools: running.size, speaking, levels })

  return { sessionId, messages, status, error, voice, approval, decide, send, sendContextualUpdate, start, end, reset, matrix, working: running.size > 0 }
}

export type ElevenLabsAgents = ReturnType<typeof useElevenLabsAgents>

const PRESETS: Record<Exclude<MatrixShow['preset'], 'vu' | 'digit' | 'pattern'>, Frame[]> = {
  loader, pulse, wave, snake, chevron_left: [chevronLeft], chevron_right: [chevronRight],
}

/** The voice agent as ElevenLabs UI's Matrix, driven only by the Matrix's own props, in volt, 7 by 7. */
export function AgentMatrix({ show }: { show: MatrixShow }) {
  const digit = show.preset === 'digit' ? digits[show.digit ?? 0] : undefined
  const frame = show.preset === 'pattern' ? show.pattern : digit
  const frames = show.preset === 'vu' || show.preset === 'digit' || show.preset === 'pattern' ? undefined : PRESETS[show.preset]
  return <div className="elevenlabs-matrix flex justify-center py-6 text-volt-600 dark:text-volt-400">
    <Matrix rows={7} cols={show.preset === 'digit' ? 5 : 7} size={16} gap={6} ariaLabel="Oubli"
      mode={show.preset === 'vu' ? 'vu' : 'default'} {...(show.preset === 'vu' && show.levels ? { levels: show.levels } : {})}
      {...(frame ? { pattern: frame } : {})} {...(frames ? { frames } : {})}
      {...(show.brightness !== undefined ? { brightness: show.brightness } : {})}
      {...(show.fps !== undefined ? { fps: show.fps } : {})} {...(show.loop !== undefined ? { loop: show.loop } : {})} />
  </div>
}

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

/** The voice view for the ElevenLabs voice agent: the Matrix, what was said, and Talk or End. */
export function ElevenLabsVoice({ agents, transcript }: { agents: ElevenLabsAgents; transcript: ReactNode }) {
  const live = agents.voice && (agents.status === 'connected' || agents.status === 'connecting')
  return <div className="flex min-h-0 w-full flex-1 flex-col gap-3 overflow-y-auto px-4 py-4 scrollbar-thin">
    {live && <AgentMatrix show={agents.matrix} />}
    <button type="button" onClick={() => live ? agents.end() : agents.start(true)} disabled={agents.status === 'connecting' && !live}
      className={cn('inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-xl text-[13px] font-semibold transition-colors disabled:opacity-40',
        live ? 'bg-surface-100 text-ink hover:bg-surface-200 dark:bg-surface-800 dark:text-ink-inverse' : 'bg-blurple-600 text-white hover:bg-blurple-700 dark:bg-blurple-400 dark:text-ink')}>
      {live ? <PhoneOffIcon className="h-4 w-4" /> : <PhoneIcon className="h-4 w-4" />}
      {agents.status === 'connecting' && agents.voice ? 'Connecting…' : live ? 'End' : 'Talk to Oubli'}
    </button>
    {agents.error && <p role="alert" className="text-xs text-amber-700 dark:text-amber-300">{agents.error}</p>}
    {transcript}
  </div>
}
