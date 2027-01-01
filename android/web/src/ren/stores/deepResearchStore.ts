/**
 * Deep Research store: the runs, the open run's snapshot folded from its Strands events, and one
 * SSE stream per running run (started here, by an agent's `deep_research_start`, or by a message to its lead).
 */
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { DEFAULT_AGENT_MODEL, type AgentModelSelection } from '@/components/agent-panel/ModelSelector'
import { openInternalUrl } from '@/components/board/task-detail/editor/extensions/blocks/workspace'
import {
  DEFAULT_RESEARCH_DEPTH,
  DEFAULT_SQUAD_OUTCOME,
  RESEARCH_DEPTHS,
  researchDepth,
  SQUAD_OUTCOMES,
  cancelDeepResearchRun,
  deepResearchEventsUrl,
  deleteDeepResearchRun,
  fetchDeepResearchStatus,
  fetchReportDocument,
  getDeepResearchRun,
  listDeepResearchRuns,
  normalizeDeepResearchSnapshot,
  parseResearchUrl,
  reduceDeepResearchEvent,
  researchUrl,
  runDocuments,
  saveReportDocument,
  startDeepResearchRun,
  type DeepResearchEvent,
  type DeepResearchSelection,
  type DeepResearchSnapshot,
  type ResearchDepth,
  type SquadOutcome,
} from '@/lib/deep-research-api'
import { createDocument, listAllDocuments } from '@/lib/project-documents'
import { useAuthStore } from '@/stores/authStore'
import { getProjectsState, projectsRequestFor } from '@/stores/projectsStore'
import { useTabStore } from '@/stores/tabStore'

/** The personal page every run's report is saved under, in the Documents library. */
export const DEEP_RESEARCH_FOLDER = 'Squad'

/** Resolve the active account's user id using the same convention as `usePanelChat` and `ThreadsList`. */
export function resolveResearchUserId(explicit?: string | null): string {
  if (explicit && explicit.trim()) return explicit.trim()
  return useAuthStore.getState().user?.id || 'default'
}

export function useResearchUserId(): string {
  return useAuthStore((state) => state.user?.id || 'default')
}

interface StartRunParams {
  query: string
  userId?: string | undefined
  depth?: ResearchDepth | undefined
  outcomes?: SquadOutcome[] | undefined
  context?: string | undefined
  provider?: string | null | undefined
  modelId?: string | null | undefined
  reasoningEffort?: string | null | undefined
  navigate?: boolean | undefined
}

export interface DeepResearchState {
  available: boolean
  statusChecked: boolean
  defaultSelection: DeepResearchSelection
  outcomes: SquadOutcome[]
  /** What each outcome that can't be had now needs. */
  unavailable: Partial<Record<SquadOutcome, string>>
  liveRooms: boolean
  /** What the next run makes: any of the outcomes together. */
  preferredOutcomes: SquadOutcome[]
  depths: ResearchDepth[]
  preferredDepth: ResearchDepth
  preferredModel: AgentModelSelection
  /** The Formation tab as the agent graph or as the stage list. */
  formationView: 'graph' | 'list'
  runs: DeepResearchSnapshot[]
  activeSessionId: string | null
  snapshotsBySession: Record<string, DeepResearchSnapshot>
  streamingSessions: Record<string, boolean>
  loadingRuns: boolean
  starting: boolean
  error: string | null

  setPreferredDepth: (depth: ResearchDepth) => void
  setPreferredOutcomes: (outcomes: SquadOutcome[]) => void
  setPreferredModel: (selection: AgentModelSelection) => void
  setFormationView: (view: 'graph' | 'list') => void
  clearError: () => void
  setActiveSession: (sessionId: string | null, syncUrl?: boolean) => void
  init: (userId?: string) => Promise<void>
  refreshRuns: (userId?: string) => Promise<void>
  startRun: (params: StartRunParams) => Promise<DeepResearchSnapshot | null>
  openRun: (sessionId: string, userId?: string, options?: { syncUrl?: boolean }) => Promise<void>
  cancelRun: (sessionId: string, userId?: string) => Promise<void>
  deleteRun: (sessionId: string, userId?: string) => Promise<void>
  /** Save the finished run's report, or its spreadsheet, as a page under Squad in Documents; answers the page's id. */
  saveReportAsDocument: (sessionId: string, userId?: string, sheet?: boolean) => Promise<string | null>
  disconnectAllStreams: () => void
}

const activeControllers = new Map<string, AbortController>()
const savingReports = new Map<string, Promise<string | null>>()

function syncResearchTabUrl(sessionId: string | null): void {
  const target = researchUrl(sessionId)
  const tabState = useTabStore.getState()
  const activeTab = tabState.tabs.find((t) => t.id === tabState.activeTabId)
  if (activeTab?.url === target) return
  // If another displayed split pane already hosts Deep Research while the active pane is on another site,
  // update that Deep Research pane's URL directly instead of clobbering the focused sibling pane.
  if (activeTab && parseResearchUrl(activeTab.url) === null) {
    const displayedResearchTab = tabState.tabs.find(
      (t) => Boolean(t.isDisplayed) && parseResearchUrl(t.url) !== null,
    )
    if (displayedResearchTab) {
      const navigateTab = typeof window !== 'undefined' ? window.electron?.tabs?.navigateTab : undefined
      if (navigateTab) {
        void navigateTab(displayedResearchTab.id, target)
      } else {
        tabState.updateTab(displayedResearchTab.id, { url: target })
      }
      return
    }
  }
  openInternalUrl(target)
}

function upsertRunInList(
  runs: readonly DeepResearchSnapshot[],
  updated: DeepResearchSnapshot,
): DeepResearchSnapshot[] {
  const filtered = runs.filter((item) => item.session_id !== updated.session_id)
  return [updated, ...filtered].sort((a, b) => b.created_at.localeCompare(a.created_at))
}

export const useDeepResearchStore = create<DeepResearchState>()(
  persist(
    (set, get) => {
      const applyEvent = (sessionId: string, event: DeepResearchEvent) => {
        const current = get().snapshotsBySession[sessionId]
        if (!current) return
        const nextSnapshot = reduceDeepResearchEvent(current, event)
        if (nextSnapshot === current) return
        set((state) => ({
          snapshotsBySession: {
            ...state.snapshotsBySession,
            [sessionId]: nextSnapshot,
          },
          runs: upsertRunInList(state.runs, nextSnapshot),
        }))
      }

      const attachStream = (sessionId: string, userId: string, initialAfter?: number) => {
        if (activeControllers.has(sessionId)) return
        const controller = new AbortController()
        activeControllers.set(sessionId, controller)
        set((state) => ({
          streamingSessions: { ...state.streamingSessions, [sessionId]: true },
        }))

        const refresh = async (signal?: AbortSignal) => {
          const fresh = await getDeepResearchRun(sessionId, userId, signal ? { signal } : {})
          set((state) => ({
            snapshotsBySession: { ...state.snapshotsBySession, [sessionId]: fresh },
            runs: upsertRunInList(state.runs, fresh),
          }))
          return fresh
        }

        const pump = async () => {
          const after = initialAfter ?? get().snapshotsBySession[sessionId]?.sequence ?? 0
          try {
            // The browser reconnects a dropped stream by itself and asks for what follows the last event it got.
            await new Promise<void>((resolve, reject) => {
              const source = new EventSource(deepResearchEventsUrl(sessionId, userId, after), { withCredentials: true })
              const close = () => {
                source.close()
                resolve()
              }
              controller.signal.addEventListener('abort', close)
              source.addEventListener('run', close)
              source.addEventListener('message', (frame) =>
                applyEvent(sessionId, { sequence: Number(frame.lastEventId), event: JSON.parse(frame.data) }))
              source.addEventListener('error', () => {
                if (source.readyState === EventSource.CLOSED) reject(new Error("Squad's live updates stopped. Open the run again to go on."))
              })
            })
          } catch (err) {
            if (!controller.signal.aborted) set({ error: err instanceof Error ? err.message : String(err) })
          } finally {
            if (activeControllers.get(sessionId) === controller) activeControllers.delete(sessionId)
            set((state) => {
              const nextStreaming = { ...state.streamingSessions }
              delete nextStreaming[sessionId]
              return { streamingSessions: nextStreaming }
            })
            // The finished run's status, workspace files and outputs. Its report and its spreadsheet are kept as
            // Documents under Squad as soon as it finishes, whichever view is open (the Outputs view also saves a
            // run that finished while the app was closed).
            if (!controller.signal.aborted) {
              void refresh()
                .then((fresh) =>
                  Promise.all(
                    runDocuments(fresh)
                      .filter((kept) => !kept.document_id)
                      .map((kept) => get().saveReportAsDocument(sessionId, userId, kept.sheet)),
                  ),
                )
                .catch(() => undefined)
            }
          }
        }

        void pump()
      }

      return {
        available: true,
        statusChecked: false,
        defaultSelection: { provider: null, model_id: null, reasoning_effort: null },
        outcomes: [DEFAULT_SQUAD_OUTCOME],
        unavailable: {},
        liveRooms: false,
        preferredOutcomes: [DEFAULT_SQUAD_OUTCOME],
        depths: [...RESEARCH_DEPTHS],
        preferredDepth: DEFAULT_RESEARCH_DEPTH,
        preferredModel: { model: DEFAULT_AGENT_MODEL, provider: '', effort: '' },
        formationView: 'graph',
        runs: [],
        activeSessionId: null,
        snapshotsBySession: {},
        streamingSessions: {},
        loadingRuns: false,
        starting: false,
        error: null,

        setPreferredDepth: (depth) => set({ preferredDepth: depth }),
        setPreferredOutcomes: (outcomes) => set({ preferredOutcomes: outcomes }),
        setPreferredModel: (selection) => set({ preferredModel: selection }),
        setFormationView: (view) => set({ formationView: view }),
        clearError: () => set({ error: null }),

        setActiveSession: (sessionId, syncUrl = true) => {
          set({ activeSessionId: sessionId, error: null })
          if (syncUrl) syncResearchTabUrl(sessionId)
        },

        init: async (explicitUserId) => {
          const userId = resolveResearchUserId(explicitUserId)
          await Promise.all([
            fetchDeepResearchStatus()
              .then((status) => {
                set({
                  available: status.available,
                  statusChecked: true,
                  defaultSelection: status.default_selection,
                  depths: status.depths,
                  unavailable: status.unavailable,
                  liveRooms: status.live_rooms,
                  ...(status.outcomes.length > 0 ? { outcomes: status.outcomes } : {}),
                })
              })
              .catch(() => {
                set({ statusChecked: true })
              }),
            get().refreshRuns(userId),
          ])
        },

        refreshRuns: async (explicitUserId) => {
          const userId = resolveResearchUserId(explicitUserId)
          set({ loadingRuns: true })
          try {
            const listed = await listDeepResearchRuns(userId)
            set((state) => {
              const nextMap = { ...state.snapshotsBySession }
              const mergedRuns = listed.map((item) => {
                // A run with a live stream attached is ahead of this poll: its events already built a
                // newer state (and the agents' transcripts), which an older listing must not replace.
                const streamed = activeControllers.has(item.session_id) ? nextMap[item.session_id] : undefined
                if (streamed) return streamed
                const merged = normalizeDeepResearchSnapshot(item, nextMap[item.session_id])
                nextMap[item.session_id] = merged
                return merged
              })
              return {
                runs: mergedRuns,
                snapshotsBySession: nextMap,
                loadingRuns: false,
              }
            })
            // If the user is currently viewing an active background run (e.g. started by Oubli via `deep_research_start`),
            // attach its live SSE stream automatically.
            const activeId = get().activeSessionId
            if (activeId) {
              const snap = get().snapshotsBySession[activeId]
              if (snap?.active && !activeControllers.has(activeId)) {
                attachStream(activeId, userId, snap.sequence)
              }
            }
          } catch {
            set({ loadingRuns: false })
          }
        },

        startRun: async (params) => {
          const query = params.query.trim()
          if (!query || get().starting) return null
          const userId = resolveResearchUserId(params.userId)
          const depth = params.depth ?? get().preferredDepth
          const outcomes = params.outcomes ?? get().preferredOutcomes
          set({ starting: true, error: null })
          try {
            const context = params.context?.trim() || undefined
            const provider = params.provider || undefined
            const modelId = params.modelId || undefined
            const reasoningEffort = params.reasoningEffort || undefined
            const snapshot = await startDeepResearchRun({
              query,
              user_id: userId,
              depth,
              outcomes,
              ...(context !== undefined ? { context } : {}),
              ...(provider !== undefined ? { provider } : {}),
              ...(modelId !== undefined ? { model_id: modelId } : {}),
              ...(reasoningEffort !== undefined ? { reasoning_effort: reasoningEffort } : {}),
            })
            set((state) => ({
              starting: false,
              activeSessionId: snapshot.session_id,
              snapshotsBySession: {
                ...state.snapshotsBySession,
                [snapshot.session_id]: snapshot,
              },
              runs: upsertRunInList(state.runs, snapshot),
            }))
            if (params.navigate !== false) {
              syncResearchTabUrl(snapshot.session_id)
            }
            if (snapshot.active) {
              attachStream(snapshot.session_id, userId, snapshot.sequence)
            }
            return snapshot
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err)
            set({ starting: false, error: message })
            return null
          }
        },

        openRun: async (sessionId, explicitUserId, options) => {
          const trimmed = sessionId.trim()
          if (!trimmed) return
          const userId = resolveResearchUserId(explicitUserId)
          set({ activeSessionId: trimmed, error: null })
          if (options?.syncUrl !== false) {
            syncResearchTabUrl(trimmed)
          }
          try {
            const merged = await getDeepResearchRun(trimmed, userId)
            set((state) => ({
              snapshotsBySession: {
                ...state.snapshotsBySession,
                [trimmed]: merged,
              },
              runs: upsertRunInList(state.runs, merged),
            }))
            if (merged.active) {
              attachStream(trimmed, userId, merged.sequence)
            }
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err)
            set({ error: message })
          }
        },

        cancelRun: async (sessionId, explicitUserId) => {
          const userId = resolveResearchUserId(explicitUserId)
          try {
            const merged = await cancelDeepResearchRun(sessionId, userId, {}, get().snapshotsBySession[sessionId])
            const controller = activeControllers.get(sessionId)
            if (controller) {
              controller.abort()
              activeControllers.delete(sessionId)
            }
            set((state) => {
              const nextStreaming = { ...state.streamingSessions }
              delete nextStreaming[sessionId]
              return {
                snapshotsBySession: {
                  ...state.snapshotsBySession,
                  [sessionId]: merged,
                },
                runs: upsertRunInList(state.runs, merged),
                streamingSessions: nextStreaming,
              }
            })
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err)
            set({ error: message })
          }
        },

        deleteRun: async (sessionId, explicitUserId) => {
          const userId = resolveResearchUserId(explicitUserId)
          const controller = activeControllers.get(sessionId)
          if (controller) {
            controller.abort()
            activeControllers.delete(sessionId)
          }
          try {
            await deleteDeepResearchRun(sessionId, userId)
            const wasActive = get().activeSessionId === sessionId
            set((state) => {
              const nextMap = { ...state.snapshotsBySession }
              delete nextMap[sessionId]
              const nextStreaming = { ...state.streamingSessions }
              delete nextStreaming[sessionId]
              return {
                runs: state.runs.filter((item) => item.session_id !== sessionId),
                snapshotsBySession: nextMap,
                streamingSessions: nextStreaming,
                activeSessionId: wasActive ? null : state.activeSessionId,
              }
            })
            if (wasActive) {
              syncResearchTabUrl(null)
            }
          } catch (err) {
            const message = err instanceof Error ? err.message : String(err)
            set({ error: message })
          }
        },

        saveReportAsDocument: (sessionId, explicitUserId, sheet = false) => {
          const saving = `${sessionId}:${sheet ? 'sheet' : 'report'}`
          const pending = savingReports.get(saving)
          if (pending) return pending
          const save = async (): Promise<string | null> => {
            const userId = resolveResearchUserId(explicitUserId)
            const projectsUserId = getProjectsState().userId
            if (!projectsUserId) return null
            const report = await fetchReportDocument(sessionId, userId, {}, sheet)
            if (report.document_id) return report.document_id
            const request = projectsRequestFor(projectsUserId)
            const folder =
              (await listAllDocuments(request)).find(
                (page) => page.projectId === null && page.parentId === null && page.title === DEEP_RESEARCH_FOLDER,
              ) ?? (await createDocument(request, { projectId: null, title: DEEP_RESEARCH_FOLDER, content: '' }))
            const page = await createDocument(request, {
              projectId: null,
              parentId: folder.id,
              title: report.title,
              content: report.content,
            })
            const merged = await saveReportDocument(sessionId, page.id, userId, {}, get().snapshotsBySession[sessionId], sheet)
            set((state) => ({
              snapshotsBySession: state.snapshotsBySession[sessionId]
                ? { ...state.snapshotsBySession, [sessionId]: merged }
                : state.snapshotsBySession,
              runs: state.runs.map((run) => (run.session_id === sessionId
                ? { ...run, document_id: merged.document_id, sheet_document_id: merged.sheet_document_id } : run)),
            }))
            return page.id
          }
          const run = save().finally(() => savingReports.delete(saving))
          savingReports.set(saving, run)
          return run
        },

        disconnectAllStreams: () => {
          for (const controller of activeControllers.values()) {
            controller.abort()
          }
          activeControllers.clear()
          set({ streamingSessions: {} })
        },
      }
    },
    {
      name: 'ron-deep-research-prefs',
      storage: createJSONStorage(() => localStorage),
      version: 1,
      // A depth kept from before the levels changed (standard, deep, exhaustive) becomes the default; `ultra` is `max`.
      merge: (persisted, current) => {
        if (typeof persisted !== 'object' || persisted === null) return current
        const merged = { ...current, ...persisted }
        const preferred: readonly unknown[] = Array.isArray(merged.preferredOutcomes) ? merged.preferredOutcomes : []
        const outcomes = SQUAD_OUTCOMES.filter((outcome) => preferred.includes(outcome))
        return {
          ...merged,
          preferredDepth: researchDepth(merged.preferredDepth) ?? DEFAULT_RESEARCH_DEPTH,
          preferredOutcomes: outcomes.length > 0 ? outcomes : [DEFAULT_SQUAD_OUTCOME],
        }
      },
      partialize: (state) => ({
        preferredDepth: state.preferredDepth,
        preferredOutcomes: state.preferredOutcomes,
        preferredModel: state.preferredModel,
        formationView: state.formationView,
      }),
    },
  ),
)

