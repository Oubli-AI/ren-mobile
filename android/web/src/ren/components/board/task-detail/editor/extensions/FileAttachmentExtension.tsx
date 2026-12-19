import { Node, mergeAttributes } from '@tiptap/core'
import { ReactNodeViewRenderer, NodeViewWrapper } from '@tiptap/react'
import { Attachments, Attachment, AttachmentPreview, AttachmentInfo, AttachmentRemove, type AttachmentData } from '@/components/ai-elements/attachments'

export const FileAttachmentExtension = Node.create({
  name: 'fileAttachment',
  group: 'block',
  atom: true,

  addAttributes() {
    return {
      dataUrl: {
        default: '',
      },
      name: {
        default: 'attachment.txt',
      },
      size: {
        default: 0,
      },
      type: {
        default: 'text/plain',
      },
      id: {
        default: '',
      }
    }
  },

  parseHTML() {
    return [
      {
        tag: 'file-attachment',
      },
    ]
  },

  renderHTML({ HTMLAttributes }) {
    return ['file-attachment', mergeAttributes(HTMLAttributes)]
  },

  addNodeView() {
    return ReactNodeViewRenderer(FileAttachmentComponent)
  },
})

function FileAttachmentComponent(props: any) {
  const { node, deleteNode } = props
  const { dataUrl, name, type, id } = node.attrs

  const attachment: AttachmentData = {
    id: id || Math.random().toString(36).slice(2, 9),
    type: 'file',
    mediaType: type || 'text/plain',
    filename: name || 'attachment.txt',
    url: dataUrl || '',
  }

  return (
    <NodeViewWrapper className="my-4">
      <Attachments variant="list" className="max-w-md">
        <Attachment data={attachment} onRemove={() => deleteNode()}>
          <AttachmentPreview />
          <AttachmentInfo showMediaType />
          <AttachmentRemove />
        </Attachment>
      </Attachments>
    </NodeViewWrapper>
  )
}
