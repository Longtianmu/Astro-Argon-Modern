/** 列表和搜索只需提取纯文本，不加载详情页的媒体和代码高亮模块。 */
import type { Root } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { toText } from 'hast-util-to-text';
import { EXIT, SKIP, visit } from 'unist-util-visit';

import { buildExcerptFromPlain } from '@/utils/text';

import { isSpoiler, skipInText, textNode } from '../pipeline/hast';
import { articleSummary } from '../pipeline/summary';
import { expandShortcodes, type PostDates } from './argon';

export type ArticleInfo = PostDates & { excerpt?: string };

function textTree(html: string, dates: PostDates): Root {
  const tree = fromHtml(html, { fragment: true });
  if (html.includes('[')) expandShortcodes(tree, dates);
  return tree;
}

export function plainText(html: string): string {
  const text = /[<&]/.test(html) ? toText(fromHtml(html, { fragment: true })) : html;
  return text.replace(/\s+/g, ' ').trim();
}

/** 沿用源站返回的摘要长度与措辞，转为纯文本时保留行内代码和省略标记。 */
export function renderedExcerpt(html: string | undefined, dates: PostDates) {
  if (!html) return '';
  const tree = textTree(html, dates);
  visit(tree, 'element', (node) => {
    if (skipInText(node) || node.tagName === 'iframe') {
      node.children = [textNode(' ')];
      return SKIP;
    }
  });
  return toText(tree).replace(/\s+/g, ' ').trim();
}

/** WordPress 自动摘要可能剥掉剧透标记，甚至在剧透中途截断。 */
function exposesSpoiler(tree: Root, excerpt: string) {
  const compact = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]+/gu, '');
  const summary = compact(excerpt);
  const truncated = /(?:…|\.{3})\s*[\]】]?$/.test(excerpt);
  let exposed = false;
  visit(tree, 'element', (node) => {
    if (!isSpoiler(node)) return;
    const hidden = compact(toText(node));
    if (!hidden || !summary) return SKIP;
    if (summary.includes(hidden) || hidden.includes(summary)) {
      exposed = true;
      return EXIT;
    }
    // 仅在摘要带截断标记时检查前缀重合，避免手写摘要的末尾文字误判为剧透开头。
    if (!truncated) return SKIP;
    for (let i = Math.max(0, summary.length - hidden.length + 1); i < summary.length; i++) {
      if (hidden.startsWith(summary.slice(i))) {
        exposed = true;
        return EXIT;
      }
    }
    return SKIP;
  });
  return exposed;
}

export function wordpressSummary(tree: Root, sourceExcerpt?: string, includeCode = false) {
  const { text, metrics, plainText, hasSpoiler } = articleSummary(tree, includeCode);
  const excerpt = sourceExcerpt && (!hasSpoiler || !exposesSpoiler(tree, sourceExcerpt))
    ? sourceExcerpt : buildExcerptFromPlain(text);
  return { text, metrics, plainText, excerpt };
}

export function searchFields(html: string, post: ArticleInfo) {
  const { plainText, excerpt } = wordpressSummary(textTree(html, post), post.excerpt, true);
  return { plainText, excerpt };
}

export function parsePreview(html: string, post: ArticleInfo) {
  return wordpressSummary(textTree(html, post), post.excerpt);
}
