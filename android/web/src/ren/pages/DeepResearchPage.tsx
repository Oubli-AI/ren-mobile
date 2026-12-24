/**
 * DeepResearchPage (`ron://research` & `ron://research/<sessionId>`):
 * Oubli's multi-agent skill formation research environment.
 *
 * - Idle (`sessionId === null` and no selected run): centered hero + `.ron-field` composer +
 *   depth selector, any of the outputs, 4 one-click starter briefs, and the rooms this account was invited to.
 * - A run: the chat with its lead beside the `Formation` (the agent graph, or the stage list) and the `Outputs`
 *   (one tab for each). Below 760px of page width the three take turns behind one switch.
 * - Polls `/deep-research/runs` every 5s while mounted so async runs launched by Oubli or any
 *   specialist/issue/live agent via `deep_research_start` surface automatically.
 */
import { useEffect, useRef, useState } from 'react'
import { GitFork, LayoutTemplate, MessageSquare, type LucideIcon } from 'lucide-react'
import { AgentWorkspace, smallButton } from '@/components/agent-panel/AgentPanel'
import type { WorkspaceChat } from '@/components/agent-panel/usePanelChat'
import {
  DeepResearchFormationWorkbench,
  DeepResearchHeaderBar,
  DeepResearchHero,
  DeepResearchReportStudio,
  DeepResearchRunsRail,
  InvitedRoom,
  SquadInvitations,
  type OpenInvitation,
} from '@/components/deep-research'
import { navigateTabByIdOrActive, useTabPane } from '@/context/TabPaneContext'
import { useElementWidth } from '@/hooks/useElementWidth'
import { answerSquadApproval, emptyDeepResearchSnapshot, researchUrl, type SquadApproval } from '@/lib/deep-research-api'
import { useDeepResearchStore, useResearchUserId } from '@/stores/deepResearchStore'
import { cn } from '@/utils/cn'

/** Dock the Runs rail inline only when the page is wide enough to keep the workbench roomy beside it. */
const DOCK_RAIL_MIN_WIDTH = 1160
const POLL_RUNS_MS = 5000
/** Below this width the chat, the formation and the outputs take turns, as Build's chat and Studio do. */
const SPLIT_MIN_WIDTH = 760

type Pane = 'chat' | 'formation' | 'outputs'

function PaneSwitch({ panes, shown, working, hasOutput, onShow }: {
  panes: ReadonlyArray<readonly [Pane, string, LucideIcon]>; shown: Pane; working: boolean; hasOutput: boolean; onShow: (pane: Pane) => void
}) {
  return (
    <div
      role="tablist"
      aria-label="Squad run"
      className="flex h-11 shrink-0 items-center justify-center border-b border-surface-200 bg-surface-0 px-3 dark:border-surface-800 dark:bg-surface-900"
    >
      <div className="inline-flex items-center rounded-full bg-surface-100 p-0.5 dark:bg-surface-800">
        {panes.map(([id, label, Icon]) => {
          const selected = shown === id
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onShow(id)}
              className={cn(
                'inline-flex h-7 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold transition-colors',
                selected
                  ? 'bg-surface-0 text-ink shadow-sm dark:bg-surface-900 dark:text-ink-inverse'
                  : 'text-ink-muted hover:text-ink dark:text-ink-inverse-muted dark:hover:text-ink-inverse',
              )}
            >
              <Icon className={cn('h-3.5 w-3.5', selected && 'text-blurple-700 dark:text-blurple-300')} aria-hidden />
              <span>{label}</span>
              {id === 'formation' && working && !selected && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-volt" aria-hidden />}
              {id === 'outputs' && hasOutput && !selected && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** A risky call one of the team's agents waits for the user's yes on. */
function Approval({ approval, sessionId, userId }: { approval: SquadApproval; sessionId: string; userId: string }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const answer = (response: 'yes' | 'no') => {
    setBusy(true)
    setError('')
    answerSquadApproval(sessionId, approval.id, response, userId).catch((failure: unknown) => {
      setBusy(false)
      setError(failure instanceof Error ? failure.message : 'The answer was not sent')
    })
  }
  return (
    <div role="group" aria-label="Approval" className="border-b border-surface-200 px-4 py-3 text-xs dark:border-surface-800">
      <p className="max-h-32 overflow-y-auto whitespace-pre-wrap break-words font-semibold">{approval.prompt}</p>
      {error && <p role="alert" className="mt-2 text-red-600">{error}</p>}
      <div className="mt-2 flex gap-2">
        <button type="button" className={smallButton} disabled={busy} onClick={() => answer('yes')}>Approve</button>
        <button type="button" className={smallButton} disabled={busy} onClick={() => answer('no')}>Deny</button>
      </div>
    </div>
  )
}

export function DeepResearchPage({ sessionId = null }: { sessionId?: string | null }) {
  const { tabId, isSplitPane } = useTabPane()
  const userId = useResearchUserId()
  const {
    available,
    defaultSelection,
    depths,
    preferredDepth,
    preferredModel,
    formationView,
    outcomes,
    preferredOutcomes,
    unavailable,
    runs,
    snapshotsBySession,
    starting,
    error,
    setPreferredDepth,
    setPreferredOutcomes,
    setPreferredModel,
    setFormationView,
    setActiveSession,
    init,
    refreshRuns,
    startRun,
    openRun,
    cancelRun,
    deleteRun,
  } = useDeepResearchStore()

  const pageRef = useRef<HTMLDivElement>(null)
  const workspaceRef = useRef<HTMLDivElement>(null)
  const pageWidth = useElementWidth(pageRef)
  const workspaceWidth = useElementWidth(workspaceRef)

  const [railOpen, setRailOpen] = useState(false)
  const [pane, setPane] = useState<Pane>('chat')
  const [chat, setChat] = useState<WorkspaceChat | null>(null)
  const [invitedRoom, setInvitedRoom] = useState<OpenInvitation | null>(null)

  // Initial status + runs fetch, plus periodic 5s poll for background agent-started runs.
  useEffect(() => {
    void init(userId)
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        void refreshRuns(userId)
      }
    }, POLL_RUNS_MS)
    return () => window.clearInterval(timer)
  }, [userId, init, refreshRuns])

  // Render directly from this pane's route `sessionId` prop so sibling split panes never overwrite one shared session.
  const effectiveSessionId = sessionId ?? null
  useEffect(() => {
    if (effectiveSessionId) {
      void openRun(effectiveSessionId, userId, { syncUrl: false })
    }
  }, [effectiveSessionId, userId, openRun])
  const activeSnapshot = effectiveSessionId
    ? (snapshotsBySession[effectiveSessionId] ??
      emptyDeepResearchSnapshot(effectiveSessionId, {
        user_id: userId,
        status: 'running',
        active: true,
      }))
    : null

  // A message to the lead starts a turn of a run that had ended: follow it.
  const leadWorking = chat?.sessionId === effectiveSessionId && chat?.status === 'running'
  useEffect(() => {
    if (effectiveSessionId && leadWorking) void openRun(effectiveSessionId, userId, { syncUrl: false })
  }, [effectiveSessionId, leadWorking, userId, openRun])

  const hasOutput = Boolean(
    activeSnapshot &&
      (activeSnapshot.report_markdown.trim() ||
        activeSnapshot.slidev_markdown.trim() ||
        activeSnapshot.grid_json.trim() ||
        activeSnapshot.artifacts.report_pdf_url ||
        activeSnapshot.artifacts.slidev_preview_url ||
        activeSnapshot.artifacts.podcast_url ||
        activeSnapshot.artifacts.round_table_url ||
        Object.keys(activeSnapshot.applications).length > 0),
  )
  // The outputs open when the run ends with something to show.
  useEffect(() => {
    if (activeSnapshot && !activeSnapshot.active && hasOutput) setPane('outputs')
    // eslint-disable-next-line react-hooks/exhaustive-deps -- when the run ends, not with each change after it
  }, [activeSnapshot?.session_id, activeSnapshot?.active, hasOutput])

  const narrow = workspaceWidth > 0 && workspaceWidth < SPLIT_MIN_WIDTH
  // Beside the chat there are two panes; a wide page has no pane of its own for it.
  const shown: Pane = !narrow && pane === 'chat' ? 'formation' : pane
  const panes = [
    ...(narrow ? [['chat', 'Chat', MessageSquare] as const] : []),
    ['formation', 'Formation', GitFork] as const,
    ['outputs', 'Outputs', LayoutTemplate] as const,
  ]

  const dockedRail = railOpen && pageWidth >= DOCK_RAIL_MIN_WIDTH
  const overlayRail = railOpen && !dockedRail
  const isCompactHeader = pageWidth > 0 && pageWidth < 560

  const handleNewResearch = () => {
    if (!isSplitPane) setActiveSession(null, false)
    navigateTabByIdOrActive(tabId, researchUrl(null))
    if (overlayRail) setRailOpen(false)
  }

  const handleSelectRun = (id: string) => {
    void openRun(id, userId, { syncUrl: false })
    navigateTabByIdOrActive(tabId, researchUrl(id))
    if (overlayRail) setRailOpen(false)
  }

  const handleDeleteRun = (id: string) => {
    void deleteRun(id, userId).then(() => {
      if (effectiveSessionId === id) {
        navigateTabByIdOrActive(tabId, researchUrl(null))
      }
    })
  }

  return (
    <div
      ref={pageRef}
      className={cn(
        'flex h-full min-h-0 flex-col font-sans text-ink dark:text-ink-inverse',
        activeSnapshot && 'bg-surface-0 dark:bg-surface-900',
      )}
    >
      <DeepResearchHeaderBar
        runs={runs}
        activeSnapshot={activeSnapshot}
        railOpen={railOpen}
        compact={isCompactHeader}
        onToggleRail={() => setRailOpen((prev) => !prev)}
        onNewResearch={handleNewResearch}
      />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {railOpen && (
          <>
            {overlayRail && (
              <div
                aria-hidden
                onClick={() => setRailOpen(false)}
                className="absolute inset-0 z-20 bg-ink/20 backdrop-blur-[1px] dark:bg-black/45"
              />
            )}
            <DeepResearchRunsRail
              runs={runs}
              activeSessionId={effectiveSessionId}
              overlay={overlayRail}
              onSelectRun={handleSelectRun}
              onDeleteRun={handleDeleteRun}
              onNewResearch={handleNewResearch}
              onClose={() => setRailOpen(false)}
            />
          </>
        )}

        <div ref={workspaceRef} className="flex min-h-0 min-w-0 flex-1 flex-col">
          {!activeSnapshot && invitedRoom ? (
            <InvitedRoom room={invitedRoom} onClose={() => setInvitedRoom(null)} />
          ) : !activeSnapshot ? (
            <>
            <SquadInvitations onOpen={setInvitedRoom} />
            <DeepResearchHero
              userId={userId}
              depth={preferredDepth}
              depths={depths}
              outcomes={preferredOutcomes}
              offered={outcomes}
              unavailable={unavailable}
              preferredModel={preferredModel}
              defaultSelection={defaultSelection}
              starting={starting}
              available={available}
              error={error}
              containerWidth={workspaceWidth || pageWidth}
              onDepthChange={setPreferredDepth}
              onOutcomesChange={setPreferredOutcomes}
              onModelChange={setPreferredModel}
              onSubmit={({ query, depth, outcomes, context, provider, modelId, reasoningEffort }) => {
                setPane('chat')
                void startRun({
                  query,
                  userId,
                  depth,
                  outcomes,
                  context,
                  provider,
                  modelId,
                  reasoningEffort,
                  navigate: false,
                }).then((started) => {
                  if (started) {
                    navigateTabByIdOrActive(tabId, researchUrl(started.session_id))
                  }
                })
              }}
            />
            </>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col">
              {narrow && <PaneSwitch panes={panes} shown={shown} working={activeSnapshot.active} hasOutput={hasOutput} onShow={setPane} />}
              {activeSnapshot.active && activeSnapshot.approvals?.map((approval) => (
                <Approval key={approval.id} approval={approval} sessionId={activeSnapshot.session_id} userId={userId} />
              ))}
              <div className="flex min-h-0 flex-1">
                <div
                  className={cn(
                    'min-h-0 min-w-0 flex-col',
                    !narrow ? 'flex w-[clamp(340px,38%,460px)] shrink-0 border-r border-surface-200 dark:border-surface-800' : shown === 'chat' ? 'flex flex-1' : 'hidden',
                  )}
                >
                  <AgentWorkspace destination="squad" runId={activeSnapshot.session_id} onChat={setChat} />
                </div>
                <div className={cn('min-h-0 min-w-0 flex-1 flex-col', shown === 'chat' ? 'hidden' : 'flex')}>
                  {!narrow && <PaneSwitch panes={panes} shown={shown} working={activeSnapshot.active} hasOutput={hasOutput} onShow={setPane} />}
                  {/* Mounted only while shown: the canvas measures and fits itself to a visible box. */}
                  {shown === 'formation' && (
                    <DeepResearchFormationWorkbench
                      snapshot={activeSnapshot}
                      view={formationView}
                      narrow={narrow}
                      onViewChange={setFormationView}
                      onCancel={() => void cancelRun(activeSnapshot.session_id, userId)}
                    />
                  )}
                  <div className={cn('min-h-0 min-w-0 flex-1 flex-col', shown === 'outputs' ? 'flex' : 'hidden')}>
                    <DeepResearchReportStudio key={activeSnapshot.session_id} snapshot={activeSnapshot} userId={userId} />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default DeepResearchPage

