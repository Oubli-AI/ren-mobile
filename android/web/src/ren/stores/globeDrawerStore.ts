import { create } from 'zustand'
import type { McpAppDescriptor } from '@/lib/mcp-app'
import type { ToolPart } from '@/lib/panel-stream'

/** The globe view an agent showed (God's Eye View's MCP App) and whether its drawer is open. */
export interface GlobeView {
  app: McpAppDescriptor
  part: ToolPart
  onSendMessage?: ((text: string) => void) | undefined
}

interface GlobeDrawerState {
  view: GlobeView | null
  open: boolean
  show: (view: GlobeView) => void
  close: () => void
}

export const useGlobeDrawerStore = create<GlobeDrawerState>((set) => ({
  view: null,
  open: false,
  show: (view) => set({ view, open: true }),
  close: () => set({ open: false }),
}))
