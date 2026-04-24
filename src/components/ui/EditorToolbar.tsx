'use client';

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

import type { Editor } from '@tiptap/react';

interface EditorToolbarProps {
  editor: Editor;
}

function getButtonClass(isActive: boolean) {
  const base = 'rounded px-2 py-1.5 transition-colors hover:bg-gray-100';
  return isActive ? `${base} bg-yellow-400 text-gray-800` : `${base} bg-white text-gray-700`;
}

function HeadingButtons({ editor }: EditorToolbarProps) {
  return (
    <div className="mr-2 flex items-center gap-1 border-r border-gray-300 pr-2">
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
        className={getButtonClass(editor.isActive('heading', { level: 1 }))}
        title="Heading 1"
      >
        <Heading1 className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        className={getButtonClass(editor.isActive('heading', { level: 2 }))}
        title="Heading 2"
      >
        <Heading2 className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
        className={getButtonClass(editor.isActive('heading', { level: 3 }))}
        title="Heading 3"
      >
        <Heading3 className="h-4 w-4" />
      </button>
    </div>
  );
}

function FormattingButtons({ editor }: EditorToolbarProps) {
  return (
    <div className="mr-2 flex items-center gap-1 border-r border-gray-300 pr-2">
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleBold().run()}
        className={getButtonClass(editor.isActive('bold'))}
        title="Bold"
      >
        <Bold className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleItalic().run()}
        className={getButtonClass(editor.isActive('italic'))}
        title="Italic"
      >
        <Italic className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleUnderline().run()}
        className={getButtonClass(editor.isActive('underline'))}
        title="Underline"
      >
        <UnderlineIcon className="h-4 w-4" />
      </button>
    </div>
  );
}

function ListButtons({ editor }: EditorToolbarProps) {
  return (
    <div className="mr-2 flex items-center gap-1 border-r border-gray-300 pr-2">
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleBulletList().run()}
        className={getButtonClass(editor.isActive('bulletList'))}
        title="Bullet List"
      >
        <List className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
        className={getButtonClass(editor.isActive('orderedList'))}
        title="Ordered List"
      >
        <ListOrdered className="h-4 w-4" />
      </button>
    </div>
  );
}

function AlignmentButtons({ editor }: EditorToolbarProps) {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => editor.chain().focus().setTextAlign('left').run()}
        className={getButtonClass(editor.isActive({ textAlign: 'left' }))}
        title="Align Left"
      >
        <AlignLeft className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().setTextAlign('center').run()}
        className={getButtonClass(editor.isActive({ textAlign: 'center' }))}
        title="Align Center"
      >
        <AlignCenter className="h-4 w-4" />
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().setTextAlign('right').run()}
        className={getButtonClass(editor.isActive({ textAlign: 'right' }))}
        title="Align Right"
      >
        <AlignRight className="h-4 w-4" />
      </button>
    </div>
  );
}

export default function EditorToolbar({ editor }: EditorToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-t-lg border border-gray-300 bg-gray-50 p-2">
      <HeadingButtons editor={editor} />
      <FormattingButtons editor={editor} />
      <ListButtons editor={editor} />
      <AlignmentButtons editor={editor} />
    </div>
  );
}
