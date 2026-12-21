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

export type MatrixPreset = 'vu' | 'loader' | 'pulse' | 'wave' | 'snake' | 'chevron_left' | 'chevron_right' | 'digit' | 'pattern'

/** What ElevenLabs UI's Matrix shows for the voice agent, in its own props. */
export interface MatrixShow {
  preset: MatrixPreset
  digit?: number | undefined
  pattern?: number[][] | undefined
  levels?: number[] | undefined
  brightness?: number | undefined
  fps?: number | undefined
  loop?: boolean | undefined
}

/** One band a column: the Matrix's presets and `vu` are 7 wide. */
export const MATRIX_BANDS = 7

/**
 * While the agent has chosen nothing the Matrix follows it: `loader` while the session connects, `snake` while one
 * of its tools runs, `vu` with its audio while it speaks, `pulse` while it listens.
 */
export function followVoice(state: { connecting: boolean; tools: number; speaking: boolean; levels: number[] }): MatrixShow {
  if (state.connecting) return { preset: 'loader' }
  if (state.tools > 0) return { preset: 'snake' }
  if (state.speaking) return { preset: 'vu', levels: state.levels }
  return { preset: 'pulse' }
}

/** The SDK's output frequency bytes (0-255, 100-8000 Hz) as the Matrix's `levels`: the mean of each of [bands] even chunks. */
export function frequencyLevels(bytes: ArrayLike<number>, bands = MATRIX_BANDS): number[] {
  const size = Math.floor(bytes.length / bands)
  if (size < 1) return Array.from({ length: bands }, () => 0)
  return Array.from({ length: bands }, (_, band) => {
    let sum = 0
    for (let index = band * size; index < (band + 1) * size; index++) sum += bytes[index] ?? 0
    return sum / size / 255
  })
}

const CHOSEN: readonly MatrixPreset[] = ['loader', 'pulse', 'wave', 'snake', 'chevron_left', 'chevron_right', 'digit', 'pattern']

const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
const finite = (value: unknown): number | undefined => typeof value === 'number' && Number.isFinite(value) ? value : undefined

/**
 * `matrix_show`'s parameters as what the Matrix shows: `null` for `preset: "voice"`, the Matrix following the voice
 * again, or a message saying what is wrong.
 */
export function chosenMatrix(parameters: unknown): { show: MatrixShow | null } | { error: string } {
  const input = record(parameters)
  const name = input['preset']
  if (name === 'voice') return { show: null }
  const preset = CHOSEN.find((item) => item === name)
  if (!preset) return { error: `Unknown preset "${String(name)}". Use one of: voice, ${CHOSEN.join(', ')}.` }
  const digit = finite(input['digit'])
  if (preset === 'digit' && (digit === undefined || !Number.isInteger(digit) || digit < 0 || digit > 9)) return { error: 'A digit preset needs digit, 0 to 9.' }
  const rows = Array.isArray(input['pattern']) ? input['pattern'] : undefined
  const pattern = rows?.map((row) => Array.isArray(row) ? row.map((cell) => Math.min(1, Math.max(0, finite(cell) ?? 0))) : [])
  if (preset === 'pattern' && !pattern?.length) return { error: 'A pattern preset needs pattern: rows of 0 to 1, at most 7 by 7.' }
  const fps = finite(input['fps'])
  return { show: {
    preset,
    digit: preset === 'digit' ? digit : undefined,
    pattern: preset === 'pattern' ? pattern : undefined,
    brightness: finite(input['brightness']),
    fps: fps !== undefined && fps > 0 ? fps : undefined,
    loop: typeof input['loop'] === 'boolean' ? input['loop'] : undefined,
  } }
}
