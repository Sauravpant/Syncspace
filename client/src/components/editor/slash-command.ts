import { Extension, type Editor, type Range } from '@tiptap/react';
import Suggestion, { type SuggestionProps } from '@tiptap/suggestion';

export type SlashItem = {
  title: string;
  description: string;
  keywords: string[];
  run: (editor: Editor, range: Range) => void;
};

export const SLASH_ITEMS: SlashItem[] = [
  {
    title: 'Heading 1',
    description: 'Large section heading',
    keywords: ['h1', 'heading', 'title'],
    run: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 1 }).run(),
  },
  {
    title: 'Heading 2',
    description: 'Medium section heading',
    keywords: ['h2', 'heading', 'subtitle'],
    run: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 2 }).run(),
  },
  {
    title: 'Heading 3',
    description: 'Small section heading',
    keywords: ['h3', 'heading'],
    run: (e, r) => e.chain().focus().deleteRange(r).setHeading({ level: 3 }).run(),
  },
  {
    title: 'Bullet list',
    description: 'Simple bulleted list',
    keywords: ['bullet', 'ul', 'list'],
    run: (e, r) => e.chain().focus().deleteRange(r).toggleBulletList().run(),
  },
  {
    title: 'Numbered list',
    description: 'List with numbering',
    keywords: ['numbered', 'ol', 'ordered', 'list'],
    run: (e, r) => e.chain().focus().deleteRange(r).toggleOrderedList().run(),
  },
  {
    title: 'To-do list',
    description: 'Track tasks with checkboxes',
    keywords: ['todo', 'task', 'checkbox'],
    run: (e, r) => e.chain().focus().deleteRange(r).toggleTaskList().run(),
  },
  {
    title: 'Quote',
    description: 'Capture a quotation',
    keywords: ['quote', 'blockquote'],
    run: (e, r) => e.chain().focus().deleteRange(r).toggleBlockquote().run(),
  },
  {
    title: 'Code block',
    description: 'Code with syntax highlighting',
    keywords: ['code', 'snippet'],
    run: (e, r) => e.chain().focus().deleteRange(r).toggleCodeBlock().run(),
  },
  {
    title: 'Divider',
    description: 'Horizontal line',
    keywords: ['divider', 'hr', 'rule', 'line'],
    run: (e, r) => e.chain().focus().deleteRange(r).setHorizontalRule().run(),
  },
  {
    title: 'Image',
    description: 'Embed an image from a URL',
    keywords: ['image', 'img', 'picture'],
    run: (e, r) => {
      const src = window.prompt('Image URL');
      const chain = e.chain().focus().deleteRange(r);
      if (src) chain.setImage({ src });
      chain.run();
    },
  },
  {
    title: 'Table',
    description: '3×3 table',
    keywords: ['table', 'grid'],
    run: (e, r) =>
      e.chain().focus().deleteRange(r).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
];

export function filterSlashItems(query: string): SlashItem[] {
  const q = query.toLowerCase();
  return SLASH_ITEMS.filter(
    (item) => item.title.toLowerCase().includes(q) || item.keywords.some((k) => k.startsWith(q)),
  );
}

export type SlashMenuState = {
  items: SlashItem[];
  selected: number;
  rect: DOMRect | null;
  select: (item: SlashItem) => void;
} | null;

/**
 * `/` at the start of a line opens the command menu. Rendering is handed to
 * React through `onChange`; keyboard navigation lives here so the editor
 * keeps focus.
 */
export function createSlashCommand(onChange: (state: SlashMenuState) => void) {
  return Extension.create({
    name: 'slashCommand',
    addProseMirrorPlugins() {
      return [
        Suggestion<SlashItem, SlashItem>({
          editor: this.editor,
          char: '/',
          startOfLine: true,
          items: ({ query }) => filterSlashItems(query),
          command: ({ editor, range, props }) => props.run(editor, range),
          render: () => {
            let props: SuggestionProps<SlashItem, SlashItem> | null = null;
            let selected = 0;
            const publish = () =>
              onChange(
                props && props.items.length
                  ? {
                      items: props.items,
                      selected,
                      rect: props.clientRect?.() ?? null,
                      select: (item) => props?.command(item),
                    }
                  : null,
              );
            return {
              onStart: (p) => {
                props = p;
                selected = 0;
                publish();
              },
              onUpdate: (p) => {
                props = p;
                selected = 0;
                publish();
              },
              onKeyDown: ({ event }) => {
                if (!props?.items.length) return false;
                const count = props.items.length;
                if (event.key === 'ArrowDown') selected = (selected + 1) % count;
                else if (event.key === 'ArrowUp') selected = (selected - 1 + count) % count;
                else if (event.key === 'Enter') {
                  const item = props.items[selected];
                  if (item) props.command(item);
                  return true;
                } else if (event.key === 'Escape') {
                  props = null;
                  publish();
                  return true;
                } else return false;
                publish();
                return true;
              },
              onExit: () => {
                props = null;
                publish();
              },
            };
          },
        }),
      ];
    },
  });
}
