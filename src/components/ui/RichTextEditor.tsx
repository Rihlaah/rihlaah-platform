'use client';

import { forwardRef, useEffect, useImperativeHandle } from 'react';

import { EditorContent, useEditor } from '@tiptap/react';

import { createEditorExtensions } from './editor-config';
import EditorToolbar from './EditorToolbar';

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
      immediatelyRender: false,
      extensions: createEditorExtensions(),
      content,
      onUpdate: ({ editor: currentEditor }) => {
        onChange(currentEditor.getHTML());
      },
      editorProps: {
        attributes: {
          class: 'focus:outline-none min-h-[300px] p-4',
        },
      },
    });

    useEffect(() => {
      if (editor && content !== editor.getHTML()) {
        editor.commands.setContent(content);
      }
    }, [content, editor]);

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

    return (
      <div className="w-full">
        <EditorToolbar editor={editor} />

        <div className="min-h-[300px] rounded-b-lg border border-t-0 border-gray-300 bg-white focus-within:border-yellow-400 focus-within:ring-2 focus-within:ring-yellow-400">
          <EditorContent editor={editor} />
        </div>

        {children && <div className="mt-2">{children}</div>}
      </div>
    );
  },
);

RichTextEditor.displayName = 'RichTextEditor';

export default RichTextEditor;
