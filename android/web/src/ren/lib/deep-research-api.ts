/**
 * Deep Research client: the REST and SSE calls of `agent/api/endpoints/deep_research.py`, and the
 * fold of the Strands stream events a run keeps (`filter_event` in `agent/api/core/deep_research.py`)
 * into the snapshot the page draws.
 *
 * The events are the SDK's own. A run is one lead agent: its `data`, `reasoningText`, `message` and
 * `tool_stream_event`. Its `graph` and `swarm` tools (`strands.vended_tools`) stream the graph's or
 * swarm's `multiagent_node_start`, `multiagent_node_stop`, `multiagent_handoff` and
 * `multiagent_node_cancel` there, with each node's events inside `multiagent_node_stream`. The
 * formation the page draws is the one the lead builds: each tool call's `nodes` and `edges`, or
 * `agents`.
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
export type SquadOutcome = 'report' | 'deck' | 'datagrid' | 'web_app' | 'website' | 'mobile_app'
export const SQUAD_OUTCOMES: readonly SquadOutcome[] = ['report', 'deck', 'datagrid', 'web_app', 'website', 'mobile_app']
/** The outcomes whose team writes a report (`REPORT_OUTCOMES` there). */
export const REPORT_OUTCOMES: readonly SquadOutcome[] = ['report', 'deck']
/** The outcomes OpenCode builds (`BUILD_OUTCOMES` there): offered only while Oubli's workspace computer is configured. */
export const BUILD_OUTCOMES: readonly SquadOutcome[] = ['web_app', 'website', 'mobile_app']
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

export type FormationNodeKind = 'graph' | 'swarm' | 'agent'

export interface FormationTopologyEdge {
  from: string
  to: string
}

export interface FormationTopologyNode {
  id: string
  label: string
  kind: FormationNodeKind
  skill?: string | undefined
  description?: string | undefined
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

export type DeepResearchRunStatus = 'running' | 'completed' | 'failed' | 'cancelled'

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

/** One entry of a `subagent` sub-agent's work, in the order it happened. */
export type DeepResearchSkillStep = DeepResearchTextPart | { id: string; kind: 'tool'; tool_id: string }

/** One entry of a formation agent's own work, in the order it happened; `pass` marks it starting again. */
export type DeepResearchActivityPart =
  | DeepResearchTextPart
  | { id: string; kind: 'skill'; skill_id: string }
  | { id: string; kind: 'pass'; pass: number }

/** One call of the built-in `subagent` tool and the sub-agent's work. */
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
}

export interface DeepResearchTraceEntry {
  id: string
  sequence: number
  kind: 'node' | 'handoff' | 'skill'
  title: string
  detail: string
  node_path: string[]
  status: string
  skill_id?: string
}

export interface DeepResearchSnapshot {
  session_id: string
  user_id: string
  query: string
  context: string
  title: string
  depth: ResearchDepth
  /** Null for a run saved before outcomes, which ran the whole formation. */
  outcome: SquadOutcome | null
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
  /** The lead and the graphs and swarms it started, as its tool calls declared them. */
  formation: FormationTopology
  /** Messages sent to the run's agents and whether each has read it. */
  steering?: SteeringRecord[] | undefined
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
  /** The app a build outcome's run listed under Applications, once it has. */
  application: Application | null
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
}

export interface StartDeepResearchInput {
  query: string
  user_id?: string | undefined
  context?: string | null | undefined
  depth?: ResearchDepth | undefined
  outcome?: SquadOutcome | undefined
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

export function nodePathKey(nodePath: readonly string[]): string {
  return nodePath.filter(Boolean).join('/')
}

export function humanizeIdentifier(id: string): string {
  return id
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim()
}

function inputPreview(input: unknown): string {
  const obj = asRecord(input)
  for (const key of ['query', 'url', 'task', 'path', 'command']) {
    const value = asString(obj[key]).trim()
    if (value) return `${key}: ${value.slice(0, 200)}`
  }
  try {
    return JSON.stringify(input ?? {}).slice(0, 220)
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

/** The lead agent's id in the formation: the run's root agent. */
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
    outcome: null,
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
    application: null,
    ...init,
  }
}

const RUN_STATUSES: readonly DeepResearchRunStatus[] = ['running', 'completed', 'failed', 'cancelled']

/** A run's `application` (`Application` in `agent/api/core/context_agent.py`). */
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

/** The lead runs as long as the run does. */
function leadSettled(
  nodes: Record<string, DeepResearchNodeSnapshot>,
  status: DeepResearchRunStatus,
): Record<string, DeepResearchNodeSnapshot> {
  const lead = nodes[LEAD_NODE_ID]
  if (!lead || status === 'running') return nodes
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
    outcome: SQUAD_OUTCOMES.find((value) => value === raw["outcome"]) ?? snapshot.outcome,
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
    application: raw["application"] === undefined ? snapshot.application : applicationOf(raw["application"]),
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
  if (message["role"] === 'assistant' && uses.length > 0) {
    const visibleUses = uses.filter((use) => !isSyntheticBackgroundGet(use))
    if (visibleUses.length === 0) return snapshot
    return withSkill(snapshot, path, id, (skill) => ({
      tools: [
        ...skill.tools,
        ...visibleUses.map((use) => ({
          id: asString(use["toolUseId"]),
          tool_name: asString(use["name"]),
          input: use["input"],
          input_preview: inputPreview(use["input"]),
          status: 'running' as const,
          output: '',
          output_preview: '',
        })),
      ],
      steps: [...skill.steps, ...visibleUses.map((use) => ({ id: `${stepId}:${asString(use["toolUseId"])}`, kind: 'tool' as const, tool_id: asString(use["toolUseId"]) }))],
    }))
  }
  if (message["role"] === 'user' && results.length > 0) {
    const byId = new Map(results.map((result) => [asString(result["toolUseId"]), result]))
    const settlements = new Map<string, NonNullable<ReturnType<typeof parseBackgroundSettlement>>>()
    for (const result of results) {
      const settled = parseBackgroundSettlement(result["content"])
      if (settled && BACKGROUND_TERMINAL.has(settled.status)) {
        settlements.set(settled.toolUseId, settled)
      }
    }
    return withSkill(snapshot, path, id, (skill) => ({
      tools: skill.tools.map((tool) => {
        const settled = settlements.get(tool.id)
        if (settled) {
          return {
            ...tool,
            status: settled.status === 'completed' ? 'completed' : 'failed',
            output: settled.output,
            output_preview: settled.output.slice(0, 300),
          }
        }
        const result = byId.get(tool.id)
        if (!result || isBackgroundDispatch(result["content"])) return tool
        const output = blocksText(result["content"])
        return { ...tool, status: result["status"] === 'error' ? 'failed' : 'completed', output, output_preview: output.slice(0, 300) }
      }),
    }))
  }
  return snapshot
}

function foldAgentMessage(snapshot: DeepResearchSnapshot, path: string[], message: Json, seq: number): DeepResearchSnapshot {
  const { uses, results } = messageTools(message)
  let next = snapshot
  if (message["role"] === 'assistant') {
    for (const use of uses.filter((item) => item["name"] === 'subagent')) {
      const id = asString(use["toolUseId"])
      const input = asRecord(use["input"])
      const task = asString(input["task"])
      next = withSkill(next, path, id, () => ({ skill_name: asString(input["agent_type"]) || 'subagent', task }))
      next = withNode(next, path, (node) => ({ activity: [...node.activity, { id: `skill:${id}`, kind: 'skill', skill_id: id }] }))
      next = { ...next, trace: trace(next, { sequence: seq, kind: 'skill', title: 'subagent', detail: task, node_path: path, status: 'running', skill_id: id }) }
    }
    const text = blocksText(message["content"])
    if (text) next = withNode(next, path, () => ({ output_preview: text.slice(0, 600) }))
  }
  if (message["role"] === 'user') {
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
        summary: summary.slice(0, 600),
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

/** The formation with `member` in the level at `scope` (and an edge to it from `from`), once. */
function withMember(snapshot: DeepResearchSnapshot, scope: readonly string[], member: FormationTopologyNode, from?: string): DeepResearchSnapshot {
  const level = changeLevel({ members: snapshot.formation.nodes, edges: snapshot.formation.edges }, scope, (current) => ({
    members: current.members.some((item) => item.id === member.id) ? current.members : [...current.members, member],
    edges:
      from && !current.edges.some((edge) => edge.from === from && edge.to === member.id)
        ? [...current.edges, { from, to: member.id }]
        : current.edges,
  }))
  return { ...snapshot, formation: { ...snapshot.formation, nodes: level.members, edges: level.edges } }
}

/** The tools `make_graph` and `make_swarm` name `graph` and `swarm`. */
const FORMATION_TOOLS = new Map<string, FormationNodeKind>([
  ['graph', 'graph'],
  ['swarm', 'swarm'],
])

/** A `graph` call's `nodes` and `edges`, or a `swarm` call's `agents`, as one formation. */
function formationOf(toolUse: Json, kind: FormationNodeKind): FormationTopologyNode {
  const input = asRecord(toolUse["input"])
  const children = asArray(kind === 'graph' ? input["nodes"] : input["agents"])
    .map(asRecord)
    .flatMap((spec): FormationTopologyNode[] => {
      const name = asString(spec["name"]).trim()
      const instructions = asString(spec["instructions"])
      return name ? [{ id: name, label: humanizeIdentifier(name), kind: 'agent', ...(instructions ? { description: instructions } : {}) }] : []
    })
  const edges = asArray(input["edges"])
    .map(asRecord)
    .map((edge) => ({ from: asString(edge["from_node"]), to: asString(edge["to_node"]) }))
    .filter((edge) => edge.from && edge.to)
  const task = asString(input["task"])
  return {
    id: asString(toolUse["toolUseId"]),
    label: kind === 'graph' ? 'Graph' : 'Swarm',
    kind,
    ...(task ? { description: task } : {}),
    children,
    edges,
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
  if (toolName === 'subagent') return foldSubagentEvent(snapshot, path, asString(toolUse["toolUseId"]), data, seq)
  const kind = FORMATION_TOOLS.get(toolName)
  if (!kind) return snapshot
  // The formation sits beside the agent that started it, after it; its nodes' events nest under it.
  const formation = formationOf(toolUse, kind)
  const scope = path.slice(0, -1)
  const started = withMember(snapshot, scope, formation, path[path.length - 1])
  return foldEvent(started, [...scope, formation.id], data, seq)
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
  const next = withNode(snapshot, path, () => ({
    status,
    execution_time_ms: asNumber(result["execution_time"]),
    error: nodeResultError(result),
  }))
  return {
    ...next,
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
      return {
        ...snapshot,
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
      // An event with no `type` at the top is the lead's own.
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

async function request(path: string, options: RequestOptions, init: RequestInit = {}): Promise<unknown> {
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

const runPath = (sessionId: string, userId: string, suffix = '') =>
  `/runs/${encodeURIComponent(sessionId)}${suffix}?${new URLSearchParams({ user_id: userId || 'default' })}`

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
    outcomes: asArray(raw["outcomes"]).filter((value): value is SquadOutcome => SQUAD_OUTCOMES.some((outcome) => outcome === value)),
  }
}

export async function startDeepResearchRun(input: StartDeepResearchInput, options: RequestOptions = {}): Promise<DeepResearchSnapshot> {
  const body = {
    query: input.query.trim(),
    user_id: input.user_id || 'default',
    depth: input.depth ?? DEFAULT_RESEARCH_DEPTH,
    outcome: input.outcome ?? DEFAULT_SQUAD_OUTCOME,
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
  options: RequestOptions & { limit?: number } = {},
): Promise<DeepResearchSnapshot[]> {
  const params = new URLSearchParams({ user_id: userId || 'default', limit: String(options.limit ?? 50) })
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

/** The run's report as a Document page: its title and the editor's HTML, with workflows and figures in place. */
export interface ReportDocument {
  title: string
  content: string
  document_id: string | null
}

export async function fetchReportDocument(sessionId: string, userId = 'default', options: RequestOptions = {}): Promise<ReportDocument> {
  const raw = asRecord(await request(runPath(sessionId, userId, '/document'), options))
  return { title: asString(raw["title"]), content: asString(raw["content"]), document_id: asString(raw["document_id"]) || null }
}

/** Record the Document the report was saved as on the run. */
export async function saveReportDocument(
  sessionId: string,
  documentId: string,
  userId = 'default',
  options: RequestOptions = {},
  previous?: DeepResearchSnapshot,
): Promise<DeepResearchSnapshot> {
  const raw = await request(runPath(sessionId, userId, '/document'), options, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document_id: documentId }),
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
