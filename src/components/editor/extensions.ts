import { Extension, Node, mergeAttributes } from '@tiptap/core';
import { Color } from '@tiptap/extension-color';
import { Highlight } from '@tiptap/extension-highlight';
import Image from '@tiptap/extension-image';
import { Link } from '@tiptap/extension-link';
import { Placeholder } from '@tiptap/extension-placeholder';
import { Table } from '@tiptap/extension-table';
import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableRow } from '@tiptap/extension-table-row';
import { TextStyle } from '@tiptap/extension-text-style';
import { Underline } from '@tiptap/extension-underline';
import { ReactNodeViewRenderer } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { CalloutNodeView } from '@/components/editor/CalloutNodeView';
import { OfflineImageNodeView } from '@/components/editor/OfflineImageNodeView';
import type { CalloutTone } from '@/lib/report-constants';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    callout: {
      setCallout: (attrs?: { tone?: CalloutTone }) => ReturnType;
      toggleCallout: (attrs?: { tone?: CalloutTone }) => ReturnType;
    };
  }
}

/**
 * Adds automatic directional detection (`dir="auto"`) to bilingual text blocks.
 */
export const AutoDirExtension = Extension.create({
  name: 'autoDir',

  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading', 'blockquote', 'listItem'],
        attributes: {
          dir: {
            default: 'auto',
            parseHTML: (element) => element.getAttribute('dir') || 'auto',
            renderHTML: (attributes) => ({
              dir: attributes.dir || 'auto',
            }),
          },
        },
      },
    ];
  },
});

/**
 * Semantic callout container supporting `info`, `warning`, and `key` tones.
 */
export const CalloutExtension = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,

  addAttributes() {
    return {
      tone: {
        default: 'info',
        parseHTML: (element) => element.getAttribute('data-tone') || 'info',
        renderHTML: (attributes) => ({
          'data-tone': attributes.tone || 'info',
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-callout]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-callout': '', dir: 'auto' }),
      0,
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutNodeView);
  },

  addCommands() {
    return {
      setCallout:
        (attrs) =>
        ({ commands }) => {
          return commands.wrapIn(this.name, { tone: attrs?.tone ?? 'info' });
        },
      toggleCallout:
        (attrs) =>
        ({ commands }) => {
          return commands.toggleWrap(this.name, {
            tone: attrs?.tone ?? 'info',
          });
        },
    };
  },
});

/**
 * Extended Link mark preserving `data-ref-id` for attached offline/online study sources.
 */
export const RefLinkExtension = Link.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      refId: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-ref-id'),
        renderHTML: (attributes) =>
          attributes.refId ? { 'data-ref-id': attributes.refId } : {},
      },
    };
  },
});

/**
 * Extended Image node preserving `data-attachment-id` so inline images render directly
 * from Dexie IndexedDB Blobs offline without Base64 bloat in MongoDB.
 */
export const OfflineImageExtension = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      attachmentId: {
        default: null,
        parseHTML: (element) => element.getAttribute('data-attachment-id'),
        renderHTML: (attributes) =>
          attributes.attachmentId
            ? { 'data-attachment-id': attributes.attachmentId }
            : {},
      },
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(OfflineImageNodeView);
  },
});

export function createResearchEditorExtensions() {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: false,
      underline: false,
    }),
    AutoDirExtension,
    TextStyle,
    Color,
    Underline,
    Highlight.configure({ multicolor: true }),
    RefLinkExtension.configure({
      openOnClick: false,
      autolink: true,
      HTMLAttributes: {
        class: 'research-ref-link',
      },
    }),
    OfflineImageExtension.configure({
      inline: false,
      allowBase64: false,
    }),
    Placeholder.configure({
      placeholder:
        'ابدأ كتابة محتوى التقرير البحثي هنا... يدعم العربية والإنجليزية تلقائيًا.',
    }),
    CalloutExtension,
    Table.configure({
      resizable: false,
      renderWrapper: true,
      HTMLAttributes: {
        dir: 'auto',
      },
    }),
    TableRow,
    TableHeader,
    TableCell,
  ];
}
