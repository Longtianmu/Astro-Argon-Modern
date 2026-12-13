/** 从渲染后的正文提取摘要，Markdown 和 WordPress 共用同一套字数与阅读时长统计。 */
import type { Root, RootContent } from 'hast';

import siteConfig from '@/config';
import { readingMetrics } from '@/utils/text';

import { argonCounts } from './argon-counts';
import { formulaSource, isSpoiler, skipInText, visibleText } from './hast';

const ignoredClasses = new Set([
  'argon-code-header', 'argon-ref-sup', 'argon-ref-back', 'argon-references-title',
  'argon-friend-avatar', 'katex-html',
]);
const shortcodeClasses = new Set([
  'argon-collapse', 'argon-alert', 'argon-admonition', 'argon-checkbox', 'argon-label', 'argon-progressbar', 'argon-tab',
  'argon-timeline', 'argon-media-card', 'argon-post-time', 'argon-sfriendlinks', 'argon-references', 'github-info-card',
]);
const separators = new Set([
  'address', 'article', 'aside', 'blockquote', 'br', 'dd', 'details', 'div', 'dl', 'dt',
  'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'li', 'ol', 'p',
  'section', 'summary', 'table', 'td', 'th', 'tr', 'ul', 'argon-collapse', 'argon-github',
]);

/** 生成摘要和搜索文本时，跳过剧透块、交互控件和重复的公式节点。 */
export function articleSummary(tree: Root, includeCode = false, shortcodes = siteConfig.posts.excerptShortcodes) {
  const searchCode: string[] = [];
  let lines = 0;
  let hideReadingTime = false;
  let hasSpoiler = false;
  function prose(node: RootContent, excerptOnly: boolean): string {
    if (node.type === 'text') return node.value;
    if (node.type !== 'element') return '';
    if ('dataHideReadingTime' in node.properties) hideReadingTime = true;
    if (skipInText(node)) {
      if (isSpoiler(node)) hasSpoiler = true;
      return ' ';
    }
    if (node.properties.className?.some((name) => ignoredClasses.has(name))) return ' ';
    if (excerptOnly && (node.tagName.startsWith('argon-') ||
      node.properties.className?.some((name) => shortcodeClasses.has(name)))) return ' ';
    const formula = formulaSource(node);
    if (formula !== undefined) return formula;
    if (node.tagName === 'pre' || node.tagName === 'code') {
      if (excerptOnly) return ' ';
      const source = visibleText(node.children);
      if (node.tagName === 'pre' && source) lines += source.replace(/\r?\n$/, '').split('\n').length;
      if (includeCode) searchCode.push(source);
      return ' ';
    }
    const text = node.children.map((child) => prose(child, excerptOnly)).join('');
    return separators.has(node.tagName) ? ' ' + text + ' ' : text;
  }
  const collect = (excerptOnly: boolean) =>
    tree.children.map((node) => prose(node, excerptOnly)).join('').replace(/\s+/g, ' ').trim();
  const text = collect(false);
  // 过滤短代码只影响自动摘要，完整搜索文本和阅读统计仍保留可见内容。
  const excerptText = shortcodes === 'omit' ? collect(true) : text;
  const plainText = searchCode.length ? [text, ...searchCode].join(' ').replace(/\s+/g, ' ').trim() : text;
  const metrics = readingMetrics(text, lines, siteConfig.posts.readingSpeed);
  if (siteConfig.posts.argonCounting) metrics.argon = { list: argonCounts(tree) };
  if (hideReadingTime) metrics.hideReadingTime = true;
  return { text, excerptText, metrics, plainText, hasSpoiler };
}
