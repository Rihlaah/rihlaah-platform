'use client'

import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import Link from '@tiptap/extension-link'
import TextAlign from '@tiptap/extension-text-align'
import Heading from '@tiptap/extension-heading'
import Paragraph from '@tiptap/extension-paragraph'
import BulletList from '@tiptap/extension-bullet-list'
import OrderedList from '@tiptap/extension-ordered-list'
import { ReactNode, useEffect, forwardRef, useImperativeHandle } from 'react'
import { 
  Bold, 
  Italic, 
  Underline as UnderlineIcon, 
  AlignLeft, 
  AlignCenter, 
  AlignRight, 
  List, 
  ListOrdered,
  Heading1,
  Heading2,
  Heading3
} from 'lucide-react'

interface RichTextEditorProps {
  content: string
  onChange: (html: string) => void
  children?: ReactNode
}

export interface RichTextEditorRef {
  insertContent: (text: string) => void
}

const RichTextEditor = forwardRef<RichTextEditorRef, RichTextEditorProps>(
  ({ content, onChange, children }, ref) => {
  const editor = useEditor({
    immediatelyRender: false, // Prevent SSR hydration mismatches
    extensions: [
      StarterKit.configure({
        heading: false, // We voegen heading handmatig toe voor custom classes
        paragraph: false, // We voegen paragraph handmatig toe voor custom classes
        bulletList: false, // We voegen bulletList handmatig toe voor custom classes
        orderedList: false, // We voegen orderedList handmatig toe voor custom classes
      }),
      Underline,
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          class: 'text-blue-600 underline hover:text-blue-800',
        },
      }),
      TextAlign.configure({
        types: ['heading', 'paragraph'],
      }),
      Heading.configure({
        levels: [1, 2, 3],
      }).extend({
        renderHTML({ node, HTMLAttributes }) {
          const level = this.options.levels.includes(node.attrs.level) 
            ? node.attrs.level 
            : this.options.levels[0]
          const classes = {
            1: 'text-2xl font-bold mb-4 text-gray-900', // H1 stijl
            2: 'text-xl font-bold mb-3 text-gray-800',  // H2 stijl
            3: 'text-lg font-semibold mb-2 text-gray-800', // H3 stijl
          }[level as 1 | 2 | 3]
          return [`h${level}`, { ...HTMLAttributes, class: classes }, 0]
        },
      }),
      Paragraph.extend({
        renderHTML({ HTMLAttributes }) {
          return ['p', { ...HTMLAttributes, class: 'mb-4 text-gray-600 leading-relaxed' }, 0]
        },
      }),
      BulletList.extend({
        renderHTML({ HTMLAttributes }) {
          return ['ul', { ...HTMLAttributes, class: 'list-disc pl-5 mb-4 space-y-1' }, 0]
        },
      }),
      OrderedList.extend({
        renderHTML({ HTMLAttributes }) {
          return ['ol', { ...HTMLAttributes, class: 'list-decimal pl-5 mb-4 space-y-1' }, 0]
        },
      }),
    ],
    content,
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML())
    },
    editorProps: {
      attributes: {
        class: 'focus:outline-none min-h-[300px] p-4',
      },
    },
  })

  // Update editor content when prop changes
  useEffect(() => {
    if (editor && content !== editor.getHTML()) {
      editor.commands.setContent(content)
    }
  }, [content, editor])

  // Expose insertContent method via ref
  useImperativeHandle(ref, () => ({
    insertContent: (text: string) => {
      if (editor) {
        editor.chain().focus().insertContent(text).run()
      }
    },
  }), [editor])

  if (!editor) {
    return null
  }

  const toggleHeading = (level: 1 | 2 | 3) => {
    editor.chain().focus().toggleHeading({ level }).run()
  }

  const toggleBold = () => {
    editor.chain().focus().toggleBold().run()
  }

  const toggleItalic = () => {
    editor.chain().focus().toggleItalic().run()
  }

  const toggleUnderline = () => {
    editor.chain().focus().toggleUnderline().run()
  }

  const toggleBulletList = () => {
    editor.chain().focus().toggleBulletList().run()
  }

  const toggleOrderedList = () => {
    editor.chain().focus().toggleOrderedList().run()
  }

  const setTextAlign = (align: 'left' | 'center' | 'right') => {
    editor.chain().focus().setTextAlign(align).run()
  }

  const isActive = (name: string | { textAlign?: string }, options?: any) => {
    if (typeof name === 'object' && name.textAlign) {
      return editor.isActive({ textAlign: name.textAlign })
    }
    if (name === 'heading') {
      return editor.isActive('heading', options)
    }
    return editor.isActive(name as string)
  }

  return (
    <div className="w-full">
      {/* Toolbar */}
      <div className="border border-gray-300 rounded-t-lg bg-gray-50 p-2 flex flex-wrap items-center gap-2">
        {/* Heading buttons */}
        <div className="flex items-center gap-1 border-r border-gray-300 pr-2 mr-2">
          <button
            type="button"
            onClick={() => toggleHeading(1)}
            className={`px-2 py-1.5 rounded hover:bg-gray-100 transition-colors ${
              isActive('heading', { level: 1 })
                ? 'bg-yellow-400 text-gray-800'
                : 'bg-white text-gray-700'
            }`}
            title="Heading 1"
          >
            <Heading1 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => toggleHeading(2)}
            className={`px-2 py-1.5 rounded hover:bg-gray-100 transition-colors ${
              isActive('heading', { level: 2 })
                ? 'bg-yellow-400 text-gray-800'
                : 'bg-white text-gray-700'
            }`}
            title="Heading 2"
          >
            <Heading2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => toggleHeading(3)}
            className={`px-2 py-1.5 rounded hover:bg-gray-100 transition-colors ${
              isActive('heading', { level: 3 })
                ? 'bg-yellow-400 text-gray-800'
                : 'bg-white text-gray-700'
            }`}
            title="Heading 3"
          >
            <Heading3 className="h-4 w-4" />
          </button>
        </div>

        {/* Text formatting buttons */}
        <div className="flex items-center gap-1 border-r border-gray-300 pr-2 mr-2">
          <button
            type="button"
            onClick={toggleBold}
            className={`px-2 py-1.5 rounded hover:bg-gray-100 transition-colors ${
              isActive('bold')
                ? 'bg-yellow-400 text-gray-800'
                : 'bg-white text-gray-700'
            }`}
            title="Bold"
          >
            <Bold className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={toggleItalic}
            className={`px-2 py-1.5 rounded hover:bg-gray-100 transition-colors ${
              isActive('italic')
                ? 'bg-yellow-400 text-gray-800'
                : 'bg-white text-gray-700'
            }`}
            title="Italic"
          >
            <Italic className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={toggleUnderline}
            className={`px-2 py-1.5 rounded hover:bg-gray-100 transition-colors ${
              isActive('underline')
                ? 'bg-yellow-400 text-gray-800'
                : 'bg-white text-gray-700'
            }`}
            title="Underline"
          >
            <UnderlineIcon className="h-4 w-4" />
          </button>
        </div>

        {/* List buttons */}
        <div className="flex items-center gap-1 border-r border-gray-300 pr-2 mr-2">
          <button
            type="button"
            onClick={toggleBulletList}
            className={`px-2 py-1.5 rounded hover:bg-gray-100 transition-colors ${
              isActive('bulletList')
                ? 'bg-yellow-400 text-gray-800'
                : 'bg-white text-gray-700'
            }`}
            title="Bullet List"
          >
            <List className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={toggleOrderedList}
            className={`px-2 py-1.5 rounded hover:bg-gray-100 transition-colors ${
              isActive('orderedList')
                ? 'bg-yellow-400 text-gray-800'
                : 'bg-white text-gray-700'
            }`}
            title="Ordered List"
          >
            <ListOrdered className="h-4 w-4" />
          </button>
        </div>

        {/* Alignment buttons */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTextAlign('left')}
            className={`px-2 py-1.5 rounded hover:bg-gray-100 transition-colors ${
              isActive({ textAlign: 'left' })
                ? 'bg-yellow-400 text-gray-800'
                : 'bg-white text-gray-700'
            }`}
            title="Align Left"
          >
            <AlignLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setTextAlign('center')}
            className={`px-2 py-1.5 rounded hover:bg-gray-100 transition-colors ${
              isActive({ textAlign: 'center' })
                ? 'bg-yellow-400 text-gray-800'
                : 'bg-white text-gray-700'
            }`}
            title="Align Center"
          >
            <AlignCenter className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setTextAlign('right')}
            className={`px-2 py-1.5 rounded hover:bg-gray-100 transition-colors ${
              isActive({ textAlign: 'right' })
                ? 'bg-yellow-400 text-gray-800'
                : 'bg-white text-gray-700'
            }`}
            title="Align Right"
          >
            <AlignRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Editor Container */}
      <div className="border border-t-0 border-gray-300 rounded-b-lg focus-within:ring-2 focus-within:ring-yellow-400 focus-within:border-yellow-400 min-h-[300px] bg-white">
        <EditorContent editor={editor} />
      </div>

      {/* Children (Template Toolbar) */}
      {children && (
        <div className="mt-2">
          {children}
        </div>
      )}
    </div>
  )
})

RichTextEditor.displayName = 'RichTextEditor'

export default RichTextEditor

