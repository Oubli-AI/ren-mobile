import { useEffect } from 'react'

/** Keeps the computer awake while a voice conversation is on, so it carries on with the screen off. */
export function useVoiceAwake(on: boolean): void {
  useEffect(() => {
    if (!on) return
    window.electron?.voiceAwake?.(true)
    return () => window.electron?.voiceAwake?.(false)
  }, [on])
}
