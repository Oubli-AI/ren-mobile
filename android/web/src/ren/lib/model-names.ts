/**
 * A model's readable name and who makes it, both from its id: neither the providers' catalogues nor ElevenLabs' list
 * names them.
 *
 * Pure (no `@/` imports), so `node --experimental-strip-types --test` runs the colocated test.
 */

const SPECIAL_WORDS: Record<string, string> = { deepseek: 'DeepSeek', minimax: 'MiniMax', stepfun: 'StepFun' }
/** Written in capitals: abbreviations, and sizes ("35b" of parameters, "a3b" of them active). */
const CAPITALS = /^(?:cli|fim|glm|gpt|it|nvfp4|ocr|oss|tts|ttv|vl|xs|[ae]?\d+[bt])$/i
/** A model somebody tuned at Mistral: the model it comes from, whose it is, the day, and its job. */
const TUNED = /^ft:([^:]+):[^:]*:(\d{8}):.*$/
/** A fixed release's day at the end of an id: `-2026-04-23`, `@20251001`. */
const RELEASED = /[-@](\d{4})-?(\d{2})-?(\d{2})$/
/** Families ElevenLabs writes without the dot of their version ("qwen36-35b-a3b" is Qwen3.6 35B A3B). */
const DOTLESS = /^((?:qwen|glm-|deepseek-v|nemotron-)\d)(\d)(?=-|$)/

export function readableModelName(listed: string): string {
  const id = listed.replace(TUNED, '$1-tuned-$2')
  const released = RELEASED.exec(id)
  // Mistral lists Z.ai's models as "zai-glm-5-3", and DeepSeek's V4.1 as "deepseek-v4-1".
  const rawName = (id.includes('/') ? id.split('/').slice(1).join('/') : id).replace(RELEASED, '').replace(/^zai-/, '')
    .replace(DOTLESS, '$1.$2').replace(/(v\d)-(?=\d(?:-|$))/, '$1.')
  // ElevenLabs writes its ids with underscores ("music_v2_5").
  const words = rawName.replace(/(\d)_(?=\d)/g, '$1.').split(/[-_]/)
  const formatted: string[] = []
  for (let index = 0; index < words.length; index += 1) {
    const word = words[index] ?? ''
    const special = SPECIAL_WORDS[word.toLowerCase()]
    if (/^\d+$/.test(word) && /^\d+$/.test(words[index + 1] ?? '')) {
      const numericParts = [word]
      while (/^\d+$/.test(words[index + 1] ?? '')) numericParts.push(words[++index] ?? '')
      formatted.push(numericParts.join('.'))
    } else if (special) formatted.push(special)
    else if (CAPITALS.test(word)) formatted.push(word.toUpperCase())
    else formatted.push(word.charAt(0).toUpperCase() + word.slice(1))
  }
  if (released) formatted.push(released.slice(1).join('-'))
  return formatted.join(' ')
}

/** Who makes a model: their name, and their logo's id on models.dev (`ModelSelectorLogo`). */
export interface ModelMaker { id: string; name: string }

const MAKERS: readonly (readonly [RegExp, ModelMaker])[] = [
  [/^(gpt|openai)/, { id: 'openai', name: 'OpenAI' }],
  [/^(gemini|gemma|google)/, { id: 'google', name: 'Google' }],
  [/^(claude|anthropic)/, { id: 'anthropic', name: 'Anthropic' }],
  [/^(mistral|codestral|devstral|magistral|ministral|pixtral|voxtral)/, { id: 'mistral', name: 'Mistral' }],
  [/^(grok|xai|x-ai)/, { id: 'xai', name: 'xAI' }],
  [/^deepseek/, { id: 'deepseek', name: 'DeepSeek' }],
  [/^(qwen|alibaba)/, { id: 'alibaba', name: 'Qwen' }],
  [/^(glm|zai|z-ai|zhipu)/, { id: 'zai', name: 'Z.ai' }],
  [/^(kimi|moonshot)/, { id: 'moonshotai', name: 'Moonshot AI' }],
  [/^minimax/, { id: 'minimax', name: 'MiniMax' }],
  [/^(nemotron|nvidia)/, { id: 'nvidia', name: 'NVIDIA' }],
  [/^(llama|meta)/, { id: 'meta', name: 'Meta' }],
  [/^eleven/, { id: 'elevenlabs', name: 'ElevenLabs' }],
  [/^thinkingmachines/, { id: 'thinkingmachines', name: 'Thinking Machines' }],
]

/** The maker of a model: whoever its id names ("z-ai/glm-5.3-flash", "zai-glm-5-3-flash"), else the company it is listed under. */
export function makerOf(id: string, listedUnder = ''): ModelMaker {
  const owner = id.includes('/') ? id.slice(0, id.indexOf('/')) : ''
  for (const name of [owner || id.replace(/^ft:/, ''), listedUnder]) {
    const maker = MAKERS.find(([pattern]) => pattern.test(name.toLowerCase()))
    if (maker) return maker[1]
  }
  const other = owner || listedUnder || id
  const name = other.replace(/[-_]?ai$/i, '') || other
  return { id: other.toLowerCase(), name: name.length <= 3 ? name.toUpperCase() : readableModelName(name) }
}

/** Models in groups by maker, the one with most first. Makers of a single model share the last group, which names none. */
export function byMaker<T extends { maker: ModelMaker }>(models: readonly T[]): { maker: ModelMaker | null; models: T[] }[] {
  const made = new Map<string, T[]>()
  for (const model of models) made.set(model.maker.id, [...made.get(model.maker.id) ?? [], model])
  const groups = [...made.values()].filter((group) => group.length > 1).sort((a, b) => b.length - a.length)
  const single = [...made.values()].filter((group) => group.length === 1).flat()
  return [...groups.map((group) => ({ maker: group[0]?.maker ?? null, models: group })), ...single.length ? [{ maker: null, models: single }] : []]
}

/** A context window as people write it: 272K, 1M. */
export const contextSize = (tokens: number): string => tokens >= 1_000_000 ? `${Math.round(tokens / 100_000) / 10}M` : `${Math.round(tokens / 1000)}K`

/** A reasoning level or speed in words. */
export const levelName = (level: string): string => level === 'xhigh' ? 'Extra high' : level.charAt(0).toUpperCase() + level.slice(1)
