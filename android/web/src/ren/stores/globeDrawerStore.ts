import { create } from 'zustand'
import type { GlobeView } from '@/lib/globe'

/** The globe views the agents showed (God's Eye View's MCP App), the one in front first, and whether their drawer is open. */
interface GlobeDrawerState {
  views: GlobeView[]
  open: boolean
  /** The globe has all the room beside the chat (the whole screen on the phone): the MCP App's fullscreen display mode. */
  full: boolean
  show: (view: GlobeView) => void
  close: () => void
  setFull: (full: boolean) => void
}

export const useGlobeDrawerStore = create<GlobeDrawerState>((set) => ({
  views: [],
  open: false,
  full: false,
  show: (view) => set(({ views }) => ({
    open: true,
    views: views[0]?.id === view.id ? views : [view, ...views.filter((it) => it.id !== view.id)],
  })),
  close: () => set({ open: false, full: false }),
  setFull: (full) => set({ full }),
}))
