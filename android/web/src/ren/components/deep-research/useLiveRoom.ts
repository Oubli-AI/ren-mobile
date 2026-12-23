/**
 * One of Squad's live rooms over LiveKit: joining it, who is there, and the button to speak. The speakers are one
 * participant, `agent/rooms/worker.py`, whose `oubli.floor` attribute names who has the floor: a speaker, the person
 * talking, or nobody. The worker sets it once it can answer, so a room is ready when it is there.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParticipantAttributes, useRemoteParticipants, useTranscriptions } from '@livekit/components-react'
import { ConnectionState, Room, RoomEvent, type RemoteParticipant } from 'livekit-client'
import type { Heard, RoomPass } from '@/lib/squad-rooms'

const FLOOR = 'oubli.floor'
/** Its value when nobody has the floor (`NOBODY` in `agent/rooms/cast.py`). */
const NOBODY = '-'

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
      else reject(new Error('The room closed.'))
    }
    room.on(RoomEvent.ParticipantAttributesChanged, settle).on(RoomEvent.ParticipantConnected, settle).on(RoomEvent.Disconnected, settle)
    settle()
  })
}

export type Turn = 'idle' | 'opening' | 'speaking' | 'sending'

export interface LiveRoom {
  room: Room
  /** Between joining and leaving, or the room closing. */
  joined: boolean
  joining: boolean
  error: string | null
  turn: Turn
  enter: () => Promise<void>
  leave: () => Promise<void>
  /** Stop whoever is speaking and listen to this person; `line` is the episode's line their player stopped in. */
  startTurn: (line?: number) => Promise<void>
  /** This person is done: the speakers answer. The words they were heard to say, empty when there were none. */
  endTurn: () => Promise<string>
}

const reasonOf = (error: unknown) => (error instanceof Error ? error.message : 'The room could not be opened.')

export function useLiveRoom(join: () => Promise<RoomPass>): LiveRoom {
  const room = useMemo(() => new Room(), [])
  const [joined, setJoined] = useState(false)
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [turn, setTurn] = useState<Turn>('idle')
  const joinRef = useRef(join)
  joinRef.current = join

  useEffect(() => {
    const closed = () => {
      setJoined(false)
      setTurn('idle')
    }
    room.on(RoomEvent.Disconnected, closed)
    return () => {
      room.off(RoomEvent.Disconnected, closed)
      void room.disconnect()
    }
  }, [room])

  const enter = useCallback(async () => {
    if (room.state !== ConnectionState.Disconnected) return
    setJoining(true)
    setError(null)
    try {
      const pass = await joinRef.current()
      await room.connect(pass.url, pass.token)
      setJoined(true)
    } catch (failure) {
      setError(reasonOf(failure))
      throw failure
    } finally {
      setJoining(false)
    }
  }, [room])

  const leave = useCallback(() => room.disconnect(), [room])

  const startTurn = useCallback(async (line?: number) => {
    setTurn('opening')
    setError(null)
    try {
      await enter()
      const speakers = await speakersReady(room)
      await room.localParticipant.setMicrophoneEnabled(true)
      await room.localParticipant.performRpc({
        destinationIdentity: speakers.identity, method: 'start_turn', payload: JSON.stringify({ line: line ?? null }),
      })
      setTurn('speaking')
    } catch (failure) {
      await room.localParticipant.setMicrophoneEnabled(false)
      setTurn('idle')
      setError(reasonOf(failure))
      throw failure
    }
  }, [enter, room])

  const endTurn = useCallback(async () => {
    setTurn('sending')
    // Their voices may only play after a press, which this is (LiveKit's `startAudio`).
    void room.startAudio()
    try {
      const speakers = await speakersReady(room)
      return await room.localParticipant.performRpc({ destinationIdentity: speakers.identity, method: 'end_turn', payload: '' })
    } catch (failure) {
      setError(reasonOf(failure))
      throw failure
    } finally {
      await room.localParticipant.setMicrophoneEnabled(false)
      setTurn('idle')
    }
  }, [room])

  return { room, joined, joining, error, turn, enter, leave, startTurn, endTurn }
}

/** Who has the floor, inside a `RoomContext`: a speaker's name, a person's identity, '' for nobody, or undefined before the speakers are there. */
export function useFloor(): string | undefined {
  const speakers = useRemoteParticipants().find((participant) => participant.isAgent)
  const { attributes } = useParticipantAttributes(speakers ? { participant: speakers } : {})
  const floor = speakers ? attributes?.[FLOOR] : undefined
  return floor === NOBODY ? '' : floor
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
