/**
 * One of Squad's live rooms over LiveKit: coming into it, who is there, and joining the conversation. The speakers are
 * one participant, `agent/rooms/worker.py`. Its `oubli.floor` attribute names the speaker who has the floor, or nobody;
 * the worker sets it once it can answer, so a room is ready when it is there. Its `oubli.guest` attribute names the
 * person in the conversation. Their microphone stays open: LiveKit hears when they are done and when they cut in.
 * When the speakers don't come or drop out, LiveKit says so (`useAgent`'s `failed`) and the room closes, so the next press opens a new one.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAgent, useParticipantAttributes, useRemoteParticipants, useSession, useTracks, useTranscriptions } from '@livekit/components-react'
import { ConnectionState, DisconnectReason, RemoteAudioTrack, Room, RoomEvent, TokenSource, Track, type RemoteParticipant } from 'livekit-client'
import type { Heard, RoomPass } from '@/lib/squad-rooms'

const FLOOR = 'oubli.floor'
const GUEST = 'oubli.guest'
/** Their value when there is none (`NOBODY` in `agent/rooms/cast.py`). */
const NOBODY = '-'
const NOT_THERE = 'The speakers aren’t there. Try again in a minute.'

const speakersOf = (room: Room): RemoteParticipant | undefined =>
  [...room.remoteParticipants.values()].find((participant) => participant.isAgent && participant.attributes[FLOOR] !== undefined)

/** The speakers, once they can answer. */
function speakersReady(room: Room): Promise<RemoteParticipant> {
  return new Promise((resolve, reject) => {
    const settle = () => {
      const speakers = speakersOf(room)
      if (!speakers && room.state !== ConnectionState.Disconnected) return
      room.off(RoomEvent.ParticipantAttributesChanged, settle).off(RoomEvent.ParticipantConnected, settle).off(RoomEvent.Disconnected, settle)
      if (speakers) resolve(speakers)
      else reject(new Error(NOT_THERE))
    }
    room.on(RoomEvent.ParticipantAttributesChanged, settle).on(RoomEvent.ParticipantConnected, settle).on(RoomEvent.Disconnected, settle)
    settle()
  })
}

/** This person's part in the conversation. */
export type Part = 'out' | 'joining' | 'in' | 'leaving'

export interface LiveRoom {
  room: Room
  /** Between joining and leaving, or the room closing. */
  joined: boolean
  joining: boolean
  error: string | null
  part: Part
  enter: () => Promise<void>
  leave: () => Promise<void>
  /** Join the conversation: whoever is speaking stops and welcomes them; `line` is the episode's line their player stopped in. */
  joinIn: (line?: number) => Promise<void>
  /** Step out of it: the table, or the episode, goes on. */
  stepOut: () => Promise<void>
}

const reasonOf = (error: unknown) => (error instanceof Error ? error.message : 'The room could not be opened.')

export function useLiveRoom(join: () => Promise<RoomPass>): LiveRoom {
  const room = useMemo(() => new Room(), [])
  const [joined, setJoined] = useState(false)
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [part, setPart] = useState<Part>('out')
  const joinRef = useRef(join)
  joinRef.current = join
  const passes = useMemo(() => TokenSource.literal(async () => {
    const pass = await joinRef.current()
    return { serverUrl: pass.url, participantToken: pass.token }
  }), [])
  const { state: speakers } = useAgent(useSession(passes, { room }))

  useEffect(() => {
    const closed = (reason?: DisconnectReason) => {
      if (reason !== DisconnectReason.CLIENT_INITIATED) setError('The room closed. Press to open it again.')
      setJoined(false)
      setPart('out')
    }
    // Whoever pressed last is the one the speakers listen to.
    const changed = (attributes: Record<string, string>) => {
      const guest = attributes[GUEST]
      if (guest === undefined || guest === room.localParticipant.identity) return
      void room.localParticipant.setMicrophoneEnabled(false)
      setPart('out')
    }
    room.on(RoomEvent.Disconnected, closed).on(RoomEvent.ParticipantAttributesChanged, changed)
    return () => {
      room.off(RoomEvent.Disconnected, closed).off(RoomEvent.ParticipantAttributesChanged, changed)
      void room.disconnect()
    }
  }, [room])

  useEffect(() => {
    if (speakers !== 'failed') return
    setError(NOT_THERE)
    void room.disconnect()
  }, [room, speakers])

  const enter = useCallback(async () => {
    if (room.state !== ConnectionState.Disconnected) return
    setJoining(true)
    setError(null)
    try {
      const pass = await passes.fetch()
      await room.connect(pass.serverUrl, pass.participantToken)
      setJoined(true)
    } catch (failure) {
      setError(reasonOf(failure))
      throw failure
    } finally {
      setJoining(false)
    }
  }, [passes, room])

  const leave = useCallback(() => room.disconnect(), [room])

  const joinIn = useCallback(async (line?: number) => {
    setPart('joining')
    setError(null)
    // Their voices may only play after a press, which this is (LiveKit's `startAudio`).
    void room.startAudio()
    try {
      await enter()
      const speakers = await speakersReady(room)
      await room.localParticipant.setMicrophoneEnabled(true)
      await room.localParticipant.performRpc({
        destinationIdentity: speakers.identity, method: 'join_in', payload: JSON.stringify({ line: line ?? null }),
      })
      setPart('in')
    } catch (failure) {
      await room.localParticipant.setMicrophoneEnabled(false)
      setPart('out')
      setError(reasonOf(failure))
      throw failure
    }
  }, [enter, room])

  const stepOut = useCallback(async () => {
    setPart('leaving')
    try {
      await room.localParticipant.setMicrophoneEnabled(false)
      const speakers = await speakersReady(room)
      await room.localParticipant.performRpc({ destinationIdentity: speakers.identity, method: 'step_out', payload: '' })
    } catch (failure) {
      setError(reasonOf(failure))
      throw failure
    } finally {
      setPart('out')
    }
  }, [room])

  return { room, joined, joining, error, part, enter, leave, joinIn, stepOut }
}

/** Who has the floor, inside a `RoomContext`: a speaker's name, '' for nobody, or undefined before the speakers are there. */
export function useFloor(): string | undefined {
  const speakers = useRemoteParticipants().find((participant) => participant.isAgent)
  const { attributes } = useParticipantAttributes(speakers ? { participant: speakers } : {})
  const floor = speakers ? attributes?.[FLOOR] : undefined
  return floor === NOBODY ? '' : floor
}

/** The speakers' voice, inside a `RoomContext`: one track for all of them. */
export function useVoice(): RemoteAudioTrack | undefined {
  const track = useTracks([Track.Source.Microphone]).find(({ participant }) => participant.isAgent)?.publication.track
  return track instanceof RemoteAudioTrack ? track : undefined
}

/** Who is in the conversation, inside a `RoomContext`: their identity, or '' for nobody. */
export function useGuest(): string {
  const speakers = useRemoteParticipants().find((participant) => participant.isAgent)
  const { attributes } = useParticipantAttributes(speakers ? { participant: speakers } : {})
  const guest = speakers ? attributes?.[GUEST] : undefined
  return guest === undefined || guest === NOBODY ? '' : guest
}

/** Everything heard since joining, inside a `RoomContext`. The speakers share a participant, so each segment keeps who had the floor when it began. */
export function useHeard(floor: string | undefined): Heard[] {
  const participants = useRemoteParticipants()
  const speaker = useRef(new Map<string, string>())
  return useTranscriptions().map((piece) => {
    const { identity } = piece.participantInfo
    const agent = participants.find((participant) => participant.identity === identity)?.isAgent ?? false
    const segment = piece.streamInfo.attributes?.['lk.segment_id'] ?? piece.streamInfo.id
    if (agent && floor && !speaker.current.has(segment)) speaker.current.set(segment, floor)
    return {
      segment, person: !agent, text: piece.text, at: piece.streamInfo.timestamp,
      speaker: agent ? speaker.current.get(segment) ?? '' : identity,
    }
  })
}
