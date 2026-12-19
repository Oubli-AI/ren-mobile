/**
 * Vibe: the Vibe agent's conversation and its studio, laid out as Build is. The Vibe agent is Build's agent with Vibe's
 * studio as tools (`core/build_agent.py`, destination "vibe"): it builds games, played in the Play tab, and makes their
 * pictures, clips, music and voices. The studio is Build's (code, console, plan, git, project) with Vibe's tabs added:
 * Worlds (Genie 4), Image, Video, Music, Voice, Library, and Talk (the page Vibe had before, kept whole).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { AudioLines, Clapperboard, Gamepad2, Globe2, Image, Library, MessageSquare, MessagesSquare, Music2, PanelsTopLeft } from 'lucide-react'
import { AgentWorkspace } from '@/components/agent-panel/AgentPanel'
import type { WorkspaceChat } from '@/components/agent-panel/usePanelChat'
import { BuildStudio, type StudioExtraTab } from '@/components/build/BuildStudio'
import { PaneBar, barButton } from '@/components/build/studio/shared'
import { SuperAgentInterface } from '@/components/superagent/SuperAgentInterface'
import { useAgentUi } from '@/context/AgentUiContext'
import { useElementWidth } from '@/hooks/useElementWidth'
import { API_BASE_URL } from '@/lib/api-base'
import { createVibeClient, type VibeItem, type VibeModels } from '@/lib/vibe-api'
import { useAuthStore } from '@/stores/authStore'
import { cn } from '@/utils/cn'
import { VibeHero, VibeStarters } from './VibeHero'
import { VibeMedia, type VibeTab } from './VibeMedia'
import { VibeWorld } from './VibeWorld'

/** As Build: below this page width the chat and the studio take turns behind a switch. */
const SPLIT_MIN_WIDTH = 760

const MEDIA: { id: VibeTab; label: string; icon: typeof Image }[] = [
  { id: 'image', label: 'Image', icon: Image },
  { id: 'video', label: 'Video', icon: Clapperboard },
  { id: 'music', label: 'Music', icon: Music2 },
  { id: 'voice', label: 'Voice', icon: AudioLines },
  { id: 'library', label: 'Library', icon: Library },
]

export function VibeStudio({ chat, userId, more = [] }: { chat: WorkspaceChat; userId: string; more?: StudioExtraTab[] }) {
  const client = useMemo(() => createVibeClient(API_BASE_URL, userId), [userId])
  const { startDuplex } = useAgentUi()
  const [items, setItems] = useState<VibeItem[]>([])
  const [models, setModels] = useState<VibeModels | null>(null)
  const [revision, setRevision] = useState(0)
  const refresh = useCallback(() => setRevision((value) => value + 1), [])
  // The agent's vibe_create lands in the library: read it again whenever one of its tool calls finishes.
  const toolSignal = useMemo(() => chat.messages.reduce((count, message) =>
    count + message.parts.filter((part) => part.kind === 'tool' && part.finished).length, 0), [chat.messages])
  useEffect(() => { client.library().then(setItems, () => undefined) }, [client, revision, toolSignal])
  useEffect(() => { client.models().then(setModels, () => undefined) }, [client])

  const extraTabs: StudioExtraTab[] = [
    { id: 'world', label: 'Worlds', icon: Globe2, pane: <VibeWorld client={client} pictures={items.filter((item) => item.kind === 'image')} /> },
    ...MEDIA.map(({ id, label, icon }) => ({ id, label, icon, pane: <VibeMedia tab={id} client={client} items={items} models={models} onMade={refresh} icon={icon} /> })),
    ...more,
    { id: 'talk', label: 'Talk', icon: MessagesSquare, pane: <div className="h-full overflow-auto"><SuperAgentInterface /></div> },
  ]
  const playBar = (
    <PaneBar>
      <span className="text-[12px] text-ink-muted dark:text-ink-inverse-muted">Play what Oubli built here, or play against Oubli out loud.</span>
      <button type="button" className={barButton} onClick={() => startDuplex('play')}><Gamepad2 className="h-3.5 w-3.5 text-volt" />Play Oubli</button>
    </PaneBar>
  )
  return <BuildStudio chat={chat} userId={userId} name="Vibe" previewLabel="Play" previewBar={playBar} extraTabs={extraTabs} />
}

/** `more`: tabs a host adds to the studio (the phone's own studio). */
export function VibePage({ more = [] }: { more?: StudioExtraTab[] } = {}) {
  const userId = useAuthStore((state) => state.user?.id || 'default')
  const [chat, setChat] = useState<WorkspaceChat | null>(null)
  const started = Boolean(chat && (chat.messages.length > 0 || chat.status === 'running'))
  const pageRef = useRef<HTMLDivElement>(null)
  const pageWidth = useElementWidth(pageRef)
  const narrow = pageWidth > 0 && pageWidth < SPLIT_MIN_WIDTH
  const [view, setView] = useState<'chat' | 'studio'>('chat')
  const reduceMotion = useReducedMotion()
  const working = chat?.status === 'running'

  return (
    <div ref={pageRef} className="flex h-full min-h-0 flex-col">
      {started && narrow && (
        <div role="tablist" aria-label="Vibe view" className="flex h-11 shrink-0 items-center justify-center border-b border-surface-200/80 bg-surface-0 dark:border-surface-800 dark:bg-surface-900">
          <div className="flex items-center rounded-full bg-surface-100 p-0.5 dark:bg-surface-800">
            {([['chat', 'Chat', MessageSquare], ['studio', 'Studio', PanelsTopLeft]] as const).map(([id, label, Icon]) => (
              <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)}
                className={cn('inline-flex h-7 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold transition-colors',
                  view === id ? 'bg-surface-0 text-ink shadow-sm dark:bg-surface-900 dark:text-ink-inverse' : 'text-ink-muted hover:text-ink dark:text-ink-inverse-muted dark:hover:text-ink-inverse')}>
                <Icon aria-hidden className="h-3.5 w-3.5" />{label}
                {id === 'studio' && working && view !== 'studio' && <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-volt" />}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        <div className={cn('flex min-h-0 min-w-0 flex-col',
          !started ? 'flex-1' : narrow ? (view === 'chat' ? 'flex-1' : 'hidden') : 'w-[clamp(340px,38%,460px)] shrink-0')}>
          <AgentWorkspace destination="vibe" onChat={setChat} hero={() => <VibeHero />} heroFooter={(pick) => <VibeStarters pick={pick} />} />
        </div>
        {started && chat && (
          <motion.div key={chat.sessionId} className={cn('min-h-0 min-w-0 flex-1 border-l border-surface-200/80 dark:border-surface-800', narrow && view === 'chat' && 'hidden')}
            initial={reduceMotion ? false : { opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 30, mass: 0.9 }}>
            <VibeStudio chat={chat} userId={userId} more={more} />
          </motion.div>
        )}
      </div>
    </div>
  )
}
export default VibePage
