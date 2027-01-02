/**
 * What the owner's two ElevenLabs agents run on for the person here: every model ElevenLabs offers them, the owner's
 * settings, and the person's own picks. Oubli's server keeps a pick with ElevenLabs, on the person's own version of the agent
 * (agent/api/endpoints/elevenlabs_agents.py), so it follows their account to the phone. It is kept here too, so the picker
 * opens at once and a conversation knows whether it opens on the owner's agent or on the person's version of it.
 *
 * Imports are relative, so `node --experimental-strip-types --test` runs the colocated test.
 */
import { z } from 'zod'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { API_BASE_URL } from '../lib/api-base.ts'
import {
  agentSchema, sameSettings, sessionSchema, type ElevenLabsAgent, type ElevenLabsKind, type ElevenLabsSession, type ElevenLabsSettings,
} from '../lib/elevenlabs-agents.ts'

interface ElevenLabsState {
  /** Whose picks these are. */
  userId: string
  agents: Partial<Record<ElevenLabsKind, ElevenLabsAgent>>
  /** Why an agent's models could not be read or a pick was not kept, in ElevenLabs' own words where it gave them. */
  errors: Partial<Record<ElevenLabsKind, string>>
  load: (kind: ElevenLabsKind, userId: string) => Promise<void>
  /** Keeps a pick. It shows at once, and goes back to what ElevenLabs has when ElevenLabs refuses it. */
  save: (kind: ElevenLabsKind, userId: string, settings: ElevenLabsSettings) => Promise<void>
  /** When the picks made here have reached ElevenLabs. */
  saved: (kind: ElevenLabsKind) => Promise<void>
  /** What opens a conversation on the person's own version; null for someone who picked nothing, who gets the owner's agent. */
  session: (kind: ElevenLabsKind, userId: string) => Promise<ElevenLabsSession | null>
}

const refusal = z.object({ detail: z.string() })

async function ask(kind: ElevenLabsKind, path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(`${API_BASE_URL}/elevenlabs/${kind}${path}`, { credentials: 'include', ...init })
  if (response.ok) return response
  const said = refusal.safeParse(await response.json().catch(() => null))
  throw new Error(said.success ? said.data.detail : `Request failed (HTTP ${response.status}). Please retry.`)
}
const as = (userId: string) => `?user_id=${encodeURIComponent(userId)}`
const reason = (error: unknown) => error instanceof Error ? error.message : String(error)

/** Picks go out one after another, so ElevenLabs ends up with the last one, and a conversation waits for it. */
const saving: Record<ElevenLabsKind, Promise<void>> = { text: Promise.resolve(), voice: Promise.resolve() }
const picks: Record<ElevenLabsKind, number> = { text: 0, voice: 0 }

export const useElevenLabsStore = create<ElevenLabsState>()(persist((set, get) => {
  const fail = (kind: ElevenLabsKind, message: string) => set(({ errors }) => ({ errors: { ...errors, [kind]: message } }))
  const keep = (kind: ElevenLabsKind, agent: ElevenLabsAgent) => set(({ agents }) => ({ agents: { ...agents, [kind]: agent } }))
  const read = async (kind: ElevenLabsKind, userId: string) => {
    if (get().userId !== userId) set({ userId, agents: {}, errors: {} })
    const before = picks[kind]
    try {
      const loaded = agentSchema.parse(await (await ask(kind, as(userId))).json())
      if (get().userId !== userId) return
      // A pick made while this was on its way is the newer one.
      keep(kind, { ...loaded, mine: before === picks[kind] ? loaded.mine : get().agents[kind]?.mine ?? loaded.mine })
      fail(kind, '')
    } catch (error) {
      if (get().userId === userId) fail(kind, reason(error))
    }
  }
  return {
    userId: '',
    agents: {},
    errors: {},
    load: async (kind, userId) => {
      await saving[kind]
      await read(kind, userId)
    },
    save: (kind, userId, settings) => {
      const agent = get().agents[kind]
      if (!agent || sameSettings(agent.mine, settings)) return saving[kind]
      const pick = ++picks[kind]
      keep(kind, { ...agent, mine: settings })
      fail(kind, '')
      saving[kind] = saving[kind].then(async () => {
        // Of several picks made in a row, only the last goes out.
        if (pick !== picks[kind]) return
        try {
          await ask(kind, '', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ user_id: userId, settings }) })
        } catch (error) {
          if (pick !== picks[kind]) return
          keep(kind, agent)
          await read(kind, userId)
          fail(kind, reason(error))
        }
      })
      return saving[kind]
    },
    saved: (kind) => saving[kind],
    session: async (kind, userId) => {
      await saving[kind]
      if (get().userId !== userId || !get().agents[kind]) await read(kind, userId)
      const agent = get().agents[kind]
      if (!agent || sameSettings(agent.mine, agent.default)) return null
      return sessionSchema.parse(await (await ask(kind, `/session${as(userId)}`)).json())
    },
  }
}, { name: 'oubli-elevenlabs-agents', version: 1, partialize: ({ userId, agents }) => ({ userId, agents }) }))

// The shortcut's prompt window and the main window share the picks.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === useElevenLabsStore.persist.getOptions().name) void useElevenLabsStore.persist.rehydrate()
  })
}
