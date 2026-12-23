import { Fragment, useEffect, useRef } from 'react'
import { Transition } from '@headlessui/react'
import { GlobeAltIcon, XMarkIcon } from '@heroicons/react/24/outline'
import type { McpAppDescriptor } from '@/lib/mcp-app'
import type { ToolPart } from '@/lib/panel-stream'
import { useGlobeDrawerStore } from '@/stores/globeDrawerStore'
import { McpAppView } from './McpAppView'

/** The MCP App server that is God's Eye View's globe (the backend's ``mcp_apps.GLOBE_SERVER_ID``). */
export const GLOBE_SERVER = 'globe'

interface GlobeChipProps {
  app: McpAppDescriptor
  part: ToolPart
  onSendMessage?: ((text: string) => void) | undefined
  /** The run is still going, so the view arrived while the chat watched. */
  live: boolean
}

/** In the chat, where an agent showed something on the globe. A view that arrives while the run goes opens the drawer
 * by itself; one from a saved chat waits for a tap. */
export function GlobeChip({ app, part, onSendMessage, live }: GlobeChipProps) {
  const show = useGlobeDrawerStore((s) => s.show)
  const opened = useRef(!live)
  useEffect(() => {
    if (!opened.current) {
      opened.current = true
      show({ app, part, onSendMessage })
    }
  }, [app, part, onSendMessage, show])
  return (
    <button type="button" onClick={() => show({ app, part, onSendMessage })}
      className="my-2 inline-flex items-center gap-2 rounded-full border border-surface-200 px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-100 dark:border-surface-700 dark:text-ink-inverse dark:hover:bg-surface-800">
      <GlobeAltIcon className="h-4 w-4 text-orange-500" />
      Show on the globe
    </button>
  )
}

/** The globe's own drawer at the foot of the agent panel: it slides up slowly over the chat and keeps the globe loaded
 * when closed, so it opens again at once. */
export function GlobeDrawer() {
  const view = useGlobeDrawerStore((s) => s.view)
  const open = useGlobeDrawerStore((s) => s.open)
  const close = useGlobeDrawerStore((s) => s.close)
  if (!view) return null
  return (
    <Transition show={open} as={Fragment} unmount={false}
      enter="transform transition ease-smooth duration-700" enterFrom="translate-y-full" enterTo="translate-y-0"
      leave="transform transition ease-smooth duration-500" leaveFrom="translate-y-0" leaveTo="translate-y-full">
      <aside aria-label="Globe"
        className="absolute inset-x-0 bottom-0 z-30 flex h-[64%] flex-col rounded-t-2xl border-t border-surface-200 bg-surface-0 shadow-[0_-24px_54px_-24px_rgb(6_7_10/0.45)] dark:border-surface-700 dark:bg-surface-900">
        <header className="flex h-10 flex-shrink-0 items-center justify-between px-3.5">
          <span className="font-display text-[13px] font-medium tracking-[-0.01em]">Globe</span>
          <button type="button" onClick={close} aria-label="Close the globe"
            className="rounded-md p-1 text-ink-muted hover:bg-surface-100 dark:text-ink-inverse-muted dark:hover:bg-surface-800">
            <XMarkIcon className="h-4 w-4" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-auto px-2 pb-2">
          <McpAppView app={view.app} part={view.part} onSendMessage={view.onSendMessage} />
        </div>
      </aside>
    </Transition>
  )
}
