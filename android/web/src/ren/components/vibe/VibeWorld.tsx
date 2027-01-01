/**
 * Vibe's Worlds tab: a Genie world (`genie-4`) to walk through, as Google's genie-4-live-world skill builds it.
 * The server makes the interaction and a short-lived token (`/vibe/world`), so the API key never reaches the page;
 * the page connects with `@google/genai` over WebRTC, plays the world's video and sound in a <video>, sends
 * `world_setup` first, then held keys as `user_action` and typed text as steering, and `complete()`s the session when
 * the user stops, which ends Google's billing. Google ends a world after two minutes; it can't be resumed.
 */
import { useEffect, useRef, useState } from 'react'
import { GoogleGenAI, type InteractionWebRTCConnection } from '@google/genai'
import { Globe2, Loader2, Play, Square } from 'lucide-react'
import { cn } from '@/utils/cn'
import { PaneBar, StudioEmpty, StudioNotice, barButton, primaryButton } from '@/components/build/studio/shared'
import type { VibeMaker, VibeWorldAsk } from './useVibeMaker'

/** The keys Genie 4 takes (`user_action.input`). */
const KEYS: Record<string, string> = {
  KeyW: 'key_w', KeyA: 'key_a', KeyS: 'key_s', KeyD: 'key_d', KeyE: 'key_e', Space: 'space',
  ArrowUp: 'arrow_up', ArrowDown: 'arrow_down', ArrowLeft: 'arrow_left', ArrowRight: 'arrow_right',
}

/** A reference picture as the skill asks over WebRTC: 16:9 JPEG at 640x360, under the data channel's 64 KB. */
async function referencePicture(url: string): Promise<{ mime_type: string; data: string }> {
  const bitmap = await createImageBitmap(await (await fetch(url, { credentials: 'include' })).blob())
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 360
  const scale = Math.max(640 / bitmap.width, 360 / bitmap.height)
  canvas.getContext('2d')?.drawImage(bitmap, (640 - bitmap.width * scale) / 2, (360 - bitmap.height * scale) / 2, bitmap.width * scale, bitmap.height * scale)
  const data = canvas.toDataURL('image/jpeg', 0.7).split(',')[1] ?? ''
  return { mime_type: 'image/jpeg', data }
}

export function VibeWorld({ maker }: { maker: VibeMaker }) {
  const { client, takeWorld, show } = maker
  const pictures = maker.items.filter((item) => item.kind === 'image')
  const model = maker.modelFor('world')
  const video = useRef<HTMLVideoElement>(null)
  const session = useRef<InteractionWebRTCConnection | null>(null)
  /** The press of Start that is still wanted: Stop, or leaving the tab, ends a world that is still opening too. */
  const wanted = useRef<symbol | null>(null)
  const held = useRef(new Set<string>())
  const repeating = useRef<ReturnType<typeof setInterval>>(undefined)
  const [prompt, setPrompt] = useState('')
  const [picture, setPicture] = useState('')
  const [steer, setSteer] = useState('')
  const [state, setState] = useState<'idle' | 'starting' | 'playing'>('idle')
  const [error, setError] = useState('')

  const send = (event: Parameters<InteractionWebRTCConnection['send']>[0]) => {
    session.current?.send(event).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
  }
  /** Typed text, sent 10 times 150 ms apart so the world's next step picks it up
   * (https://aistudio.google.com/docs/genie#mid-session-input). */
  const change = (text: string) => {
    clearInterval(repeating.current)
    let sent = 0
    repeating.current = setInterval(() => {
      send(text)
      if (++sent >= 10) clearInterval(repeating.current)
    }, 150)
  }
  const stop = async () => {
    clearInterval(repeating.current)
    const current = session.current
    session.current = null
    wanted.current = null
    held.current.clear()
    setState('idle')
    try {
      await current?.complete()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason))
    }
  }
  useEffect(() => () => { void stop() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const start = async ({ prompt, model, picture }: VibeWorldAsk) => {
    const press = Symbol('start')
    wanted.current = press
    setPrompt(prompt)
    setPicture(picture)
    setState('starting')
    setError('')
    try {
      const world = await client.world(model, prompt, picture)
      const ai = new GoogleGenAI({ apiKey: world.authToken, apiVersion: 'v1beta' })
      const connection = await ai.interactions.connect(world.interactionId, { transport: 'webrtc' })
      if (wanted.current !== press) {
        return await connection.cancel().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)))
      }
      session.current = connection
      if (video.current) connection.transport.setVideoElement(video.current)
      void (async () => {
        try {
          for await (const event of connection.receive()) {
            if (event.event_type === 'error') setError(JSON.stringify(event.error))
            else if (event.event_type === 'interaction.completed') break
          }
        } catch (reason) {
          setError(reason instanceof Error ? reason.message : String(reason))
        } finally {
          if (session.current === connection) { session.current = null; setState('idle') }
        }
      })()
      const item = pictures.find((candidate) => candidate.id === picture)
      const reference = item ? { reference_image: await referencePicture(client.fileUrl(item.id)) } : {}
      if (session.current !== connection) return
      await connection.send({ event_type: 'world_setup', world_prompt: { text: prompt }, ...reference })
      if (session.current !== connection) return
      setState('playing')
      video.current?.parentElement?.focus()
    } catch (reason) {
      if (wanted.current !== press) return
      setError(reason instanceof Error ? reason.message : String(reason))
      await stop()
    }
  }

  // A world asked for in the prompt box starts here, ending the one being played.
  useEffect(() => {
    const asked = takeWorld()
    if (asked) void stop().then(() => start(asked))
  }, [show]) // eslint-disable-line react-hooks/exhaustive-deps

  const key = (action: 'key_down' | 'key_up') => (event: React.KeyboardEvent) => {
    const input = KEYS[event.code]
    if (!input || event.repeat || state !== 'playing') return
    event.preventDefault()
    if (action === 'key_down' ? held.current.has(input) : !held.current.has(input)) return
    if (action === 'key_down') held.current.add(input)
    else held.current.delete(input)
    send({ event_type: 'user_action', action, input })
  }
  const release = () => {
    for (const input of held.current) send({ event_type: 'user_action', action: 'key_up', input })
    held.current.clear()
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PaneBar>
        <span className="font-mono text-[10.5px] font-medium uppercase tracking-[0.12em] text-ink-muted dark:text-ink-inverse-muted">{model?.name ?? 'Genie'} · paid, about $0.10 a second · up to 2 minutes</span>
        {state !== 'idle' && <button type="button" className={barButton} onClick={() => void stop()}><Square className="h-3.5 w-3.5" />Stop</button>}
      </PaneBar>
      {error && <StudioNotice onDismiss={() => setError('')}>{error}</StudioNotice>}
      <div tabIndex={0} onKeyDown={key('key_down')} onKeyUp={key('key_up')} onBlur={release}
        className={cn('relative min-h-0 flex-1 bg-black outline-none focus-visible:ring-2 focus-visible:ring-volt', state === 'idle' && 'hidden')}>
        <video ref={video} autoPlay playsInline className="h-full w-full object-contain" />
        <p className="pointer-events-none absolute bottom-2 left-2 rounded bg-black/60 px-2 py-1 font-mono text-[10.5px] text-white/80">W A S D or arrows to move · E · Space</p>
      </div>
      {state === 'idle' && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          <StudioEmpty icon={Globe2} title="Walk through a world">
            Describe a place, first person, with the sounds in it. {model?.name ?? 'Genie'} builds it live and you move with the keyboard.
          </StudioEmpty>
        </div>
      )}
      <form className="flex shrink-0 items-end gap-2 border-t border-surface-200/80 p-2.5 dark:border-surface-800"
        onSubmit={(event) => {
          event.preventDefault()
          if (state === 'playing' && steer.trim()) { change(steer); setSteer('') }
          else if (state === 'idle' && prompt.trim()) void start({ prompt, model: model?.id ?? '', picture })
        }}>
        {state === 'playing' ? (
          <input value={steer} onChange={(event) => setSteer(event.target.value)} placeholder="Change the world: “It starts to snow”"
            className="h-9 flex-1 rounded-lg border border-surface-200 bg-surface-0 px-3 text-[13px] text-ink outline-none focus:border-volt dark:border-surface-800 dark:bg-surface-900 dark:text-ink-inverse" />
        ) : <>
          <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={2}
            placeholder="First-person walk through a lantern-lit alley in light rain. Audio: footsteps on wet stone."
            className="min-h-[44px] flex-1 resize-none rounded-lg border border-surface-200 bg-surface-0 px-3 py-2 text-[13px] text-ink outline-none focus:border-volt dark:border-surface-800 dark:bg-surface-900 dark:text-ink-inverse" />
          {pictures.length > 0 && (
            <select aria-label="Start from a picture" value={picture} onChange={(event) => setPicture(event.target.value)}
              className="h-9 max-w-[10rem] rounded-md border border-surface-200 bg-surface-0 px-1.5 text-[12px] dark:border-surface-800 dark:bg-surface-900">
              <option value="">No picture</option>
              {pictures.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          )}
        </>}
        <button type="submit" className={cn(primaryButton, 'h-9 px-3')} disabled={state === 'starting'}>
          {state === 'starting' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}{state === 'playing' ? 'Change it' : 'Start'}
        </button>
      </form>
    </div>
  )
}
