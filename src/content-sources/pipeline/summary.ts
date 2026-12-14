/** 从渲染后的正文提取摘要，Markdown 和 WordPress 共用同一套字数与阅读时长统计。 */
import type { Root, RootContent } from 'hast';

import type { SiteConfig } from '../../config/schema.ts';
import { readingMetrics } from '../../utils/text.ts';

import { formulaSource, isSpoiler, skipInText, visibleText } from './hast.ts';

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
const inlineCodeTags = new Set(['code', 'kbd', 'samp']);

const texCommentPattern = /(?<!\\)((?:\\\\)*)%[^\r\n]*/g;
const texEnvColsPattern = /\\begin\s*\{(?:array|tabular\*?|alignedat|subarray)\}(?:\s*\[[^\]]*\])?\s*\{[^{}]*\}/g;
const texParamCommandPattern = /\\(?:begin|end|(?:text)?color|hphantom|vphantom|phantom|label|[hv]space\*?)\s*\{[^{}]*\}/g;
const texLayoutCommandPattern = /\\(?:text[a-zA-Z]*\*?|math[a-zA-Z]*|boldsymbol|pmb|bm|rm|bf|it|sf|tt|cal|Bbb|frak|operatorname(?:withlimits)?\*?|[cdt]?frac|[dt]?binom|sqrt|left|right|middle|[bB]igg?[lmr]?|[lr](?:vert|Vert|angle|floor|ceil|brace|brack|group)|(?:display|text|script|scriptscript)style|(?:no)?limits|allowbreak|notag|nonumber|q?quad|(?:neg)?(?:thin|med|thick)space|enspace|mathstrut|strut|smash|overline|underline|overbrace|underbrace|(?:over|under)(?:left|right|leftright)arrow|widehat|widetilde|hat|tilde|vec|bar|dd?ot|dddot|acute|grave|breve|check|mathring|ring|boxed|tag\*?|overset|underset|stackrel|substack)(?![a-zA-Z])/g;

function stripTexComments(tex: string): string {
  return tex.replace(texCommentPattern, '$1');
}

function cleanFormulaForCount(tex: string): string {
  return tex
    .replace(texEnvColsPattern, ' ')
    .replace(texParamCommandPattern, ' ')
    .replace(texLayoutCommandPattern, ' ');
}

type SummaryOptions = Pick<SiteConfig['posts'], 'readingSpeed' | 'excerptShortcodes'>;

/** 生成摘要和搜索文本时，跳过剧透块、交互控件和重复的公式节点。 */
export function articleSummary(tree: Root, options: SummaryOptions, includeCode = false) {
  const codeBlocks: string[] = [];
  const textChunks: string[] = [];
  const countChunks: string[] = [];
  const excerptChunks: string[] = [];
  const omitShortcodes = options.excerptShortcodes === 'omit';
  let hideReadingTime = false;
  let hasSpoiler = false;

  function walk(node: RootContent, inOmittedExcerpt: boolean): void {
    if (node.type === 'text') {
      textChunks.push(node.value);
      countChunks.push(node.value);
      if (!inOmittedExcerpt) excerptChunks.push(node.value);
      return;
    }
    if (node.type !== 'element') return;
    if ('dataHideReadingTime' in node.properties) hideReadingTime = true;
    if (skipInText(node)) {
      if (isSpoiler(node)) hasSpoiler = true;
      textChunks.push(' ');
      countChunks.push(' ');
      if (!inOmittedExcerpt) excerptChunks.push(' ');
      return;
    }
    if (node.properties.className?.some((name) => ignoredClasses.has(name))) {
      textChunks.push(' ');
      countChunks.push(' ');
      if (!inOmittedExcerpt) excerptChunks.push(' ');
      return;
    }
    // 过滤短代码只影响自动摘要，完整搜索文本和阅读统计仍保留可见内容。
    const omitHere = inOmittedExcerpt || (omitShortcodes && (
      node.tagName.startsWith('argon-') ||
      Boolean(node.properties.className?.some((name) => shortcodeClasses.has(name)))
    ));
    if (omitHere && !inOmittedExcerpt) excerptChunks.push(' ');

    const formula = formulaSource(node);
    if (formula !== undefined) {
      const stripped = ' ' + stripTexComments(formula) + ' ';
      textChunks.push(stripped);
      countChunks.push(' ' + cleanFormulaForCount(stripped) + ' ');
      if (!omitHere) excerptChunks.push(stripped);
      return;
    }
    if (node.tagName === 'pre') {
      const source = visibleText(node.children);
      if (source) codeBlocks.push(source);
      textChunks.push(' ');
      countChunks.push(' ');
      if (!omitHere) excerptChunks.push(' ');
      return;
    }
    if (inlineCodeTags.has(node.tagName)) {
      const inner = visibleText(node.children);
      const source = ' ' + inner + ' ';
      textChunks.push(source);
      countChunks.push(source);
      if (!omitHere) excerptChunks.push(node.tagName === 'code' ? ' ' : inner);
      return;
    }

    const sep = separators.has(node.tagName);
    if (sep) {
      textChunks.push(' ');
      countChunks.push(' ');
      if (!omitHere) excerptChunks.push(' ');
    }
    for (const child of node.children) walk(child, omitHere);
    if (sep) {
      textChunks.push(' ');
      countChunks.push(' ');
      if (!omitHere) excerptChunks.push(' ');
    }
  }

  for (const child of tree.children) walk(child, false);

  const normalize = (chunks: string[]) => chunks.join('').replace(/\s+/g, ' ').trim();
  const text = normalize(textChunks);
  const countingText = normalize(countChunks);
  const excerptText = normalize(excerptChunks);
  const plainText = includeCode && codeBlocks.length
    ? [text, ...codeBlocks].join(' ').replace(/\s+/g, ' ').trim()
    : text;
  const metrics = readingMetrics(countingText, codeBlocks, options.readingSpeed);
  if (hideReadingTime) metrics.hideReadingTime = true;
  return { text, excerptText, metrics, plainText, hasSpoiler };
}
