/**
 * A live room of Squad's, over LiveKit with Oubli's own screen: the round table, or the podcast played for everyone in
 * it. It shows the speakers and who has the floor, the people with their cameras, and what is said with the sources
 * behind each point. Anyone presses Speak: whoever is speaking stops and welcomes them, and they just talk.
 */
import { useEffect, useState } from 'react'
import { RoomAudioRenderer, RoomContext, StartAudio, VideoTrack, useLocalParticipant, useParticipants, useSpeakingParticipants, useTracks } from '@livekit/components-react'
import { Track } from 'livekit-client'
import { Loader2, LogOut, UserPlus, Video, VideoOff, X } from 'lucide-react'
import { conversation, fetchEpisode, fetchRoundTable, fetchTranscript, inviteGuest, removeGuest, type Evidence, type RoomKind, type RoomPass, type Said, type Speaker } from '@/lib/squad-rooms'
import { cn } from '@/utils/cn'
import { JoinButton, Portrait, Turns } from './LiveConversation'
import { useFloor, useGuest, useHeard, useLiveRoom, type LiveRoom } from './useLiveRoom'

interface Table { title: string; seats: Speaker[]; evidence: Evidence[] }

async function openTable(sessionId: string, kind: RoomKind): Promise<Table | null> {
  if (kind === 'round_table') {
    const table = await fetchRoundTable(sessionId)
    return table && { title: table.topic, seats: [table.moderator, ...table.experts], evidence: table.evidence }
  }
  const episode = await fetchEpisode(sessionId)
  return episode && { title: episode.title, seats: episode.hosts, evidence: episode.evidence }
}

function Seats({ seats, floor }: { seats: Speaker[]; floor: string | undefined }) {
  const names = seats.map((seat) => seat.name)
  return (
    <ul aria-label="Speakers" className="grid gap-2.5 [grid-template-columns:repeat(auto-fit,minmax(210px,1fr))]">
      {seats.map((seat) => (
        <li
          key={seat.name}
          className={cn(
            'flex items-start gap-3 rounded-2xl border bg-surface-0 p-4 transition-colors dark:bg-surface-850',
            floor === seat.name ? 'border-volt' : 'border-surface-200 dark:border-surface-800',
          )}
        >
          <Portrait name={seat.name} names={names} speaking={floor === seat.name} />
          <div className="min-w-0">
            <p className="truncate font-sans text-[14px] font-semibold text-ink dark:text-ink-inverse">{seat.name}</p>
            <p className="mt-0.5 line-clamp-3 font-sans text-[12.5px] leading-snug text-ink-secondary dark:text-ink-inverse-secondary">{seat.position ?? seat.about}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}

function People({ guest }: { guest: string }) {
  const people = useParticipants().filter((participant) => !participant.isAgent)
  const talking = useSpeakingParticipants().map((participant) => participant.identity)
  const cameras = useTracks([Track.Source.Camera])
  return (
    <ul aria-label="People" className="flex flex-wrap gap-2.5">
      {people.map((person) => {
        const name = person.isLocal ? 'You' : person.name || person.identity
        const camera = cameras.find((track) => track.participant.identity === person.identity && !track.publication.isMuted)
        return (
          <li key={person.identity} className={cn('relative overflow-hidden rounded-2xl border', guest === person.identity ? 'border-volt' : 'border-surface-200 dark:border-surface-800')}>
            {camera ? (
              <VideoTrack trackRef={camera} className="h-28 w-40 object-cover" />
            ) : (
              <div className="flex h-28 w-40 items-center justify-center bg-surface-100 dark:bg-surface-850">
                <Portrait name={name} names={[]} speaking={talking.includes(person.identity)} />
              </div>
            )}
            <span className="absolute bottom-1.5 left-1.5 rounded-md bg-ink/70 px-1.5 py-0.5 font-sans text-[11px] font-medium text-white">{name}</span>
          </li>
        )
      })}
    </ul>
  )
}

function CameraButton() {
  const { localParticipant, isCameraEnabled } = useLocalParticipant()
  const [failed, setFailed] = useState(false)
  const Icon = isCameraEnabled ? Video : VideoOff
  return (
    <button
      type="button"
      aria-pressed={isCameraEnabled}
      aria-label={isCameraEnabled ? 'Turn the camera off' : 'Turn the camera on'}
      title={failed ? 'The camera could not be used.' : undefined}
      onClick={() => {
        setFailed(false)
        localParticipant.setCameraEnabled(!isCameraEnabled).catch(() => setFailed(true))
      }}
      className={cn('flex h-11 w-11 items-center justify-center rounded-full border', failed ? 'border-rose-500/50 text-rose-600' : 'border-surface-200 text-ink dark:border-surface-700 dark:text-ink-inverse')}
    >
      <Icon aria-hidden className="h-4 w-4" />
    </button>
  )
}

function OpenRoom({ live, kind, table, before }: { live: LiveRoom; kind: RoomKind; table: Table; before: readonly Said[] }) {
  const floor = useFloor()
  const guest = useGuest()
  const heard = useHeard(floor)
  const people = useParticipants()
  const names = table.seats.map((seat) => seat.name)
  const personName = (identity: string) => {
    const person = people.find((participant) => participant.identity === identity)
    return person?.isLocal ? 'You' : person?.name || identity
  }
  const turns = conversation(before, heard).map((turn) => (turn.person && turn.id.startsWith('before-') ? turn : turn.person ? { ...turn, speaker: personName(turn.speaker) } : turn))
  return (
    <>
      <RoomAudioRenderer />
      <StartAudio label="Turn the sound on" className="self-start rounded-full bg-volt px-4 py-2 font-sans text-[13px] font-semibold text-white" />
      <Seats seats={table.seats} floor={floor} />
      <People guest={guest} />
      <Turns turns={turns} evidence={table.evidence} names={names} follow className="min-h-24" />
      <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center gap-2.5 rounded-2xl border border-surface-200 bg-surface-0/95 p-3 backdrop-blur dark:border-surface-800 dark:bg-surface-900/95">
        <JoinButton
          live={live}
          label="Speak"
          back={kind === 'screening' ? 'Back to the episode' : 'Just listen'}
          disabled={floor === undefined}
          onJoin={() => void live.joinIn().catch(() => undefined)}
          onBack={() => void live.stepOut().catch(() => undefined)}
        />
        <CameraButton />
        <p role="status" className="min-w-0 flex-1 truncate font-sans text-[13px] text-ink-secondary dark:text-ink-inverse-secondary">
          {live.error ?? (floor === undefined ? 'They are coming in…' : live.part === 'in' ? 'You’re in. Just talk.' : guest ? `${personName(guest)} is talking with them` : floor === '' ? 'The floor is open' : `${floor} has the floor`)}
        </p>
        <button type="button" onClick={() => void live.leave()}
          className="inline-flex h-11 items-center gap-2 rounded-full px-4 font-sans text-[13.5px] font-semibold text-ink-secondary hover:bg-surface-100 dark:text-ink-inverse-secondary dark:hover:bg-surface-800">
          <LogOut aria-hidden className="h-4 w-4" /> Leave
        </button>
      </div>
    </>
  )
}

/** The owner's guests, who find the room in Squad once they are signed in with that address. */
export function Guests({ sessionId, userId, name, guests: invited }: { sessionId: string; userId: string; name: string; guests: readonly string[] }) {
  const [guests, setGuests] = useState(invited)
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  useEffect(() => setGuests(invited), [invited])
  const change = (next: Promise<string[]>) => {
    setError(null)
    next.then((saved) => {
      setGuests(saved)
      setEmail('')
    }).catch((failure: unknown) => setError(failure instanceof Error ? failure.message.replace(/^HTTP \d+: /, '') : 'The invitation could not be saved.'))
  }
  return (
    <section aria-label="Invite people" className="rounded-2xl border border-surface-200 bg-surface-0 p-4 dark:border-surface-800 dark:bg-surface-850">
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (email.trim()) change(inviteGuest(sessionId, userId, email.trim(), name))
        }}
      >
        <label htmlFor={`invite-${sessionId}`} className="w-full font-sans text-[13px] font-semibold text-ink dark:text-ink-inverse">Invite Oubli users</label>
        <input
          id={`invite-${sessionId}`} type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com"
          className="h-10 min-w-0 flex-1 rounded-xl border border-surface-200 bg-transparent px-3 font-sans text-[14px] text-ink outline-none focus-visible:ring-2 focus-visible:ring-blurple-500 dark:border-surface-700 dark:text-ink-inverse"
        />
        <button type="submit" className="inline-flex h-10 items-center gap-2 rounded-xl bg-ink px-4 font-sans text-[13.5px] font-semibold text-white dark:bg-ink-inverse dark:text-ink">
          <UserPlus aria-hidden className="h-4 w-4" /> Invite
        </button>
      </form>
      <p role={error ? 'alert' : undefined} className={cn('mt-2 font-sans text-[12.5px]', error ? 'text-rose-700 dark:text-rose-300' : 'text-ink-muted dark:text-ink-inverse-muted')}>
        {error ?? 'They join from Squad, signed in to Oubli with this address.'}
      </p>
      {guests.length > 0 && (
        <ul aria-label="Invited" className="mt-3 flex flex-wrap gap-1.5">
          {guests.map((guest) => (
            <li key={guest} className="inline-flex items-center gap-1 rounded-full bg-surface-100 py-1 pl-3 pr-1 font-sans text-[12.5px] text-ink dark:bg-surface-800 dark:text-ink-inverse">
              {guest}
              <button type="button" aria-label={`Remove ${guest}`} onClick={() => change(removeGuest(sessionId, userId, guest))} className="rounded-full p-1 hover:bg-surface-200 dark:hover:bg-surface-700">
                <X aria-hidden className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function SquadRoom({ sessionId, kind, join, available, version = '' }: {
  sessionId: string; kind: 'screening' | 'round_table'; join: () => Promise<RoomPass>; available: boolean
  /** Changes when what the run made does. */
  version?: string
}) {
  const [table, setTable] = useState<Table | null>(null)
  const [before, setBefore] = useState<Said[]>([])
  const [error, setError] = useState<string | null>(null)
  const live = useLiveRoom(join)
  const { joined } = live

  // What was said is read again after leaving, so it includes what this visit heard.
  useEffect(() => {
    if (joined) return
    let current = true
    Promise.all([openTable(sessionId, kind), fetchTranscript(sessionId, kind)])
      .then(([saved, said]) => {
        if (!current) return
        setTable(saved)
        setBefore(said)
      })
      .catch((failure: unknown) => current && setError(failure instanceof Error ? failure.message : 'The room could not be opened.'))
    return () => {
      current = false
    }
  }, [joined, kind, sessionId, version])

  if (!table) {
    return <p className="py-16 text-center font-sans text-[13px] text-ink-muted dark:text-ink-inverse-muted">{error ?? 'Opening the room…'}</p>
  }
  const names = table.seats.map((seat) => seat.name)
  return (
    <div className="flex flex-col gap-5">
      <h2 className="font-display text-[22px] font-medium tracking-[-0.02em] text-ink dark:text-ink-inverse">{table.title}</h2>
      <RoomContext.Provider value={live.room}>
        {joined ? (
          <OpenRoom live={live} kind={kind} table={table} before={before} />
        ) : (
          <>
            <Seats seats={table.seats} floor={undefined} />
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!available || live.joining}
                onClick={() => void live.enter().catch(() => undefined)}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-blurple-600 px-6 font-sans text-[14px] font-semibold text-white hover:bg-blurple-700 disabled:opacity-60 dark:bg-blurple-400 dark:text-ink dark:hover:bg-blurple-300"
              >
                {live.joining && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
                {before.length > 0 ? 'Join again' : 'Join the room'}
              </button>
              <p role="status" className="font-sans text-[13px] text-ink-muted dark:text-ink-inverse-muted">
                {live.error ?? (available ? 'Press Speak in the room to join in, then just talk. You can cut in at any time.' : 'The room needs a LiveKit account.')}
              </p>
            </div>
            {before.length > 0 && <Turns turns={conversation(before, [])} evidence={table.evidence} names={names} />}
          </>
        )}
      </RoomContext.Provider>
    </div>
  )
}
