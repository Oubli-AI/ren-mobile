/**
 * Context widget state: the Context Agent (`POST /chat` destination `context`, one session per user),
 * the browsing it watches, the context the user collects (`/context/*`), its agent recommendations and
 * the specialists it saved (`harness_agents`).
 *
 * Every Context Agent turn goes out through `runRon` at once. While the agent is on another run (this window's, another
 * device's or the server's hourly look), what the user did is handed to that run, as the chat panel does, and what the
 * user asked for waits for its end;
 * the graph and recommendations are read from the run's own tool results (`contextResults`).
 */
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { projectAuthHeaders } from '@/api/supabase'
import { API_BASE_URL } from '@/lib/api-base'
import { hydratePanelSession, type PanelMessage } from '@/lib/panel-stream'
import { cancelRon, ronSessionId, runRon } from '@/lib/ron-run'
import {
  APPLICATIONS_CHANGED, approveAgentTurn, browsingDue, browsingTurn, cadenceLabel, contextAddedTurn, contextResults, createContextClient, dataUrlBlob,
  hasPhoneActivity, latestReply, notificationTurn, phoneTurn, recordVisit, reviewDue, reviewTurn, sendReplyTurn, whenLabel,
  type AgentCadence, type AgentRecommendation, type AgentRun, type ChatObservation, type ContextItem, type Dream, type NewContextFile, type NewContextItem,
  type PhoneActivity, type PhoneNotification, type ReplyDraft, type SearchObservation, type SpecialistAgent, type TopicReview, type Visit,
} from '@/lib/context-api'
import { startScreenRecording, type ScreenRecording } from '@/lib/screen-recorder'
import { isGuestUserId } from '@/lib/sign-in'
import { useInterestDiscoveryStore } from './interestDiscoveryStore'
import { useInterestsStore } from './interestsStore'

export type ContextTab = 'life' | 'interests' | 'context' | 'agents' | 'ask'
/** One Context Agent turn on what the user did (a notification, phone activity, browsing, a review) and what Oubli made of it. */
export interface LifeEntry { id: string; at: number; activity: string; reply: string }
export interface AskTurn { id: string; question: string; answer: string; error?: string }
/** `activity` while one of the user's own Ask questions is the running turn (background turns use other labels). */
export const ASK_ACTIVITY = 'Thinking'

interface ContextAgentState {
  userId: string
  ownerUserId: string
  watchBrowsing: boolean
  visits: Visit[]
  searches: SearchObservation[]
  chats: ChatObservation[]
  recommendations: AgentRecommendation[]
  /** Reply drafts from `draft_reply`, waiting for the user's Send (approval first) or Not now. */
  replyDrafts: ReplyDraft[]
  /** Recommendation and reply-draft ids the user approved, sent or dismissed. */
  handled: string[]
  /** Agent name → the interest it was built for (from the approved recommendation). */
  agentInterests: Record<string, string>
  /** Epoch ms of the most recent twice-daily `[review]` turn, and whether new notes arrived since then. */
  lastReviewAt: number
  hasNewNotes: boolean
  tab: ContextTab
  pinned: boolean
  asks: AskTurn[]
  /** The life stream, newest first: every background turn and its reply. */
  life: LifeEntry[]
  /** The Context Agent's whole conversation as the server keeps it, every tool call and its raw result included: the
   *  turns this device sent and the ones the server started on its own (the hourly look at the phone). */
  conversation: PanelMessage[]
  /** Unseen recommendation or reply draft (orb badge). */
  unseen: boolean
  // not persisted
  status: 'idle' | 'running'
  activity: string
  error: string
  notice: string
  items: ContextItem[]
  itemsLoaded: boolean
  agents: SpecialistAgent[]
  agentsSignInRequired: boolean
  building: string | null
  sendingReply: string | null
  recordingSince: number | null
  busy: string | null
  /** The specialists' runs, newest first (`/context/runs`); finished unseen ones are the widget's notifications. */
  runs: AgentRun[]
  /** The newest dream the user has not reviewed (`/context/dream`): the widget's memory notification. */
  dream: Dream | null
  /** The dream's checklist is open (Oubli mobile gives the widget the whole screen for it). */
  reviewingDream: boolean
  /** The dream whose notice the user hid until Oubli is opened again (not persisted). */
  hiddenDream: string | null
  /** Agent id whose schedule is being saved, or whose Run now is starting. */
  scheduling: string | null
  starting: string | null

  setUser: (userId: string) => void
  setTab: (tab: ContextTab) => void
  setPinned: (pinned: boolean) => void
  setWatchBrowsing: (watch: boolean) => void
  clearMessages: () => void
  /** After handing work to the Agent Panel: collapse to the orb (unless pinned) so the panel is visible. */
  yieldToPanel: () => void
  observeVisit: (url: string, title: string) => void
  observeSearch: (query: string, summary?: string) => void
  observeChat: (channel: string, user: string, assistant?: string) => void
  flushBrowsing: (force?: boolean) => Promise<void>
  flushReview: (force?: boolean) => Promise<void>
  /** Oubli mobile: the apps the user used on the phone and what Oubli did there, as one Context Agent turn. */
  reportPhone: (activity: PhoneActivity) => Promise<void>
  /** Oubli mobile: a live notification or text message posted on the phone; Context Agent reacts immediately. */
  alertNotification: (notification: PhoneNotification) => Promise<void>
  sendReply: (draft: ReplyDraft, text?: string) => Promise<void>
  dismissReply: (id: string) => void
  refreshItems: () => Promise<void>
  refreshAgents: () => Promise<void>
  addContext: (item: NewContextItem) => Promise<ContextItem | null>
  uploadContext: (file: NewContextFile) => Promise<ContextItem | null>
  removeContext: (id: string) => Promise<void>
  captureScreenshot: (source?: { url: string; title: string }) => Promise<ContextItem | null>
  startRecording: () => Promise<void>
  stopRecording: () => Promise<void>
  approve: (recommendation: AgentRecommendation) => Promise<void>
  dismiss: (id: string) => void
  refreshRuns: () => Promise<void>
  refreshConversation: () => Promise<void>
  /** Run the specialist on its own at `cadence` (null = stop its schedule). */
  saveSchedule: (agent: SpecialistAgent, cadence: AgentCadence | null, task: string) => Promise<void>
  runNow: (agent: SpecialistAgent) => Promise<void>
  /** The user opened or dismissed this run's notification. */
  markRunSeen: (runId: string) => Promise<void>
  refreshDream: () => Promise<void>
  setReviewingDream: (reviewing: boolean) => void
  /** Hide the dream's notice until Oubli is opened again; the dream still waits for review. */
  hideDream: () => void
  /** Close the dream's notification; topics marked wrong or commented go to the dreaming agent. Empty dismisses. */
  reviewDream: (topics: TopicReview[]) => Promise<void>
  ask: (question: string) => Promise<void>
  cancel: () => Promise<void>
}

const client = (userId: string) => createContextClient(API_BASE_URL, userId)
const sessionFor = (userId: string) => ronSessionId('context', userId)
const graph = () => useInterestsStore.getState().nodes.map(({ label, weight }) => ({ label, weight }))
const messageOf = (error: unknown) => error instanceof Error ? error.message : String(error)

/** What the turns under way are doing, oldest first. */
const turns: string[] = []
/** The user's own questions the server does not have yet: they wait for the run under way. */
const waiting = new Set<AbortController>()
let recording: ScreenRecording | null = null

export const useContextAgentStore = create<ContextAgentState>()(persist((set, get) => {
  /** What the agent's messages hold for the widget: the interest graph, new recommendations and reply drafts. */
  const take = (messages: PanelMessage[]) => {
    const results = contextResults(messages)
    if (results.interests) useInterestsStore.getState().applyAgentGraph(results.interests)
    if (results.recommendations.length) {
      const known = new Set([...get().recommendations.map((item) => item.id), ...get().handled])
      const fresh = results.recommendations.filter((item) => !known.has(item.id))
      if (fresh.length) set({ recommendations: [...fresh, ...get().recommendations], unseen: true })
    }
    if (results.replyDrafts.length) {
      const known = new Set([...get().replyDrafts.map((item) => item.id), ...get().handled])
      const fresh = results.replyDrafts.filter((item) => !known.has(item.id))
      if (fresh.length) set({ replyDrafts: [...fresh, ...get().replyDrafts], unseen: true })
    }
    return results
  }

  /** The user's own question is what the widget shows while it is open, whatever else is being read. */
  const showTurns = () => set({
    status: turns.length ? 'running' : 'idle', activity: turns.includes(ASK_ACTIVITY) ? ASK_ACTIVITY : turns[turns.length - 1] ?? '',
  })

  /**
   * One Context Agent turn. Resolves with the reply text. What the user did (`handOver`) is only handed to a run that is
   * already going: its reply and results arrive with the conversation (`refreshConversation`). What the user asked for
   * (`wait`) gets a run of its own after that one, so its reply answers it and nothing else.
   */
  const run = async (message: string, activity: string, whenBusy: 'wait' | 'handOver' = 'wait', onAccepted?: () => void, signal?: AbortSignal): Promise<string> => {
    const userId = get().userId
    turns.push(activity)
    set({ error: '' })
    showTurns()
    try {
      const headers = await projectAuthHeaders()
      const state = await runRon({ apiBase: API_BASE_URL, destination: 'context', sessionId: sessionFor(userId), userId, message, headers, whenBusy, onAccepted, signal })
      if (get().userId !== userId) return ''
      const results = take(state.messages)
      if (results.created.length) void get().refreshAgents()
      if (state.error) throw new Error(state.error)
      const reply = latestReply(state)
      if (activity !== ASK_ACTIVITY) set({ life: [{ id: crypto.randomUUID(), at: Date.now(), activity, reply }, ...get().life].slice(0, 200) })
      return reply
    } finally {
      turns.splice(turns.indexOf(activity), 1)
      showTurns()
    }
  }

  const collected = (item: ContextItem) => {
    useInterestsStore.getState().setExpanded(true)
    set({ tab: 'context', items: [item, ...get().items.filter((entry) => entry.id !== item.id)], hasNewNotes: true, notice: `Added “${item.title || item.kind}” to your context.` })
    run(contextAddedTurn(item, graph()), 'Reading what you added', 'handOver').catch((error) => set({ error: messageOf(error) }))
    return item
  }

  /** An approved project: Context Agent creates it (and its starter issues and brief) in Projects. */
  const buildProject = async (recommendation: AgentRecommendation) => {
    set({ building: recommendation.id, error: '', notice: '' })
    try {
      const reply = await run(approveAgentTurn(recommendation), `Creating ${recommendation.name}`)
      set({
        handled: [...get().handled, recommendation.id],
        recommendations: get().recommendations.filter((item) => item.id !== recommendation.id),
        notice: reply || `Created project ${recommendation.name}.`,
      })
    } catch (error) {
      set({ error: `${recommendation.name} was not created: ${messageOf(error)}` })
    } finally {
      set({ building: null })
    }
  }

  /** An approved app: OpenCode builds it on Oubli's workspace computer and the Context Agent lists it under Applications. */
  const buildApp = async (recommendation: AgentRecommendation) => {
    const userId = get().userId
    if (isGuestUserId(userId)) { set({ error: 'Sign in to build apps.' }); return }
    set({ building: recommendation.id, error: '', notice: '' })
    const started = Date.now() / 1000
    try {
      const reply = await run(approveAgentTurn(recommendation), `Building ${recommendation.name}`)
      const name = recommendation.name.trim().toLowerCase()
      const fresh = (await client(userId).applications()).filter((app) => app.created_at >= started)
      const built = fresh.find((app) => app.name.trim().toLowerCase() === name) ?? fresh[0]
      if (!built) throw new Error(reply || 'Context Agent did not finish the app.')
      window.dispatchEvent(new Event(APPLICATIONS_CHANGED))
      set({ handled: [...get().handled, recommendation.id], recommendations: get().recommendations.filter((item) => item.id !== recommendation.id),
        notice: reply || `${built.name} is in your Applications.` })
    } catch (error) {
      set({ error: `${recommendation.name} was not built: ${messageOf(error)}` })
    } finally {
      set({ building: null })
    }
  }

  /**
   * A failed add, upload or capture opens the panel on Context, as a success does, so the error is
   * seen even when it was started from Home, Search or a page menu with the widget closed.
   */
  const failed = (error: string) => {
    useInterestsStore.getState().setExpanded(true)
    set({ tab: 'context', error })
  }

  return {
    userId: 'default', ownerUserId: '', watchBrowsing: true, visits: [], searches: [], chats: [], recommendations: [], replyDrafts: [],
    handled: [], agentInterests: {}, lastReviewAt: 0, hasNewNotes: false, tab: 'interests', pinned: false, asks: [], life: [], conversation: [], unseen: false,
    status: 'idle', activity: '', error: '', notice: '', items: [], itemsLoaded: false, agents: [], agentsSignInRequired: false,
    building: null, sendingReply: null, recordingSince: null, busy: null, runs: [], dream: null, reviewingDream: false, hiddenDream: null, scheduling: null, starting: null,

    setUser: (userId) => {
      const current = get()
      if (userId === current.userId && current.itemsLoaded && current.ownerUserId === userId) return
      const accountChanged = Boolean(current.ownerUserId && current.ownerUserId !== userId)
      if (accountChanged) {
        useInterestDiscoveryStore.getState().resetDiscovery()
      }
      set({
        userId,
        ownerUserId: userId,
        items: [],
        itemsLoaded: false,
        agents: [],
        agentsSignInRequired: false,
        runs: [],
        dream: null,
        reviewingDream: false,
        error: '',
        notice: '',
        ...(accountChanged
          ? {
              visits: [],
              searches: [],
              chats: [],
              recommendations: [],
              replyDrafts: [],
              handled: [],
              agentInterests: {},
              lastReviewAt: 0,
              hasNewNotes: false,
              asks: [],
              life: [],
              unseen: false,
            }
          : {}),
      })
      void get().refreshItems()
      void get().refreshAgents()
      void get().refreshRuns()
      void get().refreshDream()
    },
    setTab: (tab) => set({ tab, ...(tab === 'agents' ? { unseen: false } : {}) }),
    setPinned: (pinned) => set({ pinned }),
    setWatchBrowsing: (watchBrowsing) => set({ watchBrowsing, ...(watchBrowsing ? {} : { visits: [], searches: [] }) }),
    clearMessages: () => set({ error: '', notice: '' }),
    yieldToPanel: () => {
      if (!get().pinned) {
        useInterestsStore.getState().setExpanded(false)
        useInterestDiscoveryStore.getState().clearSelection()
      }
    },

    observeVisit: (url, title) => {
      if (!get().watchBrowsing) return
      const visits = recordVisit(get().visits, { url, title, at: Date.now() })
      if (visits !== get().visits) set({ visits })
    },

    observeSearch: (query, summary) => {
      const clean = query.trim()
      if (!clean || !get().watchBrowsing) return
      const current = get().searches
      const last = current[current.length - 1]
      if (last && last.query === clean) {
        if (summary && summary !== last.summary) set({ searches: [...current.slice(0, -1), { ...last, summary }] })
        return
      }
      set({ searches: [...current, { query: clean, ...(summary ? { summary } : {}), at: Date.now() }].slice(-30) })
    },

    observeChat: (channel, user, assistant) => {
      const clean = user.trim()
      if (!clean) return
      set({ chats: [...get().chats, { channel, user: clean, ...(assistant?.trim() ? { assistant: assistant.trim() } : {}), at: Date.now() }].slice(-30) })
    },

    flushBrowsing: async (force = false) => {
      const { visits, searches, chats, userId } = get()
      const count = visits.length + searches.length + chats.length
      if (!count || (!force && !browsingDue(visits, Date.now(), 5, 3 * 60_000, searches, chats))) return
      set({ visits: [], searches: [], chats: [], hasNewNotes: true })
      let accepted = false
      try {
        await run(browsingTurn(visits, graph(), searches, chats), `Noting ${count} recent activit${count === 1 ? 'y' : 'ies'}`, 'handOver', () => { accepted = true })
      } catch (error) {
        // Without a connection they wait here and go out with the next ones.
        if (!accepted && get().userId === userId) set({
          chats: [...chats, ...get().chats],
          ...(get().watchBrowsing ? { visits: [...visits, ...get().visits], searches: [...searches, ...get().searches] } : {}),
        })
        set({ error: `Context Agent could not read your activity: ${messageOf(error)}` })
      }
    },

    flushReview: async (force = false) => {
      const { lastReviewAt, hasNewNotes, status, recommendations } = get()
      const now = Date.now()
      if (status === 'running' || (!force && !reviewDue(lastReviewAt, hasNewNotes, now))) return
      set({ lastReviewAt: now, hasNewNotes: false })
      try {
        await run(reviewTurn(graph(), recommendations.map((item) => item.name)), 'Reviewing your journal', 'handOver')
      } catch (error) {
        set({ hasNewNotes: true, error: `Twice-daily review failed: ${messageOf(error)}` })
      }
    },

    reportPhone: async (activity) => {
      if (!hasPhoneActivity(activity)) return
      set({ hasNewNotes: true })
      try {
        await run(phoneTurn(activity, graph()), 'Reading what you did on your phone', 'handOver')
      } catch (error) {
        set({ error: `Context Agent could not read your phone activity: ${messageOf(error)}` })
      }
    },

    alertNotification: async (notification) => {
      if (!notification.title.trim() && !notification.text.trim()) return
      set({ hasNewNotes: true })
      try {
        await run(notificationTurn(notification, graph()), `Reading ${notification.app} notification`, 'handOver')
      } catch (error) {
        set({ error: `Context Agent could not read notification: ${messageOf(error)}` })
      }
    },

    sendReply: async (draft, overrideText) => {
      const text = (overrideText ?? draft.draft).trim()
      if (!text) return
      set({ sendingReply: draft.id, error: '', notice: '' })
      try {
        const reply = await run(sendReplyTurn(draft, text), `Sending reply to ${draft.sender}`)
        set({
          handled: [...get().handled, draft.id],
          replyDrafts: get().replyDrafts.filter((item) => item.id !== draft.id),
          notice: reply || `Sent reply to ${draft.sender}.`,
        })
      } catch (error) {
        set({ error: `Reply to ${draft.sender} was not sent: ${messageOf(error)}` })
      } finally {
        set({ sendingReply: null })
      }
    },

    dismissReply: (id) => set({ handled: [...get().handled, id], replyDrafts: get().replyDrafts.filter((item) => item.id !== id) }),

    refreshItems: async () => {
      const userId = get().userId
      try {
        const items = await client(userId).list()
        if (get().userId === userId) set({ items, itemsLoaded: true })
      } catch (error) {
        if (get().userId === userId) set({ itemsLoaded: true, error: `Context could not load: ${messageOf(error)}` })
      }
    },

    refreshAgents: async () => {
      const userId = get().userId
      try {
        const { agents, signInRequired } = await client(userId).agents()
        if (get().userId === userId) set({ agents, agentsSignInRequired: signInRequired })
      } catch (error) {
        if (get().userId === userId) set({ error: `Agents could not load: ${messageOf(error)}` })
      }
    },

    addContext: async (item) => {
      set({ busy: 'Adding to your context…', error: '', notice: '' })
      try {
        return collected(await client(get().userId).add(item))
      } catch (error) {
        failed(`Could not add to your context: ${messageOf(error)}`)
        return null
      } finally {
        set({ busy: null })
      }
    },

    uploadContext: async (file) => {
      set({ busy: `Uploading ${file.name}…`, error: '', notice: '' })
      try {
        return collected(await client(get().userId).upload(file))
      } catch (error) {
        failed(`Could not upload ${file.name}: ${messageOf(error)}`)
        return null
      } finally {
        set({ busy: null })
      }
    },

    removeContext: async (id) => {
      try {
        await client(get().userId).remove(id)
        set({ items: get().items.filter((item) => item.id !== id) })
      } catch (error) {
        set({ error: `Could not remove it: ${messageOf(error)}` })
      }
    },

    captureScreenshot: async (source) => {
      const browser = window.electron?.browser
      if (!browser?.screenshot) { failed('Screenshots need the Oubli desktop app.'); return null }
      set({ busy: 'Taking a screenshot…', error: '', notice: '' })
      let page = source
      try {
        if (!page) {
          const tabs = await window.electron?.tabs?.list?.().catch(() => []) ?? []
          const active = tabs.find((tab) => tab.isActive)
          page = { url: active?.url ?? await browser.getUrl().catch(() => ''), title: active?.title ?? '' }
        }
        const dataUrl = await browser.screenshot()
        if (!dataUrl) throw new Error('Nothing to capture on this page.')
        const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
        return await get().uploadContext({ kind: 'screenshot', blob: dataUrlBlob(dataUrl), name: `screenshot-${stamp}.jpg`,
          title: page.title ? `Screenshot: ${page.title}` : 'Screenshot', source: page.url })
      } catch (error) {
        set({ busy: null })
        failed(`Screenshot failed: ${messageOf(error)}`)
        return null
      }
    },

    startRecording: async () => {
      if (recording) return
      set({ error: '', notice: '' })
      try {
        recording = await startScreenRecording()
      } catch (error) {
        recording = null
        const text = messageOf(error)
        set({ error: /denied|abort|NotAllowed/i.test(text) ? 'Screen recording was cancelled.' : `Screen recording could not start: ${text}` })
        return
      }
      set({ recordingSince: recording.startedAt })
      const current = recording
      try {
        const blob = await current.done
        recording = null
        set({ recordingSince: null })
        if (!blob.size) throw new Error('The recording is empty.')
        const seconds = Math.max(1, Math.round((Date.now() - current.startedAt) / 1000))
        const stamp = new Date(current.startedAt).toISOString().slice(0, 19).replace(/[:T]/g, '-')
        await get().uploadContext({ kind: 'recording', blob, name: `screen-recording-${stamp}.webm`, title: `Screen recording (${seconds}s)` })
      } catch (error) {
        recording = null
        set({ recordingSince: null })
        failed(messageOf(error))
      }
    },

    stopRecording: async () => {
      if (recording) await recording.stop().catch(() => undefined)
    },

    approve: async (recommendation) => {
      if (recommendation.kind === 'project') return buildProject(recommendation)
      if (recommendation.kind === 'web' || recommendation.kind === 'android') return buildApp(recommendation)
      if (isGuestUserId(get().userId)) { set({ error: 'Sign in to save agents.' }); return }
      set({ building: recommendation.id, error: '', notice: '' })
      // create_harness upserts by name: a rebuilt agent keeps its id and gets a new updated_at.
      const before = new Map(get().agents.map((agent) => [agent.id, agent.updated_at]))
      try {
        const reply = await run(approveAgentTurn(recommendation), `Building ${recommendation.name}`)
        await get().refreshAgents()
        const saved = get().agents.some((agent) => !before.has(agent.id) || before.get(agent.id) !== agent.updated_at)
        if (!saved) throw new Error(reply || 'Context Agent did not save the agent.')
        set({ handled: [...get().handled, recommendation.id], recommendations: get().recommendations.filter((item) => item.id !== recommendation.id),
          agentInterests: { ...get().agentInterests, [recommendation.name]: recommendation.interest },
          notice: reply || `${recommendation.name} is saved.` })
      } catch (error) {
        set({ error: `${recommendation.name} was not saved: ${messageOf(error)}` })
      } finally {
        set({ building: null })
      }
    },

    dismiss: (id) => set({ handled: [...get().handled, id], recommendations: get().recommendations.filter((item) => item.id !== id) }),

    refreshRuns: async () => {
      const userId = get().userId
      if (isGuestUserId(userId)) return
      try {
        const { runs } = await client(userId).runs()
        if (get().userId === userId) set({ runs })
      } catch {
        // Notifications are best effort: the next poll tries again (the API may be restarting).
      }
    },

    refreshConversation: async () => {
      const userId = get().userId
      if (isGuestUserId(userId)) return
      const sessionId = sessionFor(userId)
      try {
        const response = await fetch(`${API_BASE_URL}/sessions/${encodeURIComponent(sessionId)}?user_id=${encodeURIComponent(userId)}`,
          { credentials: 'include', headers: await projectAuthHeaders() })
        if (!response.ok) return
        const { messages } = hydratePanelSession(sessionId, await response.json())
        if (get().userId !== userId) return
        set({ conversation: messages })
        take(messages)
      } catch {
        // Best effort, like the run notifications: the next poll tries again (the API may be restarting).
      }
    },

    saveSchedule: async (agent, cadence, task) => {
      set({ scheduling: agent.id, error: '', notice: '' })
      try {
        const schedule = await client(get().userId).setSchedule(agent.id, cadence, task)
        set({ agents: get().agents.map((entry) => entry.id === agent.id ? { ...entry, schedule } : entry),
          notice: schedule
            ? `${agent.name} runs ${cadenceLabel(schedule.cadence).toLowerCase()}${schedule.next_run_at ? `. Next run ${whenLabel(schedule.next_run_at)}` : ''}.`
            : `${agent.name} no longer runs on a schedule.` })
      } catch (error) {
        set({ error: `${agent.name}'s schedule was not saved: ${messageOf(error)}` })
      } finally {
        set({ scheduling: null })
      }
    },

    runNow: async (agent) => {
      set({ starting: agent.id, error: '', notice: '' })
      try {
        const run = await client(get().userId).runNow(agent.id)
        set({ runs: [run, ...get().runs.filter((entry) => entry.id !== run.id)],
          notice: `${agent.name} is running. Oubli lets you know here when it finishes.` })
      } catch (error) {
        set({ error: `${agent.name} did not start: ${messageOf(error)}` })
      } finally {
        set({ starting: null })
      }
    },

    markRunSeen: async (runId) => {
      const seen = new Date().toISOString()
      set({ runs: get().runs.map((run) => run.id === runId ? { ...run, seen_at: run.seen_at ?? seen } : run) })
      try {
        await client(get().userId).markRunSeen(runId)
      } catch (error) {
        set({ error: `Could not mark the run as read: ${messageOf(error)}` })
      }
    },

    refreshDream: async () => {
      const userId = get().userId
      try {
        const found = await client(userId).dream()
        const dream = found?.version === get().hiddenDream ? null : found
        if (get().userId === userId && dream?.version !== get().dream?.version) set({ dream, reviewingDream: false })
      } catch {
        // Best effort, like the runs: the next poll tries again.
      }
    },

    setReviewingDream: (reviewingDream) => set({ reviewingDream }),

    hideDream: () => set({ hiddenDream: get().dream?.version ?? null, dream: null, reviewingDream: false }),

    reviewDream: async (topics) => {
      const dream = get().dream
      if (!dream) return
      set({ dream: null, reviewingDream: false })
      try {
        await client(get().userId).reviewDream(dream.version, topics)
      } catch (error) {
        set({ dream, error: `Your review was not sent: ${messageOf(error)}` })
      }
    },

    ask: async (question) => {
      const text = question.trim()
      if (!text) return
      const id = `ask-${Date.now().toString(36)}`
      set({ asks: [...get().asks, { id, question: text, answer: '' }].slice(-20) })
      const update = (patch: Partial<AskTurn>) => set({ asks: get().asks.map((turn) => turn.id === id ? { ...turn, ...patch } : turn) })
      const unread = new AbortController()
      waiting.add(unread)
      try {
        update({ answer: await run(text, ASK_ACTIVITY, 'wait', () => waiting.delete(unread), unread.signal) || 'Done.' })
      } catch (error) {
        update({ error: unread.signal.aborted ? 'Stopped.' : messageOf(error) })
      } finally {
        waiting.delete(unread)
      }
    },

    cancel: async () => {
      if (get().status !== 'running') return
      // A question that still waits is taken back; the run it waits for goes on.
      if (waiting.size) { for (const question of waiting) question.abort(); return }
      await cancelRon(API_BASE_URL, sessionFor(get().userId), get().userId).catch((error) => set({ error: messageOf(error) }))
    },
  }
}, {
  name: 'context-agent-storage',
  storage: createJSONStorage(() => localStorage),
  version: 1,
  partialize: (state) => ({
    ownerUserId: state.ownerUserId,
    watchBrowsing: state.watchBrowsing, visits: state.visits, searches: state.searches, chats: state.chats,
    recommendations: state.recommendations, replyDrafts: state.replyDrafts, handled: state.handled.slice(-200),
    agentInterests: state.agentInterests, lastReviewAt: state.lastReviewAt, hasNewNotes: state.hasNewNotes,
    tab: state.tab, pinned: state.pinned, asks: state.asks, life: state.life, unseen: state.unseen,
  }),
  onRehydrateStorage: () => (state) => {
    if (state?.pinned) {
      useInterestsStore.getState().setExpanded(true)
    }
  },
}))
