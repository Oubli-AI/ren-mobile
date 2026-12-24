/**
 * Squad's stage: the round table's speakers or the podcast's hosts as talking people around a table, sound waves around
 * whoever is speaking, and their words. The people are Talking Avatar's, which plays the voice it is given and moves the
 * mouth to it, so the voice is never played anywhere else (its README, "Voice agents"). The waves are LiveKit's Agents UI.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { TalkingAvatar } from '@interviewflowai/talking-avatar'
import visemeModel from '@interviewflowai/talking-avatar/viseme-model.bin?url'
import type { LocalAudioTrack, RemoteAudioTrack } from 'livekit-client'
import { AgentAudioVisualizerRadial } from '@/components/agents-ui/agent-audio-visualizer-radial'
import { citations, lastSentence, type Evidence, type Speaker } from '@/lib/squad-rooms'
import { cn } from '@/utils/cn'
import { characterModel, STILLS } from './characters'
import { Portrait, Sources } from './LiveConversation'

export type Voice = LocalAudioTrack | RemoteAudioTrack

const WIDE = '(min-width: 640px)'
/** Room for everyone to be live side by side; a phone shows whoever is speaking, and the others as pictures. */
const useWide = () => useSyncExternalStore((changed) => {
  const media = window.matchMedia(WIDE)
  media.addEventListener('change', changed)
  return () => media.removeEventListener('change', changed)
}, () => window.matchMedia(WIDE).matches)

/** One speaker's own copy of the voice everyone shares, silent while someone else is speaking. */
function useOwnVoice(voice: Voice | undefined, on: boolean): MediaStream | null {
  const [stream, setStream] = useState<MediaStream | null>(null)
  const shared = voice?.mediaStreamTrack
  useEffect(() => {
    if (!shared) return
    const own = shared.clone()
    setStream(new MediaStream([own]))
    return () => {
      own.stop()
      setStream(null)
    }
  }, [shared])
  useEffect(() => {
    for (const track of stream?.getAudioTracks() ?? []) track.enabled = on
  }, [on, stream])
  return stream
}

/** Someone's picture, and over it the live person once their model is there. Until then the voice plays by itself. */
function Person({ character, voice, on }: { character: string; voice: Voice | undefined; on: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const first = useRef(character)
  const [avatar, setAvatar] = useState<TalkingAvatar | null>(null)
  const [shown, setShown] = useState('')
  const stream = useOwnVoice(voice, on)

  useEffect(() => {
    let made: TalkingAvatar | undefined
    let current = true
    const open = async () => {
      const avatarUrl = await characterModel(first.current)
      if (!current || !box.current) return
      made = new TalkingAvatar({ container: box.current, avatarUrl, modelUrl: visemeModel })
      await made.ready
      if (!current) return
      setShown(first.current)
      setAvatar(made)
    }
    open().catch((failure: unknown) => console.warn('Squad stage: the picture stays', failure))
    return () => {
      current = false
      made?.dispose()
      setAvatar(null)
    }
  }, [])

  useEffect(() => {
    if (!avatar || !stream) return
    avatar.attachStream(stream).catch((failure: unknown) => console.warn('Squad stage: the voice did not start', failure))
    return () => avatar.detachStream()
  }, [avatar, stream])

  useEffect(() => {
    if (!avatar || shown === character) return
    let current = true
    characterModel(character).then((url) => avatar.setAvatar(url))
      .then(() => current && setShown(character))
      .catch((failure: unknown) => console.warn('Squad stage: the picture stays', failure))
    return () => {
      current = false
    }
  }, [avatar, character, shown])

  const live = avatar !== null && shown === character
  return (
    <>
      <img src={STILLS[character]} alt="" className={cn('absolute inset-0 h-full w-full object-contain', live && 'invisible')} />
      <div ref={box} aria-hidden className={cn('absolute inset-0', !live && 'invisible')} />
      {!avatar && stream && <Sound stream={stream} />}
    </>
  )
}

/** The voice by itself. */
function Sound({ stream }: { stream: MediaStream }) {
  const audio = useRef<HTMLAudioElement>(null)
  useEffect(() => {
    if (audio.current) audio.current.srcObject = stream
  }, [stream])
  return <audio ref={audio} autoPlay />
}

/** Someone made before the people were, or a ninth speaker. */
function Unseen({ name, names, voice, on }: { name: string; names: readonly string[]; voice: Voice | undefined; on: boolean }) {
  const stream = useOwnVoice(voice, on)
  return (
    <div className="absolute inset-0 flex items-center justify-center">
      <Portrait name={name} names={names} speaking={false} className="h-24 w-24 bg-surface-100 text-[28px] text-ink ring-0 ring-offset-0 dark:bg-surface-100 dark:text-ink" />
      {stream && <Sound stream={stream} />}
    </div>
  )
}

export function Stage({ cast, label, floor, voice }: {
  cast: readonly Speaker[]; label: string
  /** Who is speaking: '' or undefined for nobody. */
  floor: string | undefined
  /** The one voice they all share, of whoever is speaking. */
  voice: Voice | undefined
}) {
  const wide = useWide()
  const names = cast.map((speaker) => speaker.name)
  // Whoever spoke last keeps the voice, so the end of what they say is never cut.
  const [last, setLast] = useState(names[0] ?? '')
  if (floor && floor !== last && names.includes(floor)) setLast(floor)
  const seated = wide ? cast : cast.filter((speaker) => speaker.name === last)
  const others = wide ? [] : cast.filter((speaker) => speaker.name !== last)
  return (
    <div className="flex flex-col gap-2.5">
      <div className="squad-stage relative isolate overflow-hidden rounded-[28px]">
        <div aria-hidden className="squad-table absolute inset-x-[-8%] bottom-0 z-[1] h-32" />
        <ul aria-label={label} className="flex items-end justify-center gap-1 px-3 pt-14 sm:pt-20">
          {seated.map((speaker) => {
            const speaking = floor === speaker.name
            const on = last === speaker.name
            const { character } = speaker
            return (
              <li key={wide ? speaker.name : 'speaking'} aria-current={speaking} className="flex min-w-0 max-w-[300px] flex-1 flex-col items-center">
                <div className={cn('squad-person relative -mb-10 aspect-[16/25] w-full max-w-[270px] origin-bottom', speaking && '-z-[1]', speaking || !wide ? 'scale-105' : 'brightness-[.72] saturate-[.85]')}>
                  {speaking && voice && (
                    <AgentAudioVisualizerRadial
                      state="speaking" audioTrack={voice} barCount={48} radius={cast.length > 4 && wide ? 112 : 146} color="rgb(var(--oubli-ember-glow))"
                      className="squad-waves absolute left-1/2 top-[46%] -z-10 h-0"
                    />
                  )}
                  <div className="squad-fade absolute inset-0">
                    {character && character in STILLS
                      ? <Person character={character} voice={voice} on={on} />
                      : <Unseen name={speaker.name} names={names} voice={voice} on={on} />}
                  </div>
                </div>
                <div className="relative z-[2] flex h-[88px] w-full flex-col items-center px-2 text-center">
                  <p className={cn('max-w-full truncate font-display text-[16px] font-semibold', speaking ? 'text-volt-600 dark:text-volt-600' : 'text-ink dark:text-ink')}>{speaker.name}</p>
                  <p className="mt-0.5 line-clamp-2 font-sans text-[12px] leading-snug text-[#5d5a53] dark:text-[#5d5a53]">{speaker.position ?? speaker.about}</p>
                </div>
              </li>
            )
          })}
        </ul>
      </div>
      {others.length > 0 && (
        <ul aria-label="Also here" className="flex gap-2.5 overflow-x-auto">
          {others.map((speaker) => (
            <li key={speaker.name} className="squad-stage relative h-28 min-w-[96px] flex-1 overflow-hidden rounded-[20px]">
              {speaker.character && speaker.character in STILLS
                ? <img src={STILLS[speaker.character]} alt="" className="absolute left-1/2 top-1 w-[92px] max-w-none -translate-x-1/2 brightness-[.85]" />
                : <Portrait name={speaker.name} names={names} speaking={false} className="mx-auto mt-5 bg-surface-100 text-ink ring-0 ring-offset-0 dark:bg-surface-100 dark:text-ink" />}
              <span className="absolute inset-x-1 bottom-0 truncate bg-gradient-to-t from-black/80 to-transparent pb-1.5 pt-4 text-center font-sans text-[12px] font-semibold text-white">{speaker.name}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** What is being said, large, with the sources behind it. */
export function Saying({ text: said, evidence, whole = false }: { text: string; evidence: readonly Evidence[]; /** All of it, not its last sentence. */ whole?: boolean }) {
  const { text, cited } = citations(said, evidence)
  const words = whole ? text : lastSentence(text)
  return (
    <div className="min-h-[72px]">
      <p className={cn('text-balance font-display font-medium leading-[1.28] tracking-[-0.015em] text-ink dark:text-ink-inverse', words.length > 180 ? 'text-[18px]' : 'text-[20px] sm:text-[26px]')}>{words}</p>
      <Sources cited={cited} />
    </div>
  )
}
