'use client';

import { forwardRef, useEffect, useImperativeHandle } from 'react';

import BulletList from '@tiptap/extension-bullet-list';
import Heading from '@tiptap/extension-heading';
import Link from '@tiptap/extension-link';
import OrderedList from '@tiptap/extension-ordered-list';
import Paragraph from '@tiptap/extension-paragraph';
import TextAlign from '@tiptap/extension-text-align';
import Underline from '@tiptap/extension-underline';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Underline as UnderlineIcon,
} from 'lucide-react';

import type { ReactNode } from 'react';

interface RichTextEditorProps {
  content: string;
  onChange: (html: string) => void;
  children?: ReactNode;
}

export interface RichTextEditorRef {
  insertContent: (text: string) => void;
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
              : this.options.levels[0];
            const classes = {
              1: 'text-2xl font-bold mb-4 text-gray-900', // H1 stijl
              2: 'text-xl font-bold mb-3 text-gray-800', // H2 stijl
              3: 'text-lg font-semibold mb-2 text-gray-800', // H3 stijl
            }[level as 1 | 2 | 3];
            return [`h${level}`, { ...HTMLAttributes, class: classes }, 0];
          },
        }),
        Paragraph.extend({
          renderHTML({ HTMLAttributes }) {
            return ['p', { ...HTMLAttributes, class: 'mb-4 text-gray-600 leading-relaxed' }, 0];
          },
        }),
        BulletList.extend({
          renderHTML({ HTMLAttributes }) {
            return ['ul', { ...HTMLAttributes, class: 'list-disc pl-5 mb-4 space-y-1' }, 0];
          },
        }),
        OrderedList.extend({
          renderHTML({ HTMLAttributes }) {
            return ['ol', { ...HTMLAttributes, class: 'list-decimal pl-5 mb-4 space-y-1' }, 0];
          },
        }),
      ],
      content,
      onUpdate: ({ editor }) => {
        onChange(editor.getHTML());
      },
      editorProps: {
        attributes: {
          class: 'focus:outline-none min-h-[300px] p-4',
        },
      },
    });

    // Update editor content when prop changes
    useEffect(() => {
      if (editor && content !== editor.getHTML()) {
        editor.commands.setContent(content);
      }
    }, [content, editor]);

    // Expose insertContent method via ref
    useImperativeHandle(
      ref,
      () => ({
        insertContent: (text: string) => {
          if (editor) {
            editor.chain().focus().insertContent(text).run();
          }
        },
      }),
      [editor],
    );

    if (!editor) {
      return null;
    }

    const toggleHeading = (level: 1 | 2 | 3) => {
      editor.chain().focus().toggleHeading({ level }).run();
    };

    const toggleBold = () => {
      editor.chain().focus().toggleBold().run();
    };

    const toggleItalic = () => {
      editor.chain().focus().toggleItalic().run();
    };

    const toggleUnderline = () => {
      editor.chain().focus().toggleUnderline().run();
    };

    const toggleBulletList = () => {
      editor.chain().focus().toggleBulletList().run();
    };

    const toggleOrderedList = () => {
      editor.chain().focus().toggleOrderedList().run();
    };

    const setTextAlign = (align: 'left' | 'center' | 'right') => {
      editor.chain().focus().setTextAlign(align).run();
    };

    const isActive = (name: string | { textAlign?: string }, options?: Record<string, unknown>) => {
      if (typeof name === 'object' && name.textAlign) {
        return editor.isActive({ textAlign: name.textAlign });
      }
      if (name === 'heading') {
        return editor.isActive('heading', options);
      }
      return editor.isActive(name as string);
    };

    return (
      <div className="w-full">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 rounded-t-lg border border-gray-300 bg-gray-50 p-2">
          {/* Heading buttons */}
          <div className="mr-2 flex items-center gap-1 border-r border-gray-300 pr-2">
            <button
              type="button"
              onClick={() => toggleHeading(1)}
              className={`rounded px-2 py-1.5 transition-colors hover:bg-gray-100 ${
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
              className={`rounded px-2 py-1.5 transition-colors hover:bg-gray-100 ${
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
              className={`rounded px-2 py-1.5 transition-colors hover:bg-gray-100 ${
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
          <div className="mr-2 flex items-center gap-1 border-r border-gray-300 pr-2">
            <button
              type="button"
              onClick={toggleBold}
              className={`rounded px-2 py-1.5 transition-colors hover:bg-gray-100 ${
                isActive('bold') ? 'bg-yellow-400 text-gray-800' : 'bg-white text-gray-700'
              }`}
              title="Bold"
            >
              <Bold className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleItalic}
              className={`rounded px-2 py-1.5 transition-colors hover:bg-gray-100 ${
                isActive('italic') ? 'bg-yellow-400 text-gray-800' : 'bg-white text-gray-700'
              }`}
              title="Italic"
            >
              <Italic className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleUnderline}
              className={`rounded px-2 py-1.5 transition-colors hover:bg-gray-100 ${
                isActive('underline') ? 'bg-yellow-400 text-gray-800' : 'bg-white text-gray-700'
              }`}
              title="Underline"
            >
              <UnderlineIcon className="h-4 w-4" />
            </button>
          </div>

          {/* List buttons */}
          <div className="mr-2 flex items-center gap-1 border-r border-gray-300 pr-2">
            <button
              type="button"
              onClick={toggleBulletList}
              className={`rounded px-2 py-1.5 transition-colors hover:bg-gray-100 ${
                isActive('bulletList') ? 'bg-yellow-400 text-gray-800' : 'bg-white text-gray-700'
              }`}
              title="Bullet List"
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={toggleOrderedList}
              className={`rounded px-2 py-1.5 transition-colors hover:bg-gray-100 ${
                isActive('orderedList') ? 'bg-yellow-400 text-gray-800' : 'bg-white text-gray-700'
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
              className={`rounded px-2 py-1.5 transition-colors hover:bg-gray-100 ${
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
              className={`rounded px-2 py-1.5 transition-colors hover:bg-gray-100 ${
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
              className={`rounded px-2 py-1.5 transition-colors hover:bg-gray-100 ${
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
        <div className="min-h-[300px] rounded-b-lg border border-t-0 border-gray-300 bg-white focus-within:border-yellow-400 focus-within:ring-2 focus-within:ring-yellow-400">
          <EditorContent editor={editor} />
        </div>

        {/* Children (Template Toolbar) */}
        {children && <div className="mt-2">{children}</div>}
      </div>
    );
  },
);

RichTextEditor.displayName = 'RichTextEditor';

export default RichTextEditor;
