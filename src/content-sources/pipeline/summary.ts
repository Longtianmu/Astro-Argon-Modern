/** 从排版后的正文提取摘要，Markdown 和 WordPress 共用同一套阅读统计。 */
import type { Root, RootContent } from 'hast';
import { toText } from 'hast-util-to-text';

import { codeLineCount, computeReadingMetricsFromPlain } from '@/utils/text';

const generated = new Set([
  'argon-code-header', 'argon-ref-sup', 'argon-ref-back', 'argon-references-title',
  'argon-friend-avatar', 'katex-html',
]);

export function articleSummary(tree: Root) {
  let lines = 0;
  function prose(node: RootContent): string {
    if (node.type === 'text') return node.value;
    if (node.type !== 'element') return ' ';
    if (node.properties.className?.some((name) => generated.has(name))) return ' ';
    if (node.tagName === 'pre') {
      lines += codeLineCount(toText(node));
      return ' ';
    }
    if (['code', 'style', 'script', 'noscript', 'iframe', 'annotation'].includes(node.tagName)) return ' ';
    return ' ' + node.children.map(prose).join('') + ' ';
  }
  const text = tree.children.map(prose).join('').replace(/\s+/g, ' ').trim();
  return { text, metrics: computeReadingMetricsFromPlain(text, lines) };
}
