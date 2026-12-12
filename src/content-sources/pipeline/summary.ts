/** 从排版后的正文提取摘要，Markdown 和 WordPress 共用同一套阅读统计。 */
import type { Root, RootContent } from 'hast';
import { toText } from 'hast-util-to-text';

import { readingMetrics } from '@/utils/text';

const ignoredClasses = new Set([
  'argon-code-header', 'argon-ref-sup', 'argon-ref-back', 'argon-references-title',
  'argon-friend-avatar', 'katex-html', 'argon-hidden-text',
]);

/** 预览和搜索跳过剧透、控件和重复的公式排版。 */
export function articleSummary(tree: Root, includeCode = false) {
  const searchCode: string[] = [];
  let lines = 0;
  function prose(node: RootContent): string {
    if (node.type === 'text') return node.value;
    if (node.type !== 'element' || node.tagName === 'argon-hidden') return ' ';
    if (node.properties.className?.some((name) => ignoredClasses.has(name))) return ' ';
    if (node.tagName === 'pre' || node.tagName === 'code') {
      const source = toText(node);
      if (node.tagName === 'pre' && source) lines += source.replace(/\r?\n$/, '').split('\n').length;
      if (includeCode) searchCode.push(source);
      return ' ';
    }
    if (['style', 'script', 'noscript', 'iframe', 'annotation'].includes(node.tagName)) return ' ';
    return ' ' + node.children.map(prose).join('') + ' ';
  }
  const text = tree.children.map(prose).join('').replace(/\s+/g, ' ').trim();
  const plainText = searchCode.length ? [text, ...searchCode].join(' ').replace(/\s+/g, ' ').trim() : text;
  return { text, metrics: readingMetrics(text, lines), plainText };
}
