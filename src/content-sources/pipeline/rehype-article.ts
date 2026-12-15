/** Markdown 正文短代码展开与遮罩脚注可见性整理。 */
import type { Root } from 'hast';
import { SKIP, visit } from 'unist-util-visit';

import { skipInText } from './hast.ts';
import type { ShortcodeOptions, Translate } from './render-settings.ts';
import { expandArgonShortcodes, prepareMarkdownShortcodes, type ShortcodeDates } from './shortcodes/index.ts';
import { renderHiddenHast } from './shortcodes/renderers.ts';

interface MarkdownFile {
  value?: unknown;
  data?: { astro?: { frontmatter?: ShortcodeDates } };
}

/** GFM 会把脚注移到文末。只在隐藏段落中引用的注释也应保留遮罩。 */
function prepareFootnotes(root: Root, t: Translate) {
  const notes = root.children.find((node) => node.type === 'element' && 'dataFootnotes' in node.properties);
  if (!notes) return;
  const visible = new Set<string>();
  visit(root, 'element', (node) => {
    if (skipInText(node)) return SKIP;
    const props = node.properties;
    if ('dataFootnoteRef' in props) {
      visible.add(String(props.href));
      props.dataArgonIgnore = '';
    }
    if ('dataFootnoteBackref' in props || props.id === 'footnote-label') props.dataArgonIgnore = '';
  });
  visit(notes, 'element', (node) => {
    const id = node.properties.id;
    if (node.tagName === 'li' && id && !visible.has('#' + id)) {
      node.children = [renderHiddenHast({}, node.children, t)];
      return SKIP;
    }
  });
}

export function rehypeArticle(options: ShortcodeOptions) {
  return (root: Root, file?: MarkdownFile): void => {
    prepareMarkdownShortcodes(root, typeof file?.value === 'string' ? file.value : '');
    expandArgonShortcodes(root, file?.data?.astro?.frontmatter ?? {}, options);
    prepareFootnotes(root, options.t);
  };
}
