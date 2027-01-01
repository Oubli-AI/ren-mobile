/**
 * Vibe: the Vibe agent's conversation and its studio, laid out as Build is. The Vibe agent is Build's agent with Vibe's
 * studio as tools (`core/build_agent.py`, destination "vibe"): it builds games, played in the Play tab, and makes their
 * pictures, clips, music and voices. The prompt box asks what to make first, and the picked model makes everything but
 * a game, a podcast or a round table itself (`useVibeMaker`). The studio is Build's (code, console, plan, git, project)
 * with Vibe's tabs added: Worlds (Genie), Image, Video, Music, Voice, Library, and Talk (the page Vibe had before, kept whole).
 */
import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { AudioLines, Clapperboard, Gamepad2, Globe2, Image, Library, MessageSquare, MessagesSquare, Music2, PanelsTopLeft } from 'lucide-react'
import { AgentWorkspace } from '@/components/agent-panel/AgentPanel'
import type { WorkspaceChat } from '@/components/agent-panel/usePanelChat'
import { BuildStudio, type StudioExtraTab } from '@/components/build/BuildStudio'
import { PaneBar, barButton } from '@/components/build/studio/shared'
import { useAgentUi } from '@/context/AgentUiContext'
import { useElementWidth } from '@/hooks/useElementWidth'
import { useAuthStore } from '@/stores/authStore'
import { cn } from '@/utils/cn'
import { useVibeMaker, type VibeMaker } from './useVibeMaker'
import { vibeComposer } from './VibeComposer'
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

export function VibeStudio({ chat, userId, maker, more = [] }: { chat: WorkspaceChat; userId: string; maker: VibeMaker; more?: StudioExtraTab[] }) {
  const { startDuplex } = useAgentUi()
  const extraTabs: StudioExtraTab[] = [
    { id: 'world', label: 'Worlds', icon: Globe2, pane: <VibeWorld maker={maker} /> },
    ...MEDIA.map(({ id, label, icon }) => ({ id, label, icon, pane: <VibeMedia key={id} tab={id} maker={maker} icon={icon} /> })),
    ...more,
    { id: 'talk', label: 'Talk', icon: MessagesSquare, pane: <div className="h-full overflow-hidden"><AgentWorkspace destination="panel" /></div> },
  ]
  const playBar = (
    <PaneBar>
      <span className="text-[12px] text-ink-muted dark:text-ink-inverse-muted">Play what Oubli built here, or play against Oubli out loud.</span>
      <button type="button" className={barButton} onClick={() => startDuplex('play')}><Gamepad2 className="h-3.5 w-3.5" />Play Oubli</button>
    </PaneBar>
  )
  return <BuildStudio chat={chat} userId={userId} name="Vibe" previewLabel="Play" previewBar={playBar} extraTabs={extraTabs} show={maker.show} />
}

/** `more`: tabs a host adds to the studio (the phone's own studio). */
export function VibePage({ more = [] }: { more?: StudioExtraTab[] } = {}) {
  const userId = useAuthStore((state) => state.user?.id || 'default')
  const [chat, setChat] = useState<WorkspaceChat | null>(null)
  const maker = useVibeMaker(userId, chat)
  const { show } = maker
  const started = Boolean(chat && (chat.messages.length > 0 || chat.status === 'running' || show))
  const picture = useRef<HTMLInputElement>(null)
  const addPicture = () => picture.current?.click()
  const pageRef = useRef<HTMLDivElement>(null)
  const pageWidth = useElementWidth(pageRef)
  const narrow = pageWidth > 0 && pageWidth < SPLIT_MIN_WIDTH
  const [view, setView] = useState<'chat' | 'studio'>('chat')
  // What the prompt box makes shows in the studio.
  useEffect(() => setView(show ? 'studio' : 'chat'), [show])
  const reduceMotion = useReducedMotion()
  const working = chat?.status === 'running'

  return (
    <div ref={pageRef} className="flex h-full min-h-0 flex-col">
      <input ref={picture} type="file" accept="image/*" className="hidden" onChange={(event) => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (file) void maker.bring(file)
      }} />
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
          <AgentWorkspace destination="vibe" onChat={setChat} maker={vibeComposer(maker, addPicture)}
            hero={() => <VibeHero />} heroFooter={(pick) => <VibeStarters maker={maker} pick={pick} addPicture={addPicture} />} />
        </div>
        {started && chat && (
          <motion.div key={chat.sessionId} className={cn('min-h-0 min-w-0 flex-1 border-l border-surface-200/80 dark:border-surface-800', narrow && view === 'chat' && 'hidden')}
            initial={reduceMotion ? false : { opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 30, mass: 0.9 }}>
            <VibeStudio chat={chat} userId={userId} maker={maker} more={more} />
          </motion.div>
        )}
      </div>
    </div>
  )
}
export default VibePage
