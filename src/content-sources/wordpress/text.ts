/** 列表和搜索只需提取纯文本，不加载详情页的媒体和代码高亮模块。 */
import type { Root } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { toText } from 'hast-util-to-text';

import { buildExcerptFromPlain } from '@/utils/text';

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

/** WordPress 生成的摘要可能已丢失隐藏标记。正文含剧透时只能从可见部分提取摘要。 */
export function wordpressSummary(tree: Root, sourceExcerpt?: string, includeCode = false) {
  const { text, metrics, plainText, hasSpoiler } = articleSummary(tree, includeCode);
  const excerpt = sourceExcerpt && !hasSpoiler ? sourceExcerpt : buildExcerptFromPlain(text);
  return { text, metrics, plainText, excerpt };
}

export function searchFields(html: string, post: ArticleInfo) {
  const { plainText, excerpt } = wordpressSummary(textTree(html, post), post.excerpt, true);
  return { plainText, excerpt };
}

export function parsePreview(html: string, post: ArticleInfo) {
  return wordpressSummary(textTree(html, post), post.excerpt);
}
