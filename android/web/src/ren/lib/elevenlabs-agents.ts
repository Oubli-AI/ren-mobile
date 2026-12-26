/**
 * The owner's two ElevenLabs agents, which the agent panel talks to directly with ElevenLabs' own SDK
 * (`@elevenlabs/react`), as Oubli mobile does with the Android SDK: the text agent while typing, the voice agent while
 * talking. ElevenLabs is the panel's default configuration; every other provider keeps the backend's agents and
 * Gemini Live for voice.
 *
 * Pure (no `@/` imports), so `node --experimental-strip-types --test` runs the colocated test.
 */

/** The provider id the model picker shows for the ElevenLabs agents, and their one "model". */
export const ELEVENLABS_PROVIDER = 'elevenlabs'
export const ELEVENLABS_MODEL = 'ElevenLabs'

export const TEXT_AGENT_ID = 'agent_9601m623qa72ffs9cyy3ezc0p6tb'
export const VOICE_AGENT_ID = 'agent_2901m620nzwrev2r7ekqpydcxe25'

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
export type BrowserToolName = typeof BROWSER_TOOLS[number]

/** `request_approval`'s answer, as Oubli mobile gives it. */
export function approvalResult(approved: boolean): string {
  return JSON.stringify({ approved, remember_decision: false })
}
