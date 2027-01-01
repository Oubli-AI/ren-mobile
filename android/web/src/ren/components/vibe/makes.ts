/**
 * What Vibe makes. The prompt box asks for one of these before anything is sent (`useVibeMaker`), and each brings only
 * the models that make it: the panel's own for what the Vibe agent makes, else what `GET /vibe/models` lists for the kind.
 */
import { AudioLines, AudioWaveform, Clapperboard, Dices, Gamepad2, Globe2, Image, MessagesSquare, MicVocal, Music2, Podcast, UsersRound, type LucideIcon } from 'lucide-react'
import type { VibeModelKind } from '@/lib/vibe-api'

/** What the Vibe agent makes itself. */
export type VibeAgentKind = 'game' | 'podcast' | 'round_table'
export type VibeChoiceId = VibeAgentKind | VibeModelKind

export interface VibeChoice {
  id: VibeChoiceId
  label: string
  icon: LucideIcon
  /** The prompt box's words once it is picked. */
  ask: string
}

export const VIBE_CHOICES: readonly VibeChoice[] = [
  { id: 'game', label: 'Games', icon: Gamepad2, ask: 'Describe the game you want to play…' },
  { id: 'world', label: 'Worlds', icon: Globe2, ask: 'Describe a place to walk through, and the sounds in it…' },
  { id: 'image', label: 'Image', icon: Image, ask: 'Describe the picture…' },
  { id: 'video', label: 'Video', icon: Clapperboard, ask: 'Describe the clip…' },
  { id: 'song', label: 'Music', icon: Music2, ask: 'Describe the song…' },
  { id: 'sound', label: 'Sound effect', icon: AudioWaveform, ask: 'Describe the sound…' },
  { id: 'speech', label: 'Speech', icon: AudioLines, ask: 'What to say…' },
  { id: 'voice', label: 'New voice', icon: MicVocal, ask: 'Describe the voice…' },
  { id: 'dialogue', label: 'Dialogue', icon: MessagesSquare, ask: 'One line each, as Name: what they say' },
  { id: 'podcast', label: 'Podcast', icon: Podcast, ask: 'What should the podcast be about?' },
  { id: 'round_table', label: 'Round table', icon: UsersRound, ask: 'What should they talk about, and who is at the table?' },
  { id: 'play', label: 'Play Oubli', icon: Dices, ask: 'Press send to play against Oubli out loud. Oubli speaks first.' },
]

export const vibeChoice = (id: string): VibeChoice | undefined => VIBE_CHOICES.find((choice) => choice.id === id)
export const isAgentKind = (id: VibeChoiceId): id is VibeAgentKind => id === 'game' || id === 'podcast' || id === 'round_table'
