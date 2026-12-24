/**
 * A run's podcast: the recorded episode, line by line, and Ask the hosts. Asking stops the episode; the hosts welcome
 * the listener, who just talks with them, and Back to the episode goes on from the start of the line it stopped in, exactly as
 * written (`agent/api/core/podcast.py` keeps each line as a file of its own).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { RoomContext } from '@livekit/components-react'
import { LocalAudioTrack } from 'livekit-client'
import { Download, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { resolveResearchArtifactUrl, type DeepResearchSnapshot } from '@/lib/deep-research-api'
import { conversation, fetchEpisode, fetchTranscript, joinRoom, type Episode, type Said } from '@/lib/squad-rooms'
import { useAuthStore } from '@/stores/authStore'
import { useDeepResearchStore } from '@/stores/deepResearchStore'
import { cn } from '@/utils/cn'
import { JoinButton, Turns } from './LiveConversation'
import { Saying, Stage, type Voice } from './Stage'
import { useFloor, useHeard, useLiveRoom, useVoice, type LiveRoom } from './useLiveRoom'

/** The episode's voice as one track the stage's people speak with, made at the first press of Play. */
function useEpisodeVoice() {
  const context = useRef<AudioContext | null>(null)
  const [voice, setVoice] = useState<LocalAudioTrack>()
  useEffect(() => () => {
    void context.current?.close()
    context.current = null
  }, [])
  const open = (player: HTMLAudioElement) => {
    if (context.current) return
    context.current = new AudioContext()
    const out = context.current.createMediaStreamDestination()
    context.current.createMediaElementSource(player).connect(out)
    const [track] = out.stream.getAudioTracks()
    if (track) setVoice(new LocalAudioTrack(track, undefined, true))
  }
  return { voice, open }
}

/** The hosts, inside their room: playing the episode, or answering the listener. */
function Hosts({ live, episode, line, playing, voice }: { live: LiveRoom; episode: Episode; line: number; playing: boolean; voice: Voice | undefined }) {
  const floor = useFloor()
  const answering = useVoice()
  const heard = useHeard(floor)
  const asking = live.part !== 'out'
  const now = episode.lines[line]
  const said = asking ? conversation([], heard).findLast((turn) => !turn.person)?.text : now?.text
  return (
    <>
      <Stage label="Hosts" cast={episode.hosts} floor={asking ? floor : playing ? now?.host : undefined} voice={asking ? answering : voice} />
      <div className="mt-5"><Saying text={said ?? ''} evidence={episode.evidence} whole={!asking} /></div>
    </>
  )
}

/** The conversation with the hosts, inside their room: who is talking, and what is said. */
function Talk({ live, names, episode, before }: {
  live: LiveRoom; names: readonly string[]; episode: Episode; before: readonly Said[]
}) {
  const floor = useFloor()
  const heard = useHeard(floor)
  const turns = conversation(before, heard).map((turn) => (turn.person ? { ...turn, speaker: 'You' } : turn))
  const inside = live.part === 'in'
  if (!turns.length && !inside) return null
  return (
    <section aria-label="Your questions" className="rounded-2xl border border-surface-200 bg-surface-0 p-5 dark:border-surface-800 dark:bg-surface-850">
      <h3 className="mb-4 font-display text-[15px] font-medium text-ink dark:text-ink-inverse">
        {!inside ? 'Your questions' : floor ? `${floor} is talking with you` : 'The hosts are listening. Just talk.'}
      </h3>
      <Turns turns={turns} evidence={episode.evidence} names={names} follow={live.part !== 'out'} />
    </section>
  )
}

export function DeepResearchPodcast({ snapshot, userId }: { snapshot: DeepResearchSnapshot; userId: string }) {
  const sessionId = snapshot.session_id
  const [episode, setEpisode] = useState<Episode | null>(null)
  const [asked, setAsked] = useState<Said[]>([])
  const [error, setError] = useState<string | null>(null)
  const [line, setLine] = useState(0)
  const [playing, setPlaying] = useState(false)
  const audio = useRef<HTMLAudioElement>(null)
  const { voice, open } = useEpisodeVoice()
  const name = useAuthStore((state) => state.user?.name ?? '')
  const liveRooms = useDeepResearchStore((state) => state.liveRooms)
  const live = useLiveRoom(() => joinRoom(sessionId, 'podcast', { userId, name }))
  const made = snapshot.artifacts.podcast_url

  useEffect(() => {
    if (!made) return
    let current = true
    Promise.all([fetchEpisode(sessionId), fetchTranscript(sessionId, 'podcast')])
      .then(([saved, before]) => {
        if (!current) return
        setEpisode(saved)
        setAsked(before)
      })
      .catch((failure: unknown) => current && setError(failure instanceof Error ? failure.message : 'The episode could not be opened.'))
    return () => {
      current = false
    }
    // A script recorded again keeps its address, so the run's last change reads it again.
  }, [made, sessionId, snapshot.updated_at])

  const urls = useMemo(
    () => episode?.lines.map((item) => resolveResearchArtifactUrl(`/deep-research/runs/${encodeURIComponent(sessionId)}/artifacts/podcast/${item.file}`, userId) ?? '') ?? [],
    [episode, sessionId, userId],
  )
  const names = useMemo(() => episode?.hosts.map((host) => host.name) ?? [], [episode])
  const url = urls[line]

  useEffect(() => {
    const player = audio.current
    if (!player || !url) return
    if (!playing) return player.pause()
    open(player)
    void player.play().catch((failure: unknown) => {
      // Moving to another line stops the one that was loading; that isn't a failure.
      if (failure instanceof DOMException && failure.name === 'AbortError') return
      setPlaying(false)
      setError('The episode could not be played.')
    })
  }, [playing, url])

  const go = (to: number) => {
    setLine(Math.min(Math.max(to, 0), urls.length - 1))
    if (audio.current) audio.current.currentTime = 0
  }
  if (!episode) {
    return <p className="py-16 text-center font-sans text-[13px] text-ink-muted dark:text-ink-inverse-muted">{error ?? 'Opening the episode…'}</p>
  }
  const busy = live.part !== 'out'
  const download = resolveResearchArtifactUrl(snapshot.artifacts.podcast_audio_url, userId, { download: true })

  return (
    <RoomContext.Provider value={live.room}>
    <div className="flex flex-col gap-5">
      <section aria-label="Episode" className="rounded-2xl border border-surface-200 bg-surface-0 p-5 dark:border-surface-800 dark:bg-surface-850">
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-[22px] font-medium tracking-[-0.02em] text-ink dark:text-ink-inverse">{episode.title}</h2>
          {download && (
            <a href={download} aria-label="Download the episode" title="Download the episode"
              className="-mr-2 -mt-1.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-100 dark:text-ink-inverse-secondary dark:hover:bg-surface-800">
              <Download aria-hidden className="h-4 w-4" />
            </a>
          )}
        </div>
        <div className="mt-4">
          <Hosts live={live} episode={episode} line={line} playing={playing} voice={voice} />
        </div>
        <div
          role="progressbar" aria-label="Episode" aria-valuemin={1} aria-valuemax={urls.length} aria-valuenow={line + 1}
          className="mt-5 h-1.5 overflow-hidden rounded-full bg-surface-100 dark:bg-surface-800"
        >
          <div className="h-full rounded-full bg-blurple-600 transition-[width] dark:bg-blurple-400" style={{ width: `${((line + 1) / urls.length) * 100}%` }} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" aria-label="Line before" disabled={busy || line === 0} onClick={() => go(line - 1)}
            className="flex h-10 w-10 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-100 disabled:opacity-40 dark:text-ink-inverse-secondary dark:hover:bg-surface-800">
            <SkipBack aria-hidden className="h-4 w-4" />
          </button>
          <button type="button" aria-label={playing ? 'Pause' : 'Play'} disabled={busy} onClick={() => setPlaying((on) => !on)}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-ink text-white hover:bg-ink/85 disabled:opacity-40 dark:bg-ink-inverse dark:text-ink">
            {playing ? <Pause aria-hidden className="h-4 w-4 fill-current" /> : <Play aria-hidden className="ml-0.5 h-4 w-4 fill-current" />}
          </button>
          <button type="button" aria-label="Next line" disabled={busy || line >= urls.length - 1} onClick={() => go(line + 1)}
            className="flex h-10 w-10 items-center justify-center rounded-full text-ink-secondary hover:bg-surface-100 disabled:opacity-40 dark:text-ink-inverse-secondary dark:hover:bg-surface-800">
            <SkipForward aria-hidden className="h-4 w-4" />
          </button>
          <JoinButton
            live={live}
            label="Ask the hosts"
            back="Back to the episode"
            disabled={!liveRooms}
            onJoin={() => {
              setError(null)
              setPlaying(false)
              live.joinIn(line).catch(() => undefined)
            }}
            onBack={() => {
              live.stepOut().catch(() => undefined).finally(() => {
                if (audio.current) audio.current.currentTime = 0
                setPlaying(true)
              })
            }}
          />
        </div>
        {(error || live.error || !liveRooms) && (
          <p role="status" className="mt-3 font-sans text-[12.5px] text-ink-muted dark:text-ink-inverse-muted">
            {error || live.error || 'Asking the hosts needs a LiveKit account.'}
          </p>
        )}
        <audio
          ref={audio}
          crossOrigin="use-credentials"
          src={url}
          preload="auto"
          onEnded={() => {
            if (line < urls.length - 1) setLine(line + 1)
            else setPlaying(false)
          }}
        />
        {/* The next line is loaded while this one plays, so the hosts don't pause between lines. */}
        {urls[line + 1] && <audio crossOrigin="use-credentials" src={urls[line + 1]} preload="auto" muted />}
      </section>

      <Talk live={live} names={names} episode={episode} before={asked} />

      <ol aria-label="Script" className="space-y-1">
        {episode.lines.map((item, index) => (
          <li key={`${index}-${item.file}`}>
            <button
              type="button"
              aria-current={index === line}
              disabled={busy}
              onClick={() => {
                go(index)
                setPlaying(true)
              }}
              className={cn(
                'w-full rounded-xl px-4 py-2.5 text-left transition-colors',
                index === line ? 'bg-blurple-600/[0.08] dark:bg-blurple-400/[0.14]' : 'enabled:hover:bg-surface-100 dark:enabled:hover:bg-surface-850',
              )}
            >
              <span className="font-sans text-[12px] font-semibold text-ink dark:text-ink-inverse">{item.host}</span>
              <span className="mt-0.5 block font-sans text-[14px] leading-relaxed text-ink-secondary dark:text-ink-inverse-secondary">{item.text}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
    </RoomContext.Provider>
  )
}
