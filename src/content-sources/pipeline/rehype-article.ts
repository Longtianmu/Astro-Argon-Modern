/** Markdown 正文短代码展开、遮罩脚注可见性整理与封面首图提取。 */
import type { Root } from 'hast';
import { SKIP, visit } from 'unist-util-visit';

import { withArticleMetadata } from './article-metadata.ts';
import { firstArticleImage, skipInText } from './hast.ts';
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
      props.dataPagefindIgnore = '';
    }
    if ('dataFootnoteBackref' in props || props.id === 'footnote-label') props.dataPagefindIgnore = '';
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
    const astro = file?.data?.astro;
    const fields = astro?.frontmatter;
    prepareMarkdownShortcodes(root, typeof file?.value === 'string' ? file.value : '');
    expandArgonShortcodes(root, fields ?? {}, options);
    prepareFootnotes(root, options.t);
    // Astro 即将把本地图像路径替换为内部标记，先记录原始 src。
    if (astro && fields) {
      astro.frontmatter = withArticleMetadata(fields, { firstImage: firstArticleImage(root) });
    }
  };
}
