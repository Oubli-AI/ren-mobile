/**
 * Deep Research client: the REST and SSE calls of `agent/api/endpoints/deep_research.py`, and the
 * fold of the Strands stream events a run keeps (`filter_event` in `agent/api/core/deep_research.py`)
 * into the snapshot the page draws.
 *
 * A run keeps what its lead's `graph` calls stream: the plan of every level (`formation_planned`, reported by the
 * team before it starts), and the SDK's own `multiagent_node_start`, `multiagent_node_stop`, `multiagent_handoff`,
 * `multiagent_node_interrupt` and `multiagent_node_cancel`, with each step's events inside `multiagent_node_stream`.
 * What the lead itself says is its conversation (`POST /chat`, destination `squad`). A run from before that kept the
 * lead's own events too, with its teams in `graph` and `swarm` calls (`strands.vended_tools`); it still folds.
 *
 * Pure module (relative `.ts` imports only) so `node --experimental-strip-types --test` runs it.
 */
import { API_BASE_URL } from './api-base.ts'
import type { Application } from './context-api.ts'
import type { SteeringRecord } from './panel-stream.ts'

/** `ResearchDepth` in `agent/api/core/deep_research.py`, the depth the user asks the lead for. */
export type ResearchDepth = 'fast' | 'low' | 'medium' | 'high' | 'xhigh' | 'max'
export const RESEARCH_DEPTHS: readonly ResearchDepth[] = ['fast', 'low', 'medium', 'high', 'xhigh', 'max']

/** A depth as kept or sent before the levels took these names: `ultra` is `max`. */
export function researchDepth(value: unknown): ResearchDepth | undefined {
  const name = value === 'ultra' ? 'max' : value
  return RESEARCH_DEPTHS.find((depth) => depth === name)
}
export const DEFAULT_RESEARCH_DEPTH: ResearchDepth = 'medium'
/** What a Squad run ends in (`Outcome` in `agent/api/core/deep_research.py`). */
export type SquadOutcome = 'report' | 'deck' | 'datagrid' | 'web_app' | 'website' | 'mobile_app' | 'podcast' | 'round_table'
export const SQUAD_OUTCOMES: readonly SquadOutcome[] = ['report', 'deck', 'datagrid', 'web_app', 'website', 'mobile_app', 'podcast', 'round_table']
export const DEFAULT_SQUAD_OUTCOME: SquadOutcome = 'report'

export interface DepthMetadata {
  id: ResearchDepth
  label: string
  description: string
}

export const DEPTH_METADATA: readonly DepthMetadata[] = [
  { id: 'fast', label: 'Fast', description: 'A quick answer from the strongest sources.' },
  { id: 'low', label: 'Low', description: 'A short report on the main questions.' },
  { id: 'medium', label: 'Medium', description: 'Several angles, checked and cited.' },
  { id: 'high', label: 'High', description: 'More questions, more sources, more checking.' },
  { id: 'xhigh', label: 'Extra High', description: 'A long investigation with code and data.' },
  { id: 'max', label: 'Max', description: 'Every angle the agents can find.' },
]

export type FormationNodeKind = 'graph' | 'swarm' | 'workflow' | 'agent'

export interface FormationTopologyEdge {
  from: string
  to: string
  /** The step before's result contains this text, or the connection is not followed. */
  when?: string | undefined
}

/** What the lead gave one agent. The user prompt, the specialist and the sign-off are in runs saved while Squad had
 * team tools of its own. */
export interface FormationStepDesign {
  system_prompt: string
  user_prompt: string
  tools: string[]
  makes: string
  specialist: string
  sign_off: boolean
}

export interface FormationTopologyNode {
  id: string
  label: string
  kind: FormationNodeKind
  skill?: string | undefined
  description?: string | undefined
  design?: FormationStepDesign | undefined
  children?: FormationTopologyNode[] | undefined
  edges?: FormationTopologyEdge[] | undefined
}

export interface FormationTopology {
  id: string
  label?: string | undefined
  kind: FormationNodeKind
  nodes: FormationTopologyNode[]
  edges: FormationTopologyEdge[]
}

/** `waiting`: the lead's turn is over and it waits for the user, or a chosen output isn't made yet. */
export type DeepResearchRunStatus = 'running' | 'waiting' | 'completed' | 'failed' | 'cancelled'

export type DeepResearchNodeStatus = 'idle' | 'executing' | 'completed' | 'failed' | 'interrupted' | 'cancelled'

export interface DeepResearchSelection {
  provider: string | null
  model_id: string | null
  reasoning_effort: string | null
}

export interface DeepResearchUsage {
  inputTokens: number
  outputTokens: number
  totalTokens: number
}

export interface DeepResearchHandoff {
  id: string
  from_node: string
  to_node: string
  message: string
  node_path: string[]
}

export interface DeepResearchSkillToolCall {
  id: string
  tool_name: string
  input_preview: string
  status: 'running' | 'completed' | 'failed'
  output_preview: string
  input: unknown
  output: string
}

/** Streamed text or reasoning. */
export interface DeepResearchTextPart {
  id: string
  kind: 'text' | 'reasoning'
  text: string
}

/** One entry of a `subagent` or `use_skill` sub-agent's work, in the order it happened. */
export type DeepResearchSkillStep = DeepResearchTextPart | { id: string; kind: 'tool'; tool_id: string }

/** One entry of a formation agent's own work, in the order it happened; `pass` marks it starting again. */
export type DeepResearchActivityPart =
  | DeepResearchSkillStep
  | { id: string; kind: 'skill'; skill_id: string }
  | { id: string; kind: 'pass'; pass: number }

/** One call of the `subagent` or `use_skill` tool and the sub-agent's work. */
export interface DeepResearchSkillExecution {
  id: string
  skill_name: string
  task: string
  node_path: string[]
  node_key: string
  status: 'running' | 'completed' | 'failed'
  tools: DeepResearchSkillToolCall[]
  output_text: string
  summary: string
  steps: DeepResearchSkillStep[]
}

export interface DeepResearchNodeSnapshot {
  node_id: string
  node_path: string[]
  node_type: FormationNodeKind
  status: DeepResearchNodeStatus
  execution_time_ms: number | null
  execution_count: number
  skill_invocations: DeepResearchSkillExecution[]
  /** Every other tool the agent called, with what it gave it and what came back. */
  tools: DeepResearchSkillToolCall[]
  /** The user's answer to the step's sign-off. */
  sign_off: { approved: boolean; answer: string } | null
  /** What the agent has used so far, over every time it ran. */
  tokens: DeepResearchUsage
  output_preview: string
  streaming_text: string
  activity: DeepResearchActivityPart[]
  error: string | null
}

export interface DeepResearchArtifacts {
  report_pdf_url?: string | null
  report_markdown_url?: string | null
  slidev_preview_url?: string | null
  slidev_pdf_url?: string | null
  slidev_markdown_url?: string | null
  podcast_url?: string | null
  podcast_audio_url?: string | null
  round_table_url?: string | null
}

export interface DeepResearchTraceEntry {
  id: string
  sequence: number
  kind: 'node' | 'handoff' | 'skill' | 'tool'
  title: string
  detail: string
  node_path: string[]
  status: string
  skill_id?: string
  tool_id?: string
}

export interface SquadApproval {
  id: string
  prompt: string
}

export interface DeepResearchSnapshot {
  session_id: string
  user_id: string
  query: string
  context: string
  title: string
  depth: ResearchDepth
  /** What the run makes. */
  outcomes: SquadOutcome[]
  status: DeepResearchRunStatus
  active: boolean
  created_at: string
  updated_at: string
  completed_at: string | null
  selection: DeepResearchSelection
  error: string | null
  /** How many of the run's events are folded in: the SSE cursor. */
  sequence: number
  active_node_path: string[]
  completed_nodes: string[]
  failed_nodes: string[]
  execution_order: string[]
  nodes: Record<string, DeepResearchNodeSnapshot>
  handoffs: DeepResearchHandoff[]
  skill_invocations: DeepResearchSkillExecution[]
  trace: DeepResearchTraceEntry[]
  /** The teams the lead formed, in order, each with its nested formations. */
  formation: FormationTopology
  /** Messages sent to the run's agents and whether each has read it. */
  steering?: SteeringRecord[] | undefined
  /** The calls an agent waits for the user's yes on. */
  approvals?: SquadApproval[] | undefined
  usage: DeepResearchUsage
  execution_time_ms: number
  files: string[]
  report_markdown: string
  slidev_markdown: string
  /** A spreadsheet's run: grid.json as its team wrote it (`gridFromJson` reads it). */
  grid_json: string
  artifacts: DeepResearchArtifacts
  /** The Document the report was saved as (`ron://documents/<id>`), once it is saved. */
  document_id: string | null
  /** The Document the spreadsheet was saved as, in a run that writes a report too (`document_id` in one that doesn't). */
  sheet_document_id: string | null
  /** The app each build outcome listed under Applications, once it has. */
  applications: Partial<Record<SquadOutcome, Application>>
  /** The addresses of the Oubli users invited to the run's round table and screening. */
  guests: string[]
}

/** One kept Strands stream event and its position in the run (the SSE `id`). */
export interface DeepResearchEvent {
  sequence: number
  event: Record<string, unknown>
}

export interface DeepResearchStatusResponse {
  available: boolean
  default_selection: DeepResearchSelection
  depths: ResearchDepth[]
  outcomes: SquadOutcome[]
  /** What each outcome that can't be had now needs. */
  unavailable: Partial<Record<SquadOutcome, string>>
  /** Whether a room can be opened: a round table, a screening, or the podcast's hosts. */
  live_rooms: boolean
}

export interface StartDeepResearchInput {
  query: string
  user_id?: string | undefined
  context?: string | null | undefined
  depth?: ResearchDepth | undefined
  outcomes?: readonly SquadOutcome[] | undefined
  provider?: string | null | undefined
  model_id?: string | null | undefined
  reasoning_effort?: string | null | undefined
}

export interface RequestOptions {
  baseUrl?: string | undefined
  fetcher?: typeof fetch | undefined
  signal?: AbortSignal | undefined
}

export interface StreamDeepResearchOptions extends RequestOptions {
  after?: number | undefined
  onEvent: (event: DeepResearchEvent) => void
}

// ─────────────────────────────────────────────────────────────────────────────
// Addresses (`ron://research` and `ron://research/<sessionId>`)
// ─────────────────────────────────────────────────────────────────────────────

/** Parse `ron://research` or `ron://research/<sessionId>`; `null` for any other URL. */
export function parseResearchUrl(url: string | null | undefined): { sessionId: string | null } | null {
  if (!url || typeof url !== 'string') return null
  const match = url.trim().match(/^ron:\/\/research(?:\/([^/?#]+))?\/?(?:[?#].*)?$/i)
  if (!match) return null
  if (!match[1]) return { sessionId: null }
  try {
    return { sessionId: decodeURIComponent(match[1]) }
  } catch {
    return { sessionId: match[1] }
  }
}

export function researchUrl(sessionId?: string | null): string {
  const trimmed = typeof sessionId === 'string' ? sessionId.trim() : ''
  return trimmed ? `ron://research/${encodeURIComponent(trimmed)}` : 'ron://research'
}

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

type Json = Record<string, unknown>

const asRecord = (value: unknown): Json =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {}

const asString = (value: unknown): string => (typeof value === 'string' ? value : '')

const asNumber = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0)

const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])

const asOutcomes = (value: unknown): SquadOutcome[] => SQUAD_OUTCOMES.filter((outcome) => asArray(value).includes(outcome))

export function nodePathKey(nodePath: readonly string[]): string {
  return nodePath.filter(Boolean).join('/')
}

export function humanizeIdentifier(id: string): string {
  return id
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim()
}

/** Where a step is, in words: the team by its formation's name, then each step down to it. */
export function nodePathLabel(snapshot: DeepResearchSnapshot, path: readonly string[]): string {
  const [team, ...steps] = path
  if (team === undefined) return ''
  const root = snapshot.formation.nodes.find((node) => node.id === team)?.label ?? humanizeIdentifier(team)
  return [root, ...steps.map(humanizeIdentifier)].join(' › ')
}

function inputPreview(input: unknown): string {
  const obj = asRecord(input)
  for (const key of ['query', 'url', 'task', 'path', 'command', 'message']) {
    const value = asString(obj[key]).trim()
    if (value) return `${key}: ${value}`
  }
  try {
    return JSON.stringify(input ?? {})
  } catch {
    return ''
  }
}

/** The text of a message's content blocks, or of a tool result's. */
function blocksText(content: unknown): string {
  return asArray(content)
    .map((block) => {
      const obj = asRecord(block)
      if (typeof obj["text"] === 'string') return obj["text"]
      if (obj["json"] !== undefined) return JSON.stringify(obj["json"])
      return ''
    })
    .filter(Boolean)
    .join('\n')
}

/** Streamed text continues the last part when that part is the same kind. */
function appendText<T extends { id: string; kind: string }>(
  parts: readonly (T | DeepResearchTextPart)[],
  kind: DeepResearchTextPart['kind'],
  text: string,
  id: string,
): (T | DeepResearchTextPart)[] {
  const last = parts[parts.length - 1]
  if (last && isTextPart(last) && last.kind === kind) return [...parts.slice(0, -1), { ...last, text: last.text + text }]
  return [...parts, { id, kind, text }]
}

function isTextPart(part: { kind: string }): part is DeepResearchTextPart {
  return part.kind === 'text' || part.kind === 'reasoning'
}

/** The lead agent's id in the formation of a run from before its lead was a conversation. */
export const LEAD_NODE_ID = 'lead'

export const emptyFormation = (): FormationTopology => ({ id: 'squad', label: 'Squad', kind: 'graph', nodes: [], edges: [] })

/** An artifact address with the user (and `download`) the endpoint takes, against the API origin. */
export function resolveResearchArtifactUrl(
  urlOrPath: string | null | undefined,
  userId = 'default',
  options?: { baseUrl?: string; download?: boolean },
): string | null {
  const trimmed = (urlOrPath ?? '').trim()
  if (!trimmed) return null
  const base = (options?.baseUrl ?? API_BASE_URL).replace(/\/+$/, '')
  const url = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `${base}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`)
  url.searchParams.set('user_id', userId || 'default')
  if (options?.download) url.searchParams.set('download', 'true')
  return url.toString()
}

function artifactsFor(sessionId: string, files: readonly string[]): DeepResearchArtifacts {
  const at = (path: string) => `/deep-research/runs/${encodeURIComponent(sessionId)}/artifacts/${path}`
  const has = (path: string) => files.includes(path)
  return {
    report_pdf_url: has('report.pdf') ? at('report.pdf') : null,
    report_markdown_url: has('report.md') ? at('report.md') : null,
    slidev_preview_url: has('slides/index.html') ? at('slides/') : null,
    slidev_pdf_url: has('slides.pdf') ? at('slides.pdf') : null,
    slidev_markdown_url: has('slides.md') ? at('slides.md') : null,
    podcast_url: has('podcast/episode.json') ? at('podcast/episode.json') : null,
    podcast_audio_url: has('podcast/episode.mp3') ? at('podcast/episode.mp3') : null,
    round_table_url: has('round_table/table.json') ? at('round_table/table.json') : null,
  }
}

export function emptyDeepResearchSnapshot(sessionId: string, init?: Partial<DeepResearchSnapshot>): DeepResearchSnapshot {
  const now = new Date().toISOString()
  return {
    session_id: sessionId,
    user_id: 'default',
    query: '',
    context: '',
    title: 'Squad',
    depth: DEFAULT_RESEARCH_DEPTH,
    outcomes: [DEFAULT_SQUAD_OUTCOME],
    status: 'running',
    active: false,
    created_at: now,
    updated_at: now,
    completed_at: null,
    selection: { provider: null, model_id: null, reasoning_effort: null },
    error: null,
    sequence: 0,
    active_node_path: [],
    completed_nodes: [],
    failed_nodes: [],
    execution_order: [],
    nodes: {},
    handoffs: [],
    skill_invocations: [],
    trace: [],
    formation: emptyFormation(),
    usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
    execution_time_ms: 0,
    files: [],
    report_markdown: '',
    slidev_markdown: '',
    grid_json: '',
    artifacts: {},
    document_id: null,
    sheet_document_id: null,
    applications: {},
    guests: [],
    ...init,
  }
}

const RUN_STATUSES: readonly DeepResearchRunStatus[] = ['running', 'waiting', 'completed', 'failed', 'cancelled']

/** One of a run's `applications` (`Application` in `agent/api/core/context_agent.py`). */
function applicationOf(raw: unknown): Application | null {
  const obj = asRecord(raw)
  const kind = (['web', 'android'] as const).find((value) => value === obj["kind"])
  const id = asString(obj["id"])
  const icon = asString(obj["icon"])
  if (!kind || !id) return null
  return {
    id,
    name: asString(obj["name"]),
    kind,
    location: asString(obj["location"]),
    description: asString(obj["description"]),
    created_at: typeof obj["created_at"] === 'number' ? obj["created_at"] : 0,
    ...(icon ? { icon } : {}),
  }
}

/** The run's `applications`, by outcome. */
function applicationsOf(raw: unknown): Partial<Record<SquadOutcome, Application>> {
  const listed = asRecord(raw)
  const applications: Partial<Record<SquadOutcome, Application>> = {}
  for (const outcome of SQUAD_OUTCOMES) {
    const application = applicationOf(listed[outcome])
    if (application) applications[outcome] = application
  }
  return applications
}

/** The lead runs as long as the run does. */
function leadSettled(
  nodes: Record<string, DeepResearchNodeSnapshot>,
  status: DeepResearchRunStatus,
): Record<string, DeepResearchNodeSnapshot> {
  const lead = nodes[LEAD_NODE_ID]
  if (!lead || status === 'running' || status === 'waiting') return nodes
  return { ...nodes, [LEAD_NODE_ID]: { ...lead, status: status === 'completed' ? 'completed' : status === 'cancelled' ? 'cancelled' : 'failed' } }
}

/** The run's own fields (`RunMeta` in the backend) over `snapshot`. */
function withMeta(snapshot: DeepResearchSnapshot, raw: Json): DeepResearchSnapshot {
  const status = RUN_STATUSES.find((value) => value === raw["status"]) ?? snapshot.status
  const selection = asRecord(raw["selection"])
  return {
    ...snapshot,
    user_id: asString(raw["user_id"]) || snapshot.user_id,
    query: asString(raw["query"]) || snapshot.query,
    context: asString(raw["context"]) || snapshot.context,
    title: asString(raw["title"]) || snapshot.title,
    depth: researchDepth(raw["depth"]) ?? snapshot.depth,
    outcomes: raw["outcomes"] === undefined ? snapshot.outcomes : asOutcomes(raw["outcomes"]),
    status,
    active: typeof raw["active"] === 'boolean' ? raw["active"] : snapshot.active,
    created_at: asString(raw["created_at"]) || snapshot.created_at,
    updated_at: asString(raw["updated_at"]) || snapshot.updated_at,
    completed_at: asString(raw["completed_at"]) || snapshot.completed_at,
    selection: raw["selection"]
      ? {
          provider: asString(selection["provider"]) || null,
          model_id: asString(selection["model_id"]) || null,
          reasoning_effort: asString(selection["reasoning_effort"]) || null,
        }
      : snapshot.selection,
    error: raw["error"] === undefined ? snapshot.error : asString(raw["error"]) || null,
    active_node_path: status === 'running' ? snapshot.active_node_path : [],
    nodes: leadSettled(snapshot.nodes, status),
    document_id: raw["document_id"] === undefined ? snapshot.document_id : asString(raw["document_id"]) || null,
    sheet_document_id: raw["sheet_document_id"] === undefined ? snapshot.sheet_document_id : asString(raw["sheet_document_id"]) || null,
    applications: raw["applications"] === undefined ? snapshot.applications : applicationsOf(raw["applications"]),
    guests: raw["guests"] === undefined ? snapshot.guests : asArray(raw["guests"]).map(asString).filter(Boolean),
  }
}

/**
 * A snapshot from a backend answer: a run with its `events` and `files` is folded from the start; a
 * run's meta alone (a listing, a start, a cancel) updates `previous`.
 */
export function normalizeDeepResearchSnapshot(raw: unknown, previous?: DeepResearchSnapshot): DeepResearchSnapshot {
  const obj = asRecord(raw)
  const sessionId = asString(obj["session_id"]) || previous?.session_id || 'research-session'
  if (!Array.isArray(obj["events"])) return withMeta(previous ?? emptyDeepResearchSnapshot(sessionId), obj)
  const files = asArray(obj["files"]).map(asString).filter(Boolean)
  let snapshot = emptyDeepResearchSnapshot(sessionId)
  obj["events"].forEach((event, index) => {
    snapshot = reduceDeepResearchEvent(snapshot, { sequence: index + 1, event: asRecord(event) })
  })
  return withMeta(
    {
      ...snapshot,
      files,
      artifacts: artifactsFor(sessionId, files),
      report_markdown: asString(obj["report_markdown"]),
      slidev_markdown: asString(obj["slidev_markdown"]),
      grid_json: asString(obj["grid_json"]),
    },
    obj,
  )
}

// ─────────────────────────────────────────────────────────────────────────────
// The fold
// ─────────────────────────────────────────────────────────────────────────────

const NODE_STATUSES: readonly DeepResearchNodeStatus[] = ['completed', 'failed', 'interrupted', 'cancelled', 'executing']

function nodeEntry(snapshot: DeepResearchSnapshot, path: string[]): DeepResearchNodeSnapshot {
  const key = nodePathKey(path)
  const nodeId = path[path.length - 1] ?? ''
  return (
    snapshot.nodes[key] ?? {
      node_id: nodeId,
      node_path: path,
      node_type: 'agent',
      status: 'idle',
      execution_time_ms: null,
      execution_count: 0,
      skill_invocations: [],
      tools: [],
      sign_off: null,
      tokens: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
      output_preview: '',
      streaming_text: '',
      activity: [],
      error: null,
    }
  )
}

function withNode(
  snapshot: DeepResearchSnapshot,
  path: string[],
  change: (node: DeepResearchNodeSnapshot) => Partial<DeepResearchNodeSnapshot>,
): DeepResearchSnapshot {
  const node = nodeEntry(snapshot, path)
  return { ...snapshot, nodes: { ...snapshot.nodes, [nodePathKey(path)]: { ...node, ...change(node) } } }
}

function withSkill(
  snapshot: DeepResearchSnapshot,
  path: string[],
  id: string,
  change: (skill: DeepResearchSkillExecution) => Partial<DeepResearchSkillExecution>,
): DeepResearchSnapshot {
  const key = nodePathKey(path)
  const existing = snapshot.skill_invocations.find((skill) => skill.id === id)
  const skill: DeepResearchSkillExecution = existing ?? {
    id,
    skill_name: 'subagent',
    task: '',
    node_path: path,
    node_key: key,
    status: 'running',
    tools: [],
    output_text: '',
    summary: '',
    steps: [],
  }
  const updated = { ...skill, ...change(skill) }
  const skills = existing
    ? snapshot.skill_invocations.map((item) => (item.id === id ? updated : item))
    : [...snapshot.skill_invocations, updated]
  const next = { ...snapshot, skill_invocations: skills }
  return withNode(next, path, () => ({ skill_invocations: skills.filter((item) => item.node_key === key) }))
}

function trace(snapshot: DeepResearchSnapshot, entry: Omit<DeepResearchTraceEntry, 'id'>): DeepResearchTraceEntry[] {
  return [...snapshot.trace, { ...entry, id: `t${entry.sequence}-${snapshot.trace.length}` }]
}

/** A message's `toolUse` blocks and `toolResult` blocks. */
function messageTools(message: Json): { uses: Json[]; results: Json[] } {
  const blocks = asArray(message["content"]).map(asRecord)
  return {
    uses: blocks.map((block) => asRecord(block["toolUse"])).filter((use) => use["toolUseId"]),
    results: blocks.map((block) => asRecord(block["toolResult"])).filter((result) => result["toolUseId"]),
  }
}

// The name `create_harness` gives the SDK's Background Tasks management tool.
const BACKGROUND_MANAGE_TOOL = 'manage_background_task'
const BACKGROUND_TERMINAL = new Set(['completed', 'failed', 'cancelled'])

function isBackgroundDispatch(content: unknown): boolean {
  const text = blocksText(content)
  return text.startsWith('Background task dispatched.') && /^Task ID:\s*\S+/m.test(text)
}

function parseBackgroundSettlement(content: unknown): {
  taskId: string
  toolUseId: string
  status: string
  output: string
} | null {
  const arr = asArray(content)
  if (arr.length === 0) return null
  const meta = asRecord(asRecord(arr[0])["json"])
  const taskId = asString(meta["task_id"])
  const toolUseId = asString(meta["tool_use_id"])
  const status = asString(meta["status"])
  if (!taskId || !toolUseId || !status) return null
  const body = blocksText(arr.slice(1))
  const errorMsg = asString(asRecord(meta["error"])["message"])
  return { taskId, toolUseId, status, output: body || errorMsg }
}

function isSyntheticBackgroundGet(use: Json): boolean {
  const input = asRecord(use["input"])
  return asString(use["name"]) === BACKGROUND_MANAGE_TOOL && input["mode"] === 'get' && asString(input["task_id"]) === asString(use["toolUseId"])
}

/** The tool calls a message's `toolUse` blocks start. */
function startedTools(uses: Json[]): DeepResearchSkillToolCall[] {
  return uses.map((use) => ({
    id: asString(use["toolUseId"]),
    tool_name: asString(use["name"]),
    input: use["input"],
    input_preview: inputPreview(use["input"]),
    status: 'running',
    output: '',
    output_preview: '',
  }))
}

/** `tools` with what a message's `toolResult` blocks answered; a call sent to the background stays running. */
function settledTools(tools: DeepResearchSkillToolCall[], results: Json[]): DeepResearchSkillToolCall[] {
  const answers = new Map<string, { failed: boolean; output: string }>()
  for (const result of results) {
    const content = result["content"]
    const settled = parseBackgroundSettlement(content)
    if (settled && BACKGROUND_TERMINAL.has(settled.status)) {
      answers.set(settled.toolUseId, { failed: settled.status !== 'completed', output: settled.output })
    } else if (!isBackgroundDispatch(content)) {
      answers.set(asString(result["toolUseId"]), { failed: result["status"] === 'error', output: blocksText(content) })
    }
  }
  return tools.map((tool) => {
    const answer = answers.get(tool.id)
    return answer
      ? { ...tool, status: answer.failed ? 'failed' : 'completed', output: answer.output, output_preview: answer.output }
      : tool
  })
}

const toolSteps = (uses: Json[], seq: number) =>
  uses.map((use) => ({ id: `${seq}:${asString(use["toolUseId"])}`, kind: 'tool' as const, tool_id: asString(use["toolUseId"]) }))

function foldSubagentEvent(snapshot: DeepResearchSnapshot, path: string[], id: string, event: Json, seq: number) {
  const stepId = `${id}:${seq}`
  if (typeof event["data"] === 'string') {
    const text = event["data"]
    return withSkill(snapshot, path, id, (skill) => ({
      steps: appendText(skill.steps, 'text', text, stepId),
      output_text: skill.output_text + text,
    }))
  }
  if (typeof event["reasoningText"] === 'string') {
    const text = event["reasoningText"]
    return withSkill(snapshot, path, id, (skill) => ({ steps: appendText(skill.steps, 'reasoning', text, stepId) }))
  }
  const message = asRecord(event["message"])
  const { uses, results } = messageTools(message)
  const called = uses.filter((use) => !isSyntheticBackgroundGet(use))
  if (message["role"] === 'assistant' && called.length > 0) {
    return withSkill(snapshot, path, id, (skill) => ({
      tools: [...skill.tools, ...startedTools(called)],
      steps: [...skill.steps, ...toolSteps(called, seq)],
    }))
  }
  if (message["role"] === 'user' && results.length > 0) {
    return withSkill(snapshot, path, id, (skill) => ({ tools: settledTools(skill.tools, results) }))
  }
  return snapshot
}

/** The tools whose call is a sub-agent with work of its own. */
const SUBAGENT_TOOLS = new Set(['subagent', 'use_skill'])

function foldAgentMessage(snapshot: DeepResearchSnapshot, path: string[], message: Json, seq: number): DeepResearchSnapshot {
  const { uses, results } = messageTools(message)
  let next = snapshot
  if (message["role"] === 'assistant') {
    for (const use of uses) {
      const name = asString(use["name"])
      if (isSyntheticBackgroundGet(use)) continue
      const id = asString(use["toolUseId"])
      if (!SUBAGENT_TOOLS.has(name)) {
        next = withNode(next, path, (node) => ({
          tools: [...node.tools, ...startedTools([use])],
          activity: [...node.activity, ...toolSteps([use], seq)],
        }))
        next = { ...next, trace: trace(next, { sequence: seq, kind: 'tool', title: name, detail: inputPreview(use["input"]), node_path: path, status: 'running', tool_id: id }) }
        continue
      }
      const input = asRecord(use["input"])
      const task = asString(input["task"])
      next = withSkill(next, path, id, () => ({ skill_name: asString(input["agent_type"]) || name, task }))
      next = withNode(next, path, (node) => ({ activity: [...node.activity, { id: `skill:${id}`, kind: 'skill', skill_id: id }] }))
      next = { ...next, trace: trace(next, { sequence: seq, kind: 'skill', title: name, detail: task, node_path: path, status: 'running', skill_id: id }) }
    }
    const text = blocksText(message["content"])
    if (text) next = withNode(next, path, () => ({ output_preview: text }))
  }
  if (message["role"] === 'user' && results.length > 0) {
    next = withNode(next, path, (node) => ({ tools: settledTools(node.tools, results) }))
    const failed = new Map(results.map((result) => [asString(result["toolUseId"]), result["status"] === 'error']))
    next = { ...next, trace: next.trace.map((entry) => {
      const error = entry.tool_id === undefined ? undefined : failed.get(entry.tool_id)
      return error === undefined ? entry : { ...entry, status: error ? 'failed' : 'completed' }
    }) }
    for (const result of results) {
      const settled = parseBackgroundSettlement(result["content"])
      if (settled && BACKGROUND_TERMINAL.has(settled.status) && next.skill_invocations.some((skill) => skill.id === settled.toolUseId)) {
        next = withSkill(next, path, settled.toolUseId, (skill) => ({
          status: settled.status === 'completed' ? 'completed' : 'failed',
          summary: settled.output.slice(0, 600),
          output_text: skill.output_text || settled.output,
        }))
        continue
      }
      if (isBackgroundDispatch(result["content"])) continue
      const id = asString(result["toolUseId"])
      if (!next.skill_invocations.some((skill) => skill.id === id)) continue
      const summary = blocksText(result["content"])
      next = withSkill(next, path, id, (skill) => ({
        status: result["status"] === 'error' ? 'failed' : 'completed',
        summary,
        output_text: skill.output_text || summary,
      }))
    }
  }
  return next
}

interface FormationLevel {
  members: FormationTopologyNode[]
  edges: FormationTopologyEdge[]
}

function changeLevel(level: FormationLevel, scope: readonly string[], change: (level: FormationLevel) => FormationLevel): FormationLevel {
  const [head, ...rest] = scope
  if (head === undefined) return change(level)
  return {
    ...level,
    members: level.members.map((member) => {
      if (member.id !== head) return member
      const inner = changeLevel({ members: member.children ?? [], edges: member.edges ?? [] }, rest, change)
      return { ...member, children: inner.members, edges: inner.edges }
    }),
  }
}

/** The formation's level at `scope`, changed. */
function withLevel(snapshot: DeepResearchSnapshot, scope: readonly string[], change: (level: FormationLevel) => FormationLevel): DeepResearchSnapshot {
  const level = changeLevel({ members: snapshot.formation.nodes, edges: snapshot.formation.edges }, scope, change)
  return { ...snapshot, formation: { ...snapshot.formation, nodes: level.members, edges: level.edges } }
}

/** The formation with `member` in the level at `scope` (and an edge to it from `from`), once. */
function withMember(snapshot: DeepResearchSnapshot, scope: readonly string[], member: FormationTopologyNode, from?: string): DeepResearchSnapshot {
  return withLevel(snapshot, scope, (current) => ({
    members: current.members.some((item) => item.id === member.id) ? current.members : [...current.members, member],
    edges:
      from && !current.edges.some((edge) => edge.from === from && edge.to === member.id)
        ? [...current.edges, { from, to: member.id }]
        : current.edges,
  }))
}

/** The formation or agent at `path`. */
function memberAt(snapshot: DeepResearchSnapshot, path: readonly string[]): FormationTopologyNode | undefined {
  let members = snapshot.formation.nodes
  let found: FormationTopologyNode | undefined
  for (const id of path) {
    found = members.find((member) => member.id === id)
    members = found?.children ?? []
  }
  return found
}

const FORMATION_KINDS: readonly FormationNodeKind[] = ['graph', 'swarm', 'workflow']

/**
 * One level of a team as it was planned, at `path`, in a run saved while Squad had team tools of its own. A team that
 * continued after a restart reported its plan again: what its steps already did stays.
 */
function withPlan(snapshot: DeepResearchSnapshot, path: readonly string[], event: Json): DeepResearchSnapshot {
  const id = path[path.length - 1] ?? ''
  const kind = FORMATION_KINDS.find((value) => value === event["kind"]) ?? 'graph'
  const steps = asArray(event["steps"]).map(asRecord)
  const names = steps.map((step) => asString(step["name"]))
  const edges: FormationTopologyEdge[] = asArray(event["connections"]).map(asRecord).map((link) => ({
    from: asString(link["from_step"]), to: asString(link["to_step"]), when: asString(link["when_output_contains"]) || undefined,
  }))
  // A workflow runs in the order listed.
  if (kind === 'workflow') edges.unshift(...names.slice(1).map((name, index) => ({ from: names[index] ?? '', to: name })))
  return withLevel(snapshot, path.slice(0, -1), (level) => ({
    ...level,
    members: level.members.map((member) => member.id !== id ? member : {
      ...member,
      // The outer formation carries its own name; a nested one is the step it does.
      label: path.length === 1 ? humanizeIdentifier(asString(event["name"])) : member.label,
      kind,
      children: steps.map((step): FormationTopologyNode => {
        const name = asString(step["name"])
        const planned = member.children?.find((child) => child.id === name)
        return {
          id: name,
          label: humanizeIdentifier(name),
          kind: asString(step["formation"]) ? planned?.kind ?? 'graph' : 'agent',
          skill: asString(step["skill"]) || undefined,
          description: asString(step["description"]) || undefined,
          design: {
            system_prompt: asString(step["system_prompt"]),
            user_prompt: asString(step["user_prompt"]),
            tools: asArray(step["tools"]).map(asString),
            makes: asString(step["makes"]),
            specialist: asString(step["specialist"]),
            sign_off: step["sign_off"] === true,
          },
          children: planned?.children,
          edges: planned?.edges,
        }
      }),
      edges: kind === 'swarm' ? member.edges ?? [] : edges,
    }),
  }))
}

/** The lead's team tools. */
const FORMATION_TOOLS = new Map<string, FormationNodeKind>([
  ['workflow', 'workflow'],
  ['graph', 'graph'],
  ['swarm', 'swarm'],
])

const FORMATION_LABELS: Record<FormationNodeKind, string> = { workflow: 'Workflow', graph: 'Graph', swarm: 'Swarm', agent: 'Agent' }

/** The steps and connections of one team in a team call: its `nodes` or a swarm's `agents`, and its `edges`. A step whose
 * work is a team of the call's `formations` holds that team. */
function teamOf(team: Json, formations: readonly Json[]): Pick<FormationTopologyNode, 'children' | 'edges'> {
  const children = asArray(team["nodes"] ?? team["agents"])
    .map(asRecord)
    .flatMap((spec): FormationTopologyNode[] => {
      const name = asString(spec["name"]).trim()
      const instructions = asString(spec["instructions"])
      const role = asString(spec["agent_type"])
      const makes = SQUAD_OUTCOMES.find((outcome) => outcome === role) ?? ''
      const inside = formations.find((formation) => formation["name"] === spec["formation"])
      if (name && inside) {
        const kind = inside["kind"] === 'swarm' ? 'swarm' : 'graph'
        return [{ id: name, label: humanizeIdentifier(name), kind, ...teamOf(inside, formations.filter((formation) => formation !== inside)) }]
      }
      return name ? [{
        id: name, label: humanizeIdentifier(name), kind: 'agent',
        ...(instructions ? { description: instructions } : {}),
        ...(role && !makes && role !== 'generalist' ? { skill: role } : {}),
        design: { system_prompt: instructions, user_prompt: '', tools: asArray(spec["tools"]).map(asString), makes, specialist: '', sign_off: false },
      }] : []
    })
  const edges = asArray(team["edges"])
    .map(asRecord)
    .map((edge): FormationTopologyEdge => {
      const when = asString(edge["when_result_contains"])
      return { from: asString(edge["from_node"]), to: asString(edge["to_node"]), ...(when ? { when } : {}) }
    })
    .filter((edge) => edge.from && edge.to)
  return { children, edges }
}

/** A team call's design as one formation. */
function formationOf(toolUse: Json, kind: FormationNodeKind): FormationTopologyNode {
  const input = asRecord(toolUse["input"])
  const task = asString(input["task"])
  return {
    id: asString(toolUse["toolUseId"]),
    label: FORMATION_LABELS[kind],
    kind,
    ...(task ? { description: task } : {}),
    ...teamOf(input, asArray(input["formations"]).map(asRecord)),
  }
}

function foldAgentEvent(snapshot: DeepResearchSnapshot, path: string[], event: Json, seq: number): DeepResearchSnapshot {
  if (typeof event["data"] === 'string') {
    const text = event["data"]
    return withNode(snapshot, path, (node) => ({
      activity: appendText(node.activity, 'text', text, `p${seq}`),
      streaming_text: node.streaming_text + text,
    }))
  }
  if (typeof event["reasoningText"] === 'string') {
    const text = event["reasoningText"]
    return withNode(snapshot, path, (node) => ({ activity: appendText(node.activity, 'reasoning', text, `p${seq}`) }))
  }
  if (event["message"]) return foldAgentMessage(snapshot, path, asRecord(event["message"]), seq)
  if (event["force_stop"]) return withNode(snapshot, path, () => ({ error: asString(event["force_stop_reason"]) || 'Stopped.' }))
  const toolStream = asRecord(event["tool_stream_event"])
  const toolUse = asRecord(toolStream["tool_use"])
  if (!toolStream["data"] || typeof toolStream["data"] !== 'object') return snapshot
  const data = asRecord(toolStream["data"])
  const toolName = asString(toolUse["name"])
  if (SUBAGENT_TOOLS.has(toolName)) return foldSubagentEvent(snapshot, path, asString(toolUse["toolUseId"]), data, seq)
  const kind = FORMATION_TOOLS.get(toolName)
  if (!kind) return snapshot
  // The formation sits beside the agent that started it, after it; its nodes' events nest under it. Its design is in
  // the agent's own message, where the call is.
  const called = snapshot.nodes[nodePathKey(path)]?.tools.find((tool) => tool.id === toolUse["toolUseId"])
  const formation = formationOf({ ...toolUse, input: called?.input ?? toolUse["input"] }, kind)
  const scope = path.slice(0, -1)
  const started = withMember(snapshot, scope, formation, path[path.length - 1])
  return foldEvent(started, [...scope, formation.id], data, seq)
}

/** The name a run's teams' events were kept under while Squad had team tools of its own. */
export const TEAM_EVENT = 'form_team'

/** One event of a team: the team stands in the run after the one before it, and its agents' events nest under it. The
 * first event of a team call carries its input, the team's design. */
function foldTeamEvent(snapshot: DeepResearchSnapshot, call: Json, event: Json, seq: number): DeepResearchSnapshot {
  const id = asString(call["toolUseId"])
  const kind = FORMATION_TOOLS.get(asString(call["name"]))
  const placed = memberAt(snapshot, [id]) ? snapshot : withMember(
    snapshot, [], kind ? formationOf(call, kind) : { id, label: 'Team', kind: 'graph', children: [], edges: [] },
    snapshot.formation.nodes.at(-1)?.id,
  )
  return foldEvent(placed, [id], event, seq)
}

function multiAgentResultError(result: Json): string | null {
  for (const child of Object.values(asRecord(result["results"]))) {
    const found = nodeResultError(asRecord(child))
    if (found) return found
  }
  return null
}

function nodeResultError(result: Json): string | null {
  const inner = asRecord(result["result"])
  if (inner["type"] === 'exception') return asString(inner["message"]) || 'Failed.'
  if (inner["type"] === 'multiagent_result' && result["status"] === 'failed') return multiAgentResultError(inner)
  return null
}

function foldNodeStop(snapshot: DeepResearchSnapshot, path: string[], event: Json): DeepResearchSnapshot {
  const result = asRecord(event["node_result"])
  const status = NODE_STATUSES.find((value) => value === result["status"]) ?? 'completed'
  const key = nodePathKey(path)
  const spent = asRecord(result["accumulated_usage"])
  const next = withNode(snapshot, path, () => ({
    status,
    tokens: { inputTokens: asNumber(spent["inputTokens"]), outputTokens: asNumber(spent["outputTokens"]), totalTokens: asNumber(spent["totalTokens"]) },
    execution_time_ms: asNumber(result["execution_time"]),
    error: nodeResultError(result),
  }))
  const agents = Object.values(next.nodes).filter((node) => node.node_type === 'agent')
  const total = (count: (tokens: DeepResearchUsage) => number) => agents.reduce((sum, node) => sum + count(node.tokens), 0)
  return {
    ...next,
    usage: { inputTokens: total((tokens) => tokens.inputTokens), outputTokens: total((tokens) => tokens.outputTokens), totalTokens: total((tokens) => tokens.totalTokens) },
    completed_nodes: status === 'completed' ? [...new Set([...next.completed_nodes, key])] : next.completed_nodes,
    failed_nodes: status === 'failed' ? [...new Set([...next.failed_nodes, key])] : next.failed_nodes,
    trace: trace(next, {
      sequence: next.sequence,
      kind: 'node',
      title: humanizeIdentifier(path[path.length - 1] ?? ''),
      detail: nodeResultError(result) ?? `${status} in ${Math.round(asNumber(result["execution_time"]) / 1000)} s`,
      node_path: path,
      status,
    }),
  }
}

function foldEvent(snapshot: DeepResearchSnapshot, path: string[], event: Json, seq: number): DeepResearchSnapshot {
  const nodeId = asString(event["node_id"])
  const nodePath = [...path, nodeId]
  switch (event["type"]) {
    case 'multiagent_node_stream':
      return foldEvent(snapshot, nodePath, asRecord(event["event"]), seq)
    case 'steering_accepted':
    case 'steering_applied':
    case 'steering_expired': {
      const id = asString(event["id"])
      const status = event["type"] === 'steering_accepted' ? 'queued' : event["type"] === 'steering_applied' ? 'applied' : 'expired'
      const steered: SteeringRecord = { id, agent: asString(event["agent"]), message: asString(event["message"]), runId: snapshot.session_id, status }
      return { ...snapshot, steering: [...(snapshot.steering ?? []).filter((item) => item.id !== id), steered] }
    }
    case 'approval_asked':
      return { ...snapshot, approvals: [...(snapshot.approvals ?? []), { id: asString(event["id"]), prompt: asString(event["prompt"]) }] }
    case 'approval_closed':
      return { ...snapshot, approvals: snapshot.approvals?.filter((item) => item.id !== event["id"]) }
    case 'multiagent_node_start': {
      const key = nodePathKey(nodePath)
      const nodeType = asString(event["node_type"])
      const kind: FormationNodeKind = nodeType === 'agent' ? 'agent' : nodeType === 'swarm' ? 'swarm' : 'graph'
      const placed = withMember(snapshot, path, {
        id: nodeId,
        label: humanizeIdentifier(nodeId),
        kind,
        ...(kind === 'agent' ? {} : { children: [], edges: [] }),
      })
      const next = withNode(placed, nodePath, (node) => ({
        node_type: kind,
        status: 'executing',
        execution_count: node.execution_count + 1,
        activity:
          node.execution_count > 0
            ? [...node.activity, { id: `pass${seq}`, kind: 'pass', pass: node.execution_count + 1 }]
            : node.activity,
        error: null,
      }))
      return {
        ...next,
        active_node_path: nodePath,
        execution_order: next.execution_order.includes(key) ? next.execution_order : [...next.execution_order, key],
        trace: trace(next, { sequence: seq, kind: 'node', title: humanizeIdentifier(nodeId), detail: 'started', node_path: nodePath, status: 'executing' }),
      }
    }
    case 'multiagent_node_stop':
      return foldNodeStop(snapshot, nodePath, event)
    case 'formation_planned':
      return withPlan(snapshot, [...path, ...asArray(event["path"]).map(asString)], event)
    case 'sign_off': {
      const step = [...path, ...asArray(event["path"]).map(asString), nodeId]
      const answer = { approved: event["approved"] === true, answer: asString(event["answer"]) }
      const next = withNode(snapshot, step, () => ({ sign_off: answer, status: answer.approved ? 'idle' : 'cancelled' }))
      return {
        ...next,
        trace: trace(next, {
          sequence: seq, kind: 'node', title: `Sign-off for ${humanizeIdentifier(nodeId)}`, detail: answer.answer,
          node_path: step, status: answer.approved ? 'approved' : 'not approved',
        }),
      }
    }
    case 'multiagent_node_interrupt':
      return withNode(snapshot, nodePath, () => ({ status: 'interrupted' }))
    case 'multiagent_node_cancel':
      return withNode(snapshot, nodePath, () => ({ status: 'cancelled', error: asString(event["message"]) || null }))
    case 'multiagent_handoff': {
      const from = asArray(event["from_node_ids"]).map(asString)
      const to = asArray(event["to_node_ids"]).map(asString)
      const message = asString(event["message"])
      const handoffs = from.flatMap((source) =>
        to.map((target) => ({ id: `h${seq}:${source}:${target}`, from_node: source, to_node: target, message, node_path: path })),
      )
      if (handoffs.length === 0) return snapshot
      // A swarm's planned steps have no connections: its handoffs are how the work went. A graph's follow its own.
      const drawn = memberAt(snapshot, path)?.kind !== 'swarm' ? snapshot : handoffs.reduce((state, handoff) => withLevel(state, path, (level) => (
        level.edges.some((edge) => edge.from === handoff.from_node && edge.to === handoff.to_node)
          ? level : { ...level, edges: [...level.edges, { from: handoff.from_node, to: handoff.to_node }] }
      )), snapshot)
      return {
        ...drawn,
        handoffs: [...snapshot.handoffs, ...handoffs],
        trace: trace(snapshot, {
          sequence: seq,
          kind: 'handoff',
          title: `${from.map(humanizeIdentifier).join(', ')} → ${to.map(humanizeIdentifier).join(', ')}`,
          detail: message,
          node_path: path,
          status: 'completed',
        }),
      }
    }
    case 'multiagent_result': {
      if (path.length > 0) return snapshot
      const result = asRecord(event["result"])
      const usage = asRecord(result["accumulated_usage"])
      const failed = result["status"] === 'failed'
      return {
        ...snapshot,
        status: failed ? 'failed' : snapshot.status,
        error: failed ? multiAgentResultError(result) ?? snapshot.error ?? 'The formation failed.' : snapshot.error,
        active_node_path: [],
        execution_time_ms: asNumber(result["execution_time"]),
        usage: { inputTokens: asNumber(usage["inputTokens"]), outputTokens: asNumber(usage["outputTokens"]), totalTokens: asNumber(usage["totalTokens"]) },
      }
    }
    default: {
      if (path.length > 0) return foldAgentEvent(snapshot, path, event, seq)
      const stream = asRecord(event["tool_stream_event"])
      const call = asRecord(stream["tool_use"])
      const name = asString(call["name"])
      // A run keeps its teams' events. Older runs keep the lead's own too, and their teams stand beside it.
      if (name === TEAM_EVENT || (FORMATION_TOOLS.has(name) && !memberAt(snapshot, [LEAD_NODE_ID]))) {
        return foldTeamEvent(snapshot, call, asRecord(stream["data"]), seq)
      }
      const lead = withNode(withMember(snapshot, [], { id: LEAD_NODE_ID, label: 'Lead', kind: 'agent' }), [LEAD_NODE_ID], (node) =>
        node.status === 'idle' ? { status: 'executing' } : {},
      )
      return foldAgentEvent(lead, [LEAD_NODE_ID], event, seq)
    }
  }
}

/** Fold one kept event into the snapshot; an event already folded (by its position) is skipped. */
export function reduceDeepResearchEvent(snapshot: DeepResearchSnapshot, frame: DeepResearchEvent): DeepResearchSnapshot {
  if (frame.sequence <= snapshot.sequence) return snapshot
  return { ...foldEvent({ ...snapshot, sequence: frame.sequence }, [], frame.event, frame.sequence) }
}

// ─────────────────────────────────────────────────────────────────────────────
// SSE frames (`id:` + `data:`, then `event: run`)
// ─────────────────────────────────────────────────────────────────────────────

export class DeepResearchSSEParser {
  private buffer = ''
  private eventId = ''
  private eventName = ''
  private dataLines: string[] = []
  private readonly onEvent: (event: DeepResearchEvent) => void
  private readonly onRun: (meta: Json) => void

  constructor(onEvent: (event: DeepResearchEvent) => void, onRun: (meta: Json) => void) {
    this.onEvent = onEvent
    this.onRun = onRun
  }

  push(chunk: string, final = false): void {
    this.buffer += chunk
    const lines = this.buffer.split(/\r\n|\r|\n/)
    this.buffer = final ? '' : (lines.pop() ?? '')
    for (const line of final ? [...lines, ''] : lines) this.processLine(line)
  }

  private processLine(line: string): void {
    if (!line) {
      this.dispatch()
      return
    }
    if (line.startsWith(':')) return
    const colon = line.indexOf(':')
    const field = colon < 0 ? line : line.slice(0, colon)
    const value = colon < 0 ? '' : line.slice(colon + 1).replace(/^ /, '')
    if (field === 'id') this.eventId = value
    else if (field === 'event') this.eventName = value
    else if (field === 'data') this.dataLines.push(value)
  }

  private dispatch(): void {
    const payload = this.dataLines.join('\n').trim()
    const name = this.eventName
    const id = Number(this.eventId)
    this.eventId = ''
    this.eventName = ''
    this.dataLines = []
    if (!payload) return
    const parsed = asRecord(JSON.parse(payload))
    if (name === 'run') this.onRun(parsed)
    else if (Number.isFinite(id) && id > 0) this.onEvent({ sequence: id, event: parsed })
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// HTTP and streaming client
// ─────────────────────────────────────────────────────────────────────────────

function resolveBase(baseUrl?: string): string {
  return (baseUrl ?? API_BASE_URL).replace(/\/+$/, '')
}

export async function request(path: string, options: RequestOptions, init: RequestInit = {}): Promise<unknown> {
  const fetcher = options.fetcher ?? fetch
  const response = await fetcher(`${resolveBase(options.baseUrl)}/deep-research${path}`, {
    credentials: 'include',
    ...init,
    ...(options.signal ? { signal: options.signal } : {}),
  })
  if (!response.ok) {
    const text = await response.text()
    let detail = text
    try {
      detail = asString(asRecord(JSON.parse(text))["detail"]) || text
    } catch {
      // not JSON
    }
    throw new Error(`HTTP ${response.status}: ${detail || response.statusText}`)
  }
  return response.json()
}

export const runPath = (sessionId: string, userId: string, suffix = '') =>
  `/runs/${encodeURIComponent(sessionId)}${suffix}?${new URLSearchParams({ user_id: userId || 'default' })}`

/** Where the run's events after `after` stream from (server-sent events, for the browser's `EventSource`). */
export const deepResearchEventsUrl = (sessionId: string, userId: string, after: number) =>
  `${API_BASE_URL}/deep-research${runPath(sessionId, userId, '/events')}&after=${after}`

export async function fetchDeepResearchStatus(options: RequestOptions = {}): Promise<DeepResearchStatusResponse> {
  const raw = asRecord(await request('/status', options))
  const selection = asRecord(raw["default_selection"])
  const depths = asArray(raw["depths"]).filter((value): value is ResearchDepth => RESEARCH_DEPTHS.some((depth) => depth === value))
  return {
    available: raw["available"] !== false,
    default_selection: {
      provider: asString(selection["provider"]) || null,
      model_id: asString(selection["model_id"]) || null,
      reasoning_effort: asString(selection["reasoning_effort"]) || null,
    },
    depths: depths.length > 0 ? depths : [...RESEARCH_DEPTHS],
    outcomes: asOutcomes(raw["outcomes"]),
    live_rooms: raw["live_rooms"] === true,
    unavailable: Object.fromEntries(
      SQUAD_OUTCOMES.flatMap((outcome) => {
        const needs = asString(asRecord(raw["unavailable"])[outcome])
        return needs ? [[outcome, needs]] : []
      }),
    ),
  }
}

export async function startDeepResearchRun(input: StartDeepResearchInput, options: RequestOptions = {}): Promise<DeepResearchSnapshot> {
  const body = {
    query: input.query.trim(),
    user_id: input.user_id || 'default',
    depth: input.depth ?? DEFAULT_RESEARCH_DEPTH,
    outcomes: input.outcomes ?? [DEFAULT_SQUAD_OUTCOME],
    context: input.context?.trim() ?? '',
    provider: input.provider || null,
    model_id: input.model_id || null,
    reasoning_effort: input.reasoning_effort || null,
  }
  const raw = await request('/runs', options, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return normalizeDeepResearchSnapshot(raw)
}

export async function listDeepResearchRuns(
  userId = 'default',
  options: RequestOptions = {},
): Promise<DeepResearchSnapshot[]> {
  const params = new URLSearchParams({ user_id: userId || 'default' })
  const raw = asRecord(await request(`/runs?${params}`, options))
  return asArray(raw["runs"]).map((item) => normalizeDeepResearchSnapshot(item))
}

export async function getDeepResearchRun(sessionId: string, userId = 'default', options: RequestOptions = {}): Promise<DeepResearchSnapshot> {
  return normalizeDeepResearchSnapshot(await request(runPath(sessionId, userId), options))
}

/** The run's meta after the cancel, over `previous` (the events folded so far). */
export async function cancelDeepResearchRun(
  sessionId: string,
  userId = 'default',
  options: RequestOptions = {},
  previous?: DeepResearchSnapshot,
): Promise<DeepResearchSnapshot> {
  return normalizeDeepResearchSnapshot(await request(runPath(sessionId, userId, '/cancel'), options, { method: 'POST' }), previous)
}

/** Send a message to one running agent of the run: `""` is the lead, `subagent` its subagent, else a node id. */
export async function steerDeepResearchRun(
  sessionId: string,
  agent: string,
  message: string,
  userId = 'default',
  options: RequestOptions = {},
): Promise<void> {
  await request(runPath(sessionId, userId, '/steer'), options, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ agent, message }),
  })
}

/** Answer an agent of the run that waits for the user's yes. */
export async function answerSquadApproval(
  sessionId: string,
  approvalId: string,
  response: 'yes' | 'no',
  userId = 'default',
  options: RequestOptions = {},
): Promise<void> {
  await request(runPath(sessionId, userId, `/approvals/${encodeURIComponent(approvalId)}`), options, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ response }),
  })
}

/** The run's report as a Document page: its title and the editor's HTML, with workflows and figures in place. */
export interface ReportDocument {
  title: string
  content: string
  document_id: string | null
}

/**
 * What a finished run keeps under Documents: its report, its spreadsheet, or each. The spreadsheet's Document is
 * `sheet_document_id` in a run that was asked for a report too (`_document_id` in the backend).
 */
export function runDocuments(run: DeepResearchSnapshot): Array<{ sheet: boolean; document_id: string | null }> {
  if (run.status !== 'completed') return []
  const report = run.outcomes.includes('report')
  const grid = Boolean(run.grid_json.trim())
  return [
    ...(run.report_markdown.trim() && (report || !grid) ? [{ sheet: false, document_id: run.document_id }] : []),
    ...(grid ? [{ sheet: true, document_id: report ? run.sheet_document_id : run.document_id }] : []),
  ]
}

/** The run's report as a Document, or its spreadsheet (`sheet`). */
export async function fetchReportDocument(sessionId: string, userId = 'default', options: RequestOptions = {}, sheet = false): Promise<ReportDocument> {
  const path = runPath(sessionId, userId, '/document')
  const raw = asRecord(await request(sheet ? `${path}&sheet=true` : path, options))
  return { title: asString(raw["title"]), content: asString(raw["content"]), document_id: asString(raw["document_id"]) || null }
}

/** Record the Document the report, or the spreadsheet (`sheet`), was saved as on the run. */
export async function saveReportDocument(
  sessionId: string,
  documentId: string,
  userId = 'default',
  options: RequestOptions = {},
  previous?: DeepResearchSnapshot,
  sheet = false,
): Promise<DeepResearchSnapshot> {
  const raw = await request(runPath(sessionId, userId, '/document'), options, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document_id: documentId, sheet }),
  })
  return normalizeDeepResearchSnapshot(raw, previous)
}

export async function deleteDeepResearchRun(sessionId: string, userId = 'default', options: RequestOptions = {}): Promise<void> {
  await request(runPath(sessionId, userId), options, { method: 'DELETE' })
}

/** Read the run's events after `options.after` until the run ends (`finished`) or the stream closes. */
export async function streamDeepResearchEvents(
  sessionId: string,
  userId = 'default',
  options: StreamDeepResearchOptions,
): Promise<{ finished: boolean; lastSequence: number }> {
  const fetcher = options.fetcher ?? fetch
  const params = new URLSearchParams({ user_id: userId || 'default', after: String(Math.max(0, options.after ?? 0)) })
  const response = await fetcher(
    `${resolveBase(options.baseUrl)}/deep-research/runs/${encodeURIComponent(sessionId)}/events?${params}`,
    { credentials: 'include', headers: { Accept: 'text/event-stream' }, ...(options.signal ? { signal: options.signal } : {}) },
  )
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${await response.text()}`)
  if (!response.body) throw new Error('Squad SSE response has no body')

  let finished = false
  let lastSequence = options.after ?? 0
  const parser = new DeepResearchSSEParser(
    (event) => {
      lastSequence = Math.max(lastSequence, event.sequence)
      options.onEvent(event)
    },
    () => {
      finished = true
    },
  )
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  try {
    while (!finished) {
      const { value, done } = await reader.read()
      if (done) {
        parser.push(decoder.decode(), true)
        break
      }
      parser.push(decoder.decode(value, { stream: true }))
    }
  } finally {
    await reader.cancel().catch(() => undefined)
  }
  return { finished, lastSequence }
}
