import BulletList from '@tiptap/extension-bullet-list';
import Heading from '@tiptap/extension-heading';
import Link from '@tiptap/extension-link';
import OrderedList from '@tiptap/extension-ordered-list';
import Paragraph from '@tiptap/extension-paragraph';
import TextAlign from '@tiptap/extension-text-align';
import Underline from '@tiptap/extension-underline';
import StarterKit from '@tiptap/starter-kit';

const HEADING_CLASSES: Record<number, string> = {
  1: 'text-2xl font-bold mb-4 text-gray-900',
  2: 'text-xl font-bold mb-3 text-gray-800',
  3: 'text-lg font-semibold mb-2 text-gray-800',
};

export function createEditorExtensions() {
  return [
    StarterKit.configure({
      heading: false,
      paragraph: false,
      bulletList: false,
      orderedList: false,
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
        const classes = HEADING_CLASSES[level as number] ?? HEADING_CLASSES[1];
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
  ];
}
