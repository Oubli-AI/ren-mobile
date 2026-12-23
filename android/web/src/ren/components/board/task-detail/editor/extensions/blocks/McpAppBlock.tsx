import { useRef } from 'react'
import { Node } from '@tiptap/core'
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react'
import { useInView } from 'motion/react'
import { McpAppView, type McpAppViewProps } from '@/components/agent-panel/McpAppView'

/**
 * NOT NATIVE: an MCP App as a tab of an Embed tabs block, drawn by the chat's own `McpAppView`. It lives only in a
 * drawer's read-only block (the globe's), never in a saved page, so it has no HTML of its own to parse.
 */
export const McpAppBlock = Node.create({
  name: 'mcpApp',
  group: 'embedTab',
  atom: true,

  addAttributes() {
    return { title: { default: '' }, app: { default: null }, part: { default: null } }
  },

  renderHTML() {
    return ['div', { 'data-type': 'mcp-app' }]
  },

  addNodeView() {
    return ReactNodeViewRenderer(McpAppTab)
  },
})

/** The app starts the first time its tab is the open one: a globe is a 3D scene, too heavy to start behind another tab. */
function McpAppTab({ node }: NodeViewProps) {
  const ref = useRef<HTMLDivElement>(null)
  const seen = useInView(ref, { once: true })
  const { app, part } = node.attrs as McpAppViewProps
  return <NodeViewWrapper ref={ref} contentEditable={false} className="min-h-10">
    {seen && <McpAppView app={app} part={part} />}
  </NodeViewWrapper>
}
