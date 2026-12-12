/** 从渲染后的正文提取摘要，Markdown 和 WordPress 共用同一套字数与阅读时长统计。 */
import type { Root, RootContent } from 'hast';
import { toText } from 'hast-util-to-text';

import siteConfig from '@/config';
import { readingMetrics } from '@/utils/text';

import { formulaSource, isSpoiler, skipInText } from './hast';

const ignoredClasses = new Set([
  'argon-code-header', 'argon-ref-sup', 'argon-ref-back', 'argon-references-title',
  'argon-friend-avatar', 'katex-html',
]);
const separators = new Set([
  'address', 'article', 'aside', 'blockquote', 'br', 'dd', 'details', 'div', 'dl', 'dt',
  'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'li', 'ol', 'p',
  'section', 'summary', 'table', 'td', 'th', 'tr', 'ul', 'argon-collapse', 'argon-github',
]);

/** 生成摘要和搜索文本时，跳过剧透块、交互控件和重复的公式节点。 */
export function articleSummary(tree: Root, includeCode = false) {
  const searchCode: string[] = [];
  let lines = 0;
  let hideReadingTime = false;
  let hasSpoiler = false;
  function prose(node: RootContent): string {
    if (node.type === 'text') return node.value;
    if (node.type !== 'element') return '';
    if ('dataHideReadingTime' in node.properties) hideReadingTime = true;
    if (skipInText(node)) {
      if (isSpoiler(node)) hasSpoiler = true;
      return ' ';
    }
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
  const metrics = readingMetrics(text, lines, siteConfig.posts.readingSpeed);
  if (hideReadingTime) metrics.hideReadingTime = true;
  return { text, metrics, plainText, hasSpoiler };
}
