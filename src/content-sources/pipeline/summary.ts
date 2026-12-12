/** 从排版后的正文提取摘要，Markdown 和 WordPress 共用同一套阅读统计。 */
import type { Element, Root, RootContent } from 'hast';
import { toText } from 'hast-util-to-text';
import { EXIT, visit } from 'unist-util-visit';

import siteConfig from '@/config';
import { readingMetrics } from '@/utils/text';

import { isSpoiler } from './hast';

const ignoredClasses = new Set([
  'argon-code-header', 'argon-ref-sup', 'argon-ref-back', 'argon-references-title',
  'argon-friend-avatar', 'katex-html',
]);
const separators = new Set([
  'address', 'article', 'aside', 'blockquote', 'br', 'dd', 'details', 'div', 'dl', 'dt',
  'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'li', 'ol', 'p',
  'section', 'summary', 'table', 'td', 'th', 'tr', 'ul', 'argon-collapse', 'argon-github',
]);

/** KaTeX 同时输出 MathML 和视觉排版，只提取一次原公式。 */
export function formulaSource(node: Element) {
  const classes = node.properties.className;
  if (node.tagName !== 'span' || !(classes?.includes('katex') || classes?.includes('katex-display'))) return;
  let source: string | undefined;
  visit(node, 'element', (child) => {
    if (child.tagName !== 'annotation' || child.properties.encoding !== 'application/x-tex') return;
    // TeX 的 % 注释以换行结束，留到汇总摘要时再合并空白。
    source = toText(child, { whitespace: 'pre' });
    return EXIT;
  });
  return source;
}

/** 预览和搜索跳过剧透、控件和重复的公式排版。 */
export function articleSummary(tree: Root, includeCode = false) {
  const searchCode: string[] = [];
  let lines = 0;
  function prose(node: RootContent): string {
    if (node.type === 'text') return node.value;
    if (node.type !== 'element') return '';
    if (isSpoiler(node)) return ' ';
    if (node.properties.className?.some((name) => ignoredClasses.has(name))) return ' ';
    const formula = formulaSource(node);
    if (formula !== undefined) return formula;
    if (node.tagName === 'pre' || node.tagName === 'code') {
      const source = toText(node);
      if (node.tagName === 'pre' && source) lines += source.replace(/\r?\n$/, '').split('\n').length;
      if (includeCode) searchCode.push(source);
      return ' ';
    }
    if (['style', 'script', 'noscript', 'iframe', 'annotation'].includes(node.tagName)) return ' ';
    const text = node.children.map(prose).join('');
    return separators.has(node.tagName) ? ' ' + text + ' ' : text;
  }
  const text = tree.children.map(prose).join('').replace(/\s+/g, ' ').trim();
  const plainText = searchCode.length ? [text, ...searchCode].join(' ').replace(/\s+/g, ' ').trim() : text;
  return { text, metrics: readingMetrics(text, lines, siteConfig.posts.readingSpeed), plainText };
}
