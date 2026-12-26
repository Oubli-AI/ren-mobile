import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { EmbedTabs } from '@/components/board/task-detail/editor/extensions/blocks/EmbedTabs'
import { GlobeBlock } from '@/components/board/task-detail/editor/extensions/blocks/GlobeBlock'
import '@/components/board/task-detail/editor/extensions/blocks/blocks.css'
import type { GlobeView } from '@/lib/globe'

const EXTENSIONS = [StarterKit, EmbedTabs, GlobeBlock]

/** The globe views in the pages' own Embed tabs block, a tab each; the first one is open. */
export function GlobeTabs({ views }: { views: GlobeView[] }) {
  const editor = useEditor({
    editable: false,
    extensions: EXTENSIONS,
    content: {
      type: 'doc',
      content: [{ type: 'embedTabs', content: views.map((view) => ({ type: 'globeView', attrs: { title: view.title, view } })) }],
    },
  })
  return <EditorContent editor={editor} />
}
