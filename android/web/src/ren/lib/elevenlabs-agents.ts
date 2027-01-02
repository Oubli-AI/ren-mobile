/**
 * The owner's two ElevenLabs agents, which the agent panel talks to directly with ElevenLabs' own SDK
 * (`@elevenlabs/react`), as Oubli mobile does with the Android SDK: the text agent while typing, the voice agent while
 * talking. ElevenLabs is the panel's default configuration; every other provider keeps the backend's agents and
 * Gemini Live for voice.
 *
 * Pure (no `@/` imports), so `node --experimental-strip-types --test` runs the colocated test.
 */

import { z } from 'zod'

/** The provider id the model picker shows for the ElevenLabs agents, and their one "model". */
export const ELEVENLABS_PROVIDER = 'elevenlabs'
export const ELEVENLABS_MODEL = 'ElevenLabs'

/** The text agent answers what a person types, the voice agent what they say. */
export type ElevenLabsKind = 'text' | 'voice'
export const AGENT_IDS: Record<ElevenLabsKind, string> = {
  text: 'agent_9601m623qa72ffs9cyy3ezc0p6tb',
  voice: 'agent_2901m620nzwrev2r7ekqpydcxe25',
}

/** The actions the agents ask approval for; their prompts read each as `perm_<action>`. */
const PERMISSIONS = ['use_apps', 'send_messages', 'read_messages', 'purchases', 'install_apps', 'cloud_coding', 'deploy', 'create_music'] as const

/**
 * The session's dynamic variables: the user's id and every `perm_*` as "prompt" (asks first), since the desktop has
 * no Permissions page. The agents' tools require all of them, and ElevenLabs ends a session that lacks one.
 */
export function sessionVariables(userId: string): Record<string, string> {
  return { user_id: userId, ...Object.fromEntries(PERMISSIONS.map((action) => [`perm_${action}`, 'prompt'])) }
}

/** The Oubli browser tools defined on both agents as client tools, answered by the desktop's own tabs. */
export const BROWSER_TOOLS = ['browser_tabs', 'browser_open', 'browser_navigate', 'browser_back', 'browser_forward', 'browser_reload',
  'browser_select', 'browser_close', 'browser_read', 'browser_click', 'browser_type', 'browser_scroll'] as const

/** `request_approval`'s answer, as Oubli mobile gives it. */
export function approvalResult(approved: boolean): string {
  return JSON.stringify({ approved, remember_decision: false })
}

const settingsSchema = z.object({
  llm: z.string(),
  reasoning_effort: z.string().nullable(),
  service_tier: z.string(),
  backup_llm_config: z.discriminatedUnion('preference', [
    z.object({ preference: z.literal('default') }),
    z.object({ preference: z.literal('disabled') }),
    z.object({ preference: z.literal('override'), order: z.array(z.string()) }),
  ]),
  cascade_timeout_seconds: z.number(),
  realtime_model: z.string().nullable(),
})
/** What a person picks for an agent, under ElevenLabs' own names. */
export type ElevenLabsSettings = z.infer<typeof settingsSchema>

const modelSchema = z.object({
  llm: z.string(),
  is_checkpoint: z.boolean(),
  max_context_limit: z.number(),
  supports_image_input: z.boolean(),
  available_reasoning_efforts: z.array(z.string()).nullish(),
  available_service_tiers: z.array(z.string()),
  /** Who bills a model that ElevenLabs runs at its maker's own address, xAI for Grok. */
  billed_by: z.string().nullish(),
})
export type ElevenLabsModel = z.infer<typeof modelSchema>

/** One agent in the model picker (`GET /elevenlabs/{kind}`): what it can run on, the owner's settings and the person's. */
export const agentSchema = z.object({
  models: z.array(modelSchema),
  realtime: z.array(z.string()),
  default: settingsSchema,
  mine: settingsSchema,
})
export type ElevenLabsAgent = z.infer<typeof agentSchema>

/** What opens a conversation on a person's own version of an agent (`GET /elevenlabs/{kind}/session`). */
export const sessionSchema = z.union([z.object({ signedUrl: z.string() }), z.object({ conversationToken: z.string() })])
export type ElevenLabsSession = z.infer<typeof sessionSchema>

/** ElevenLabs' realtime models, as its docs name and describe them (elevenlabs.io/docs/eleven-agents/customization/realtime-models). */
export const REALTIME_MODELS: Partial<Record<string, { name: string; about: string }>> = {
  eleven_realtime_v1_max: { name: 'Eleven Realtime v1 Max', about: 'Reasons before it responds, for complex instructions and multi-step tool use. Costs more.' },
  eleven_realtime_v1_mini: { name: 'Eleven Realtime v1 Mini', about: 'Lowest latency and cost.' },
}

/** The shortest and longest wait before a backup steps in that ElevenLabs takes, in seconds. */
export const BACKUP_WAIT = { min: 2, max: 15 } as const

/** What an agent runs on: its realtime model, else its LLM. */
export const modelInUse = (settings: ElevenLabsSettings): string => settings.realtime_model ?? settings.llm

export const sameSettings = (a: ElevenLabsSettings, b: ElevenLabsSettings): boolean => JSON.stringify(a) === JSON.stringify(b)

/** A model's reasoning levels, least first. Models always think (Tim, 2026-12-04), so off and next to off aren't offered. */
export const levelsOf = (model: ElevenLabsModel | undefined): string[] =>
  (model?.available_reasoning_efforts ?? []).filter((level) => level !== 'none' && level !== 'minimal')

/** The backups a person put in their own order. */
export const backupsOf = ({ backup_llm_config: backups }: ElevenLabsSettings): string[] => backups.preference === 'override' ? backups.order : []

/** Backups for a model: it doesn't back itself up, as long as another one does. */
export const backupsFor = (id: string, order: string[]): string[] => order.some((llm) => llm !== id) ? order.filter((llm) => llm !== id) : order

/**
 * A person's settings with another model. The owner's model comes with the owner's level and speed. Any other keeps the
 * person's where it has them, and always gets a level, since ElevenLabs runs some models without thinking when none is
 * set: the highest for the text agent, as the owner's has, the lowest for a voice that has to answer at once
 * (elevenlabs.io/docs/eleven-agents/customization/llm). Backups the person never changed stay the owner's, and those step
 * in where ElevenLabs picks none itself: for a model at its maker's own address
 * (elevenlabs.io/docs/eleven-agents/customization/llm/llm-cascading#custom-llms).
 */
export function withModel({ models, realtime, default: owners, mine }: ElevenLabsAgent, kind: ElevenLabsKind, id: string): ElevenLabsSettings {
  const theirs = backupsOf(owners)
  const order = String(backupsOf(mine)) === String(backupsFor(modelInUse(mine), theirs)) ? theirs : backupsOf(mine)
  const kept: ElevenLabsSettings = mine.backup_llm_config.preference === 'override'
    ? { ...mine, backup_llm_config: { preference: 'override', order: backupsFor(id, order) } } : mine
  if (id === modelInUse(owners)) {
    return { ...kept, llm: owners.llm, reasoning_effort: owners.reasoning_effort, service_tier: owners.service_tier, realtime_model: owners.realtime_model }
  }
  if (realtime.includes(id)) return { ...kept, realtime_model: id }
  const model = models.find(({ llm }) => llm === id)
  const levels = levelsOf(model)
  const level = levels.find((name) => name === mine.reasoning_effort) ?? levels.at(kind === 'voice' ? 0 : -1) ?? null
  const tier = model?.available_service_tiers.includes(mine.service_tier) ? mine.service_tier : 'standard'
  const backups: ElevenLabsSettings['backup_llm_config'] = model?.billed_by && mine.backup_llm_config.preference === 'default'
    ? { preference: 'override', order: backupsFor(id, theirs) } : kept.backup_llm_config
  return { ...kept, llm: id, reasoning_effort: level, service_tier: tier, backup_llm_config: backups, realtime_model: null }
}

/** A person's settings with a model tapped among the backups: last in their own order, or out of it. None left is off. */
export function withBackup(settings: ElevenLabsSettings, id: string): ElevenLabsSettings {
  const order = backupsOf(settings)
  const next = order.includes(id) ? order.filter((llm) => llm !== id) : [...order, id]
  return { ...settings, backup_llm_config: next.length ? { preference: 'override', order: next } : { preference: 'disabled' } }
}
