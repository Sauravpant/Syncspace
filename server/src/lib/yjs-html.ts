import * as Y from 'yjs';
import { FRAGMENT } from '@/ws/persistence';

type Attrs = Record<string, unknown>;

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const SIMPLE_TAGS: Record<string, string> = {
  paragraph: 'p',
  blockquote: 'blockquote',
  bulletList: 'ul',
  orderedList: 'ol',
  listItem: 'li',
  table: 'table',
  tableRow: 'tr',
  tableHeader: 'th',
  tableCell: 'td',
};

const SAFE_URL = /^(https?:|mailto:|data:image\/)/i;

function styleOf(attrs: Attrs): string {
  const align = attrs.textAlign;
  return typeof align === 'string' && align !== 'left' ? ` style="text-align:${esc(align)}"` : '';
}

function textHtml(node: Y.XmlText): string {
  return (node.toDelta() as { insert: unknown; attributes?: Attrs }[])
    .map(({ insert, attributes: marks = {} }) => {
      if (typeof insert !== 'string') return '';
      let out = esc(insert);
      if (marks.code) out = `<code>${out}</code>`;
      if (marks.bold) out = `<strong>${out}</strong>`;
      if (marks.italic) out = `<em>${out}</em>`;
      if (marks.underline) out = `<u>${out}</u>`;
      if (marks.strike) out = `<s>${out}</s>`;
      const href = (marks.link as { href?: unknown } | undefined)?.href;
      if (typeof href === 'string' && SAFE_URL.test(href))
        out = `<a href="${esc(href)}">${out}</a>`;
      return out;
    })
    .join('');
}

function childrenHtml(node: Y.XmlFragment | Y.XmlElement): string {
  return node
    .toArray()
    .map((child) =>
      child instanceof Y.XmlText ? textHtml(child) : elementHtml(child as Y.XmlElement),
    )
    .join('');
}

function elementHtml(el: Y.XmlElement): string {
  const attrs = el.getAttributes() as Attrs;
  const inner = childrenHtml(el);
  switch (el.nodeName) {
    case 'heading': {
      const level = Math.min(Math.max(Number(attrs.level) || 1, 1), 6);
      return `<h${level}${styleOf(attrs)}>${inner}</h${level}>`;
    }
    case 'codeBlock':
      return `<pre><code>${inner}</code></pre>`;
    case 'horizontalRule':
      return '<hr>';
    case 'hardBreak':
      return '<br>';
    case 'image': {
      const src = typeof attrs.src === 'string' && SAFE_URL.test(attrs.src) ? attrs.src : '';
      return src ? `<img src="${esc(src)}" alt="${esc(String(attrs.alt ?? ''))}">` : '';
    }
    case 'taskList':
      return `<ul class="task-list">${inner}</ul>`;
    case 'taskItem':
      return `<li>${attrs.checked ? '&#9745;' : '&#9744;'} ${inner}</li>`;
    case 'orderedList': {
      const start = Number(attrs.start);
      return start > 1 ? `<ol start="${start}">${inner}</ol>` : `<ol>${inner}</ol>`;
    }
    default: {
      const tag = SIMPLE_TAGS[el.nodeName] ?? 'div';
      const span = ['colspan', 'rowspan']
        .filter((k) => Number(attrs[k]) > 1)
        .map((k) => ` ${k}="${Number(attrs[k])}"`)
        .join('');
      return `<${tag}${span}${styleOf(attrs)}>${inner}</${tag}>`;
    }
  }
}

export function docToHtml(doc: Y.Doc): string {
  return childrenHtml(doc.getXmlFragment(FRAGMENT));
}

const INLINE = new Set(['hardBreak', 'image']);

/** Plain text with a blank line between blocks, so paragraph-level analysis works. */
export function docToText(doc: Y.Doc): string {
  const blocks: string[] = [];
  const walk = (node: Y.XmlFragment | Y.XmlElement): string =>
    node
      .toArray()
      .map((child) => {
        if (child instanceof Y.XmlText) {
          return (child.toDelta() as { insert: unknown }[])
            .map((op) => (typeof op.insert === 'string' ? op.insert : ''))
            .join('');
        }
        const el = child as Y.XmlElement;
        if (el.nodeName === 'hardBreak') return '\n';
        const hasBlocks = el
          .toArray()
          .some((c) => c instanceof Y.XmlElement && !INLINE.has(c.nodeName));
        if (hasBlocks) {
          walk(el);
          return '';
        }
        const text = walk(el).trim();
        if (text) blocks.push(text);
        return '';
      })
      .join('');
  walk(doc.getXmlFragment(FRAGMENT));
  return blocks.join('\n\n');
}
