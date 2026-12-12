/** 列表和搜索只处理文字，不加载详情页的媒体与代码渲染器。 */
import type { Root } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { toText } from 'hast-util-to-text';

import { articleSummary } from '../pipeline/summary';
import { expandShortcodes, type PostDates } from './argon';

function articleText(tree: Root): string {
  return toText(tree).replace(/\s+/g, ' ').trim();
}

function textTree(html: string, dates?: PostDates): Root {
  const tree = fromHtml(html, { fragment: true });
  if (dates && html.includes('[')) expandShortcodes(tree, dates);
  return tree;
}

export function plainText(html: string, dates?: PostDates): string {
  return articleText(textTree(html, dates));
}

export function parsePreview(html: string, dates: PostDates) {
  return articleSummary(textTree(html, dates));
}
