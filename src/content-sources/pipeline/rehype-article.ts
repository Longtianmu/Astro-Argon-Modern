/** Markdown 正文的处理顺序同时决定详情字数、脚注可见性和封面候选。 */
import type { Root } from 'hast';
import { SKIP, visit } from 'unist-util-visit';

import { argonCounts } from './argon-counts.ts';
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
    // 原版详情页统计展开前的文字。脚注则必须等遮罩展开后才能判断可见性。
    const sourceCounts = fields && argonCounts(root);
    expandArgonShortcodes(root, fields ?? {}, options);
    prepareFootnotes(root, options.t);
    // Astro 即将把本地图像路径替换为内部标记，先记录原始 src。
    if (astro && fields && sourceCounts) {
      astro.frontmatter = withArticleMetadata(fields, { sourceCounts, firstImage: firstArticleImage(root) });
    }
  };
}
