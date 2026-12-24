import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { EmbedTabs } from '@/components/board/task-detail/editor/extensions/blocks/EmbedTabs'
import { McpAppBlock } from '@/components/board/task-detail/editor/extensions/blocks/McpAppBlock'
import '@/components/board/task-detail/editor/extensions/blocks/blocks.css'
import { GLOBE_APP, type GlobeView } from '@/lib/globe'

const EXTENSIONS = [StarterKit, EmbedTabs, McpAppBlock]

/** The globe views in the pages' own Embed tabs block, a tab each; the first one is open. */
export function GlobeTabs({ views }: { views: GlobeView[] }) {
  const editor = useEditor({
    editable: false,
    extensions: EXTENSIONS,
    content: {
      type: 'doc',
      content: [{ type: 'embedTabs', content: views.map(({ title, input, result }) => ({ type: 'mcpApp', attrs: { title, app: GLOBE_APP, input, result } })) }],
    },
  })
  return <EditorContent editor={editor} />
}
