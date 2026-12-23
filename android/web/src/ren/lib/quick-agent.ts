/**
 * What the shortcut's prompt window (Control+Shift+Space, `src/QuickAgent.tsx`) hands the main window's Agent Panel: the
 * prompt, the context picked for it, the agent it is for and the model to run it on. It crosses two IPC hops, so the
 * main window reads it back with `parseQuickAgentRequest`.
 *
 * Pure (relative imports only) so node:test can run it.
 */
import type { AgentChoice, AgentKind } from './panel-agents.ts'
import { ATTACHMENT_KINDS, type PromptAttachment } from './prompt-attachments.ts'

export interface QuickAgentRequest {
  text: string
  attachments: PromptAttachment[]
  agent: AgentChoice
  selection: { model: string; provider: string; effort: string }
}

const AGENT_KINDS: readonly AgentKind[] = ['ron', 'specialist', 'project']

const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : null
const text = (value: unknown): string | null => typeof value === 'string' ? value : null
const optionalText = (value: unknown): string | undefined => typeof value === 'string' ? value : undefined

function agentKind(value: unknown): AgentKind | null {
  return AGENT_KINDS.find((kind) => kind === value) ?? null
}

function parseAgent(value: unknown): AgentChoice | null {
  const agent = record(value)
  const kind = agent ? agentKind(agent['kind']) : null
  const id = agent ? text(agent['id']) : null
  const name = agent ? text(agent['name']) : null
  if (!agent || !kind || id === null || name === null) return null
  return { kind, id, name, description: text(agent['description']) ?? '', model: optionalText(agent['model']) }
}

function parseAttachment(value: unknown): PromptAttachment | null {
  const item = record(value)
  const kind = item ? ATTACHMENT_KINDS.find((known) => known === item['kind']) : undefined
  const id = item ? text(item['id']) : null
  const title = item ? text(item['title']) : null
  const body = item ? text(item['text']) : null
  if (!item || !kind || id === null || title === null || body === null) return null
  return { id, kind, title, text: body, url: optionalText(item['url']), source: optionalText(item['source']) }
}

/** The request as sent, or null when any part of it is not one. */
export function parseQuickAgentRequest(value: unknown): QuickAgentRequest | null {
  const request = record(value)
  if (!request) return null
  const prompt = text(request['text'])
  const agent = parseAgent(request['agent'])
  const selection = record(request['selection'])
  const model = selection ? text(selection['model']) : null
  const provider = selection ? text(selection['provider']) : null
  const effort = selection ? text(selection['effort']) : null
  const list = Array.isArray(request['attachments']) ? request['attachments'] : null
  if (prompt === null || !agent || model === null || provider === null || effort === null || !list) return null
  const attachments = list.map(parseAttachment)
  const valid = attachments.filter((item): item is PromptAttachment => item !== null)
  if (valid.length !== attachments.length) return null
  return { text: prompt, attachments: valid, agent, selection: { model, provider, effort } }
}
