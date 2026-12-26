import { useRef } from 'react'
import { Node } from '@tiptap/core'
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react'
import { useInView } from 'motion/react'
import { Maximize2, Minimize2, ArrowUpRight } from 'lucide-react'
import { GlobeFrame } from '@/components/globe/GlobeFrame'
import { openGlobeApp } from '@/components/globe/GlobeCard'
import type { GlobeView } from '@/lib/globe'
import { useGlobeDrawerStore } from '@/stores/globeDrawerStore'

/**
 * NOT NATIVE: a God's Eye View view as a tab of an Embed tabs block. It lives only in the globe's drawer's read-only
 * block, never in a saved page, so it has no HTML of its own to parse.
 */
export const GlobeBlock = Node.create({
  name: 'globeView',
  group: 'embedTab',
  atom: true,

  addAttributes() {
    return { title: { default: '' }, view: { default: null } }
  },

  renderHTML() {
    return ['div', { 'data-type': 'globe-view' }]
  },

  addNodeView() {
    return ReactNodeViewRenderer(GlobeTab)
  },
})

const BUTTON = 'rounded-md bg-surface-0/90 p-1.5 text-ink shadow-sm hover:bg-surface-0 dark:bg-surface-900/90 dark:text-ink-inverse'

/** The globe loads the first time its tab is the open one: a 3D scene, too heavy to start behind another tab. */
function GlobeTab({ node }: NodeViewProps) {
  const ref = useRef<HTMLDivElement>(null)
  const seen = useInView(ref, { once: true })
  const view = node.attrs['view'] as GlobeView
  const full = useGlobeDrawerStore((state) => state.full)
  const setFull = useGlobeDrawerStore((state) => state.setFull)
  return <NodeViewWrapper ref={ref} contentEditable={false} className="relative min-h-10">
    {seen && <GlobeFrame view={view} />}
    <div className="absolute right-2 top-2 flex gap-1.5">
      <button type="button" onClick={() => setFull(!full)} aria-label={full ? 'Less room for the globe' : 'More room for the globe'} className={BUTTON}>
        {full ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
      </button>
      <button type="button" onClick={() => openGlobeApp(view)} aria-label="Open in God's Eye View" className={BUTTON}>
        <ArrowUpRight className="h-3.5 w-3.5" />
      </button>
    </div>
  </NodeViewWrapper>
}
