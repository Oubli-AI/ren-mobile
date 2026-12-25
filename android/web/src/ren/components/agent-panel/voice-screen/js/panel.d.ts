/** The types of the design's own `panel.js` (unchanged, see SOURCE.txt): what `draw` takes, as its comment describes it. */
export type PanelLook = 'idle' | 'listening' | 'thinking' | 'speaking' | 'asleep'
export type PanelMic = 'on' | 'ready' | 'stop' | 'quiet' | 'off'
export type PanelWho = 'you' | 'oubli' | 'maya' | 'call'
export interface PanelSay { who: PanelWho; text: string; small?: boolean | undefined; at: number; each: number; until?: number | undefined }
export type PanelLine = readonly [PanelWho, string, string] | readonly [PanelWho, string]
export interface PanelMoment {
  clock?: string; look?: PanelLook; word?: string; now?: number; says?: readonly PanelSay[]; lines?: readonly PanelLine[]
  open?: number; card?: '' | 'maya' | 'away' | 'text'; show?: number; press?: number; done?: number; answer?: 'yes' | 'no'; height?: number
  call?: number; with?: 'maya' | 'dental'; head?: string; length?: string; ring?: number; turn?: number; voice?: number; mic?: PanelMic
  aside?: string; beside?: number; offer?: string; offered?: number; type?: number; typed?: string; sharing?: string; shared?: number; over?: number
}
export interface Panel {
  el: HTMLElement
  row: HTMLButtonElement
  orb: { look(state: PanelLook): void; run(on: boolean): void }
  draw(moment: PanelMoment): void
  wake(): Promise<void>
}
export function createPanel(options?: { calm?: boolean }): Panel
