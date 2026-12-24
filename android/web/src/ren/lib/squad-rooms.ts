/**
 * Squad's live rooms (`agent/api/core/rooms.py`): the episode and the round table a run made, the pass to a room, the
 * people invited to one, and the conversation as it is spoken. No React, so node:test can run it.
 */
import { request, runPath, type RequestOptions } from './deep-research-api.ts'

/** The podcast's hosts answering the listener, the episode played in a room, or the round table. */
export type RoomKind = 'podcast' | 'screening' | 'round_table'

export interface RoomPass { url: string; token: string }
export interface Speaker { name: string; voice: string; about: string; position?: string; /** Who they are on the stage. */ character?: string }
export interface Evidence { id: string; claim: string; source: string; url: string }
export interface EpisodeLine { host: string; text: string; file: string }
export interface Episode { title: string; hosts: Speaker[]; lines: EpisodeLine[]; evidence: Evidence[] }
export interface RoundTable { topic: string; moderator: Speaker; experts: Speaker[]; questions: string[]; evidence: Evidence[] }
export interface Said { speaker: string; text: string; at: number; person: boolean }
export interface Invitation { session_id: string; invited_by: string; title: string; rooms: RoomKind[] }

type Json = Record<string, unknown>
const record = (value: unknown): Json => (value !== null && typeof value === 'object' && !Array.isArray(value) ? Object.fromEntries(Object.entries(value)) : {})
const list = (value: unknown): Json[] => (Array.isArray(value) ? value.map(record) : [])
const text = (value: unknown): string => (typeof value === 'string' ? value : '')

const speakerOf = (raw: Json): Speaker => ({
  name: text(raw["name"]), voice: text(raw["voice"]), about: text(raw["about"]), ...(raw["position"] ? { position: text(raw["position"]) } : {}),
  ...(raw["character"] ? { character: text(raw["character"]) } : {}),
})
const evidenceOf = (raw: Json): Evidence => ({ id: text(raw["id"]), claim: text(raw["claim"]), source: text(raw["source"]), url: text(raw["url"]) })

export const episodeOf = (raw: unknown): Episode => {
  const saved = record(raw)
  return {
    title: text(saved["title"]),
    hosts: list(saved["hosts"]).map(speakerOf),
    lines: list(saved["lines"]).map((line) => ({ host: text(line["host"]), text: text(line["text"]), file: text(line["file"]) })),
    evidence: list(saved["evidence"]).map(evidenceOf),
  }
}

export const roundTableOf = (raw: unknown): RoundTable => {
  const saved = record(raw)
  return {
    topic: text(saved["topic"]),
    moderator: speakerOf(record(saved["moderator"])),
    experts: list(saved["experts"]).map(speakerOf),
    questions: Array.isArray(saved["questions"]) ? saved["questions"].map(text) : [],
    evidence: list(saved["evidence"]).map(evidenceOf),
  }
}

export const transcriptOf = (raw: unknown): Said[] =>
  list(record(raw)["said"]).map((said) => ({
    speaker: text(said["speaker"]), text: text(said["text"]), at: typeof said["at"] === 'number' ? said["at"] : 0, person: said["person"] === true,
  }))

const ROOM_FOLDER: Record<RoomKind, string> = { podcast: 'podcast', screening: 'podcast', round_table: 'round_table' }

/** A file the run made, by its path in the run's workspace; null when it isn't there. */
async function artifact(sessionId: string, path: string, options: RequestOptions): Promise<unknown> {
  try {
    return await request(`/runs/${encodeURIComponent(sessionId)}/artifacts/${path}`, options)
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('HTTP 404')) return null
    throw error
  }
}

export async function fetchEpisode(sessionId: string, options: RequestOptions = {}): Promise<Episode | null> {
  const saved = await artifact(sessionId, 'podcast/episode.json', options)
  return saved === null ? null : episodeOf(saved)
}

export async function fetchRoundTable(sessionId: string, options: RequestOptions = {}): Promise<RoundTable | null> {
  const saved = await artifact(sessionId, 'round_table/table.json', options)
  return saved === null ? null : roundTableOf(saved)
}

/** What was said in the room so far, as its worker keeps it. */
export const fetchTranscript = async (sessionId: string, kind: RoomKind, options: RequestOptions = {}): Promise<Said[]> =>
  transcriptOf(await artifact(sessionId, `${ROOM_FOLDER[kind]}/${kind}.transcript.json`, options))

/** Who asks for a room: the run's owner by id, or an invited account by its session. */
export type Caller = { userId: string; name: string } | { accessToken: string; name: string }

const JSON_HEADERS = { 'Content-Type': 'application/json' }

export async function joinRoom(sessionId: string, kind: RoomKind, caller: Caller, options: RequestOptions = {}): Promise<RoomPass> {
  const owner = 'userId' in caller
  const pass = record(await request(
    owner ? runPath(sessionId, caller.userId, `/rooms/${kind}`) : `/invitations/${encodeURIComponent(sessionId)}/rooms/${kind}`,
    options,
    {
      method: 'POST',
      headers: owner ? JSON_HEADERS : { ...JSON_HEADERS, Authorization: `Bearer ${caller.accessToken}` },
      body: JSON.stringify({ name: caller.name }),
    },
  ))
  return { url: text(pass["url"]), token: text(pass["token"]) }
}

const ROOM_KINDS: readonly RoomKind[] = ['podcast', 'screening', 'round_table']

export async function fetchInvitations(accessToken: string, options: RequestOptions = {}): Promise<Invitation[]> {
  const answer = record(await request('/invitations', options, { headers: { Authorization: `Bearer ${accessToken}` } }))
  return list(answer["invitations"]).map((raw) => {
    const rooms = Array.isArray(raw["rooms"]) ? raw["rooms"] : []
    return {
      session_id: text(raw["session_id"]), invited_by: text(raw["invited_by"]), title: text(raw["title"]),
      rooms: ROOM_KINDS.filter((kind) => rooms.includes(kind)),
    }
  })
}

const guestsOf = (raw: unknown): string[] => {
  const guests = record(raw)["guests"]
  return Array.isArray(guests) ? guests.map(text) : []
}

export const inviteGuest = async (sessionId: string, userId: string, email: string, invitedBy: string, options: RequestOptions = {}): Promise<string[]> =>
  guestsOf(await request(runPath(sessionId, userId, '/guests'), options, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ email, invited_by: invitedBy }) }))

export const removeGuest = async (sessionId: string, userId: string, email: string, options: RequestOptions = {}): Promise<string[]> =>
  guestsOf(await request(runPath(sessionId, userId, `/guests/${encodeURIComponent(email)}`), options, { method: 'DELETE' }))

/** One piece of a turn as LiveKit streams it (`lk.transcription`): a segment's text so far, and who has spoken it. */
export interface Heard { segment: string; speaker: string; person: boolean; text: string; at: number }

/** The conversation: what was said before, then each segment heard since, in its latest words. */
export function conversation(before: readonly Said[], heard: readonly Heard[]): Array<Said & { id: string }> {
  const segments = new Map<string, Heard>()
  for (const piece of heard) segments.set(piece.segment, { ...piece, at: segments.get(piece.segment)?.at ?? piece.at })
  return [
    ...before.map((said, index) => ({ ...said, id: `before-${index}` })),
    ...[...segments.values()].filter((piece) => piece.text.trim()).sort((a, b) => a.at - b.at)
      .map(({ segment, ...said }) => ({ ...said, id: segment })),
  ]
}

/** What was said without its citations, and the evidence cited, in order. A citation still arriving is left out. */
export function citations(said: string, evidence: readonly Evidence[]): { text: string; cited: Evidence[] } {
  const cited: Evidence[] = []
  const words = said.replace(/\s*\[([A-Za-z0-9_-]+)\]/g, (whole, id: string) => {
    const found = evidence.find((item) => item.id === id)
    if (!found) return whole
    if (!cited.includes(found)) cited.push(found)
    return ''
  })
  return { text: words.replace(/\s*\[[A-Za-z0-9_-]*$/, '').replaceAll('**', ''), cited }
}

const sentences = new Intl.Segmenter('en', { granularity: 'sentence' })

/** The sentence being said, in words that are still arriving. */
export const lastSentence = (said: string): string => [...sentences.segment(said.trim())].at(-1)?.segment.trim() ?? ''
