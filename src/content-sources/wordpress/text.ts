/** 列表和搜索只需提取纯文本，不加载详情页的媒体和代码高亮模块。 */
import type { Root } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { toText } from 'hast-util-to-text';

import { articleSummary } from '../pipeline/summary';
import { expandShortcodes, type PostDates } from './argon';

function textTree(html: string, dates: PostDates): Root {
  const tree = fromHtml(html, { fragment: true });
  if (html.includes('[')) expandShortcodes(tree, dates);
  return tree;
}

export function plainText(html: string): string {
  const text = /[<&]/.test(html) ? toText(fromHtml(html, { fragment: true })) : html;
  return text.replace(/\s+/g, ' ').trim();
}

export function searchText(html: string, dates: PostDates): string {
  return articleSummary(textTree(html, dates), true).plainText;
}

export function parsePreview(html: string, dates: PostDates) {
  return articleSummary(textTree(html, dates));
}
