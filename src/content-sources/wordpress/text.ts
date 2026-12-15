/** 列表、搜索和详情从同一棵清洗后的正文树提取文本。 */
import type { Root } from 'hast';
import { toText } from 'hast-util-to-text';
import { EXIT, SKIP, visit } from 'unist-util-visit';

import siteConfig from '@/config';
import { excerptPrefix } from '@/utils/text';
import { firstArticleImage, formulaSource, isSpoiler, skipInText, textNode } from '../pipeline/hast';
import { articleSummary } from '../pipeline/summary';
import { expandShortcodes, prepareArgonBlock, renderPreparedComponents, type PostDates } from './argon';
import { restoreMedia } from './media';
import { prepareReferences } from './references';
import { parseWordPressFragment, sanitizeWordPress } from './sanitize';

export type ArticleInfo = PostDates & { excerpt?: string };

export function articleTree(html: string, dates: PostDates): Root {
  const tree = parseWordPressFragment(html);
  const hasReferences = html.includes('data-content') && prepareReferences(tree);
  let hasComponents = false;
  visit(tree, 'element', (node) => {
    if (['pre', 'code', 'kbd', 'samp'].includes(node.tagName)) return SKIP;
    prepareArgonBlock(node);
    if (node.data?.argonComponent) hasComponents = true;
    restoreMedia(node);
    const formula = formulaSource(node);
    if (formula !== undefined) node.children = [textNode(formula)];
  });

  // 先过滤远程 HTML，再用本地模板还原组件和短代码。
  const clean = sanitizeWordPress(tree);
  if (hasComponents) renderPreparedComponents(clean);
  if (hasReferences || html.includes('[')) expandShortcodes(clean, dates);
  return clean;
}

const moreMarker = /\s*[\[【]\s*(?:…+|\.{3,})\s*[\]】]$/;

/** excerpt_length=0 时，WordPress 仍可能为未填写摘要的文章返回一个空的 […]。 */
export function renderedExcerpt(html: string | undefined, dates: PostDates) {
  // 未手写摘要时整个目录可能都是同一占位段落，直接跳过 HTML 和短代码解析。
  if (!html || /^\s*<p>\s*\[(?:&hellip;|&#8230;|…)\]\s*<\/p>\s*$/.test(html)) return '';
  const tree = articleTree(html, dates);
  visit(tree, 'element', (node) => {
    if (skipInText(node)) {
      node.children = [textNode(' ')];
      return SKIP;
    }
  });
  const excerpt = toText(tree).replace(/\s+/g, ' ').trim();
  return excerpt.replace(moreMarker, '') ? excerpt : '';
}

/** Argon 使用 wp_trim_words 的中文计数规则，HTML 实体在浏览器解码前已参与截取。 */
function trimPreview(value: string, previewLength: number) {
  if (!previewLength) return '';
  let end = 0;
  let remaining = previewLength;
  for (const char of value) {
    remaining -= char === '&' ? '&amp;'.length : 1;
    if (remaining < 0) return excerptPrefix(value, end) + '…';
    end += char.length;
  }
  return value;
}

/** 还原源站去标签后的空白，只有与可见正文一致时才采用，避免带出代码和隐藏内容。 */
function automaticExcerpt(tree: Root, text: string, previewLength: number) {
  if (!text || !previewLength) return '';
  let prefix = '';
  visit(tree, (node) => {
    if (node.type === 'element' && (skipInText(node) || node.tagName === 'pre' || node.tagName === 'code')) {
      prefix += ' ';
      return SKIP;
    }
    if (node.type !== 'text') return;
    prefix = (prefix + node.value).replace(/[\r\n\t ]+/g, ' ').trimStart();
    // 一个 Unicode 码点最多占两个 UTF-16 码元。
    if (prefix.length > previewLength * 2) return EXIT;
  });
  const preview = trimPreview(prefix.trimEnd(), previewLength).replace(/\s+/g, ' ');
  const start = preview.replace(/…$/, '').replace(/\s/g, '');
  return start && text.replace(/\s/g, '').startsWith(start) ? preview : trimPreview(text, previewLength);
}

/** WordPress 自动摘要可能剥掉剧透标记，甚至在剧透中途截断。 */
function exposesSpoiler(tree: Root, excerpt: string) {
  const compact = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]+/gu, '');
  // 插件可能在省略号后追加链接，只在检测剧透时忽略这些控件的文字。
  const preview = excerpt.replace(/(?:阅读全文|继续阅读|阅读更多|閱讀全文|繼續閱讀|閱讀更多|read more|continue reading)\s*[→»›]?$/iu, '').trimEnd();
  const summary = compact(preview);
  const truncated = /(?:…|\.{3})\s*[\]】]?$/.test(preview);
  let exposed = false;
  visit(tree, 'element', (node) => {
    if (!isSpoiler(node)) return;
    const hidden = compact(toText(node));
    if (!hidden || !summary) return SKIP;
    if (summary.includes(hidden) || hidden.includes(summary)) {
      exposed = true;
      return EXIT;
    }
    // 无省略号的截断至少要重合三个字，避免因一两个常用字误删手写简介。
    for (let i = Math.max(0, summary.length - hidden.length + 1); i < summary.length; i++) {
      const suffix = summary.slice(i);
      if (hidden.startsWith(suffix) && (truncated || Array.from(suffix).length >= 3)) {
        exposed = true;
        return EXIT;
      }
    }
    return SKIP;
  });
  return exposed;
}

export function wordpressSummary(tree: Root, sourceExcerpt?: string, includeCode = false) {
  const { text, excerptText, metrics, plainText, hasSpoiler } = articleSummary(tree, siteConfig.posts, includeCode);
  // 不支持 excerpt_length 的旧源站仍可能返回带默认后缀的正文开头。
  const prefix = sourceExcerpt?.replace(moreMarker, '');
  const generated = prefix !== undefined && prefix !== sourceExcerpt &&
    (text.startsWith(prefix) || excerptText.startsWith(prefix));
  const { excerptLength, excerptShortcodes } = siteConfig.posts;
  const excerpt = sourceExcerpt && !generated && (!hasSpoiler || !exposesSpoiler(tree, sourceExcerpt))
    ? sourceExcerpt : excerptShortcodes === 'omit' ? trimPreview(excerptText, excerptLength)
      : automaticExcerpt(tree, excerptText, excerptLength);
  return { text, metrics, plainText, excerpt };
}

export function searchFields(html: string, post: ArticleInfo) {
  const tree = articleTree(html, post);
  const { plainText, excerpt, metrics } = wordpressSummary(tree, post.excerpt, true);
  const firstImage = firstArticleImage(tree);
  return { plainText, excerpt, metrics, ...(firstImage && { firstImage }) };
}

export function parsePreview(html: string, post: ArticleInfo, includeFirstImage = true) {
  const tree = articleTree(html, post);
  const { excerpt, metrics } = wordpressSummary(tree, post.excerpt);
  const firstImage = includeFirstImage ? firstArticleImage(tree) : undefined;
  return { excerpt, metrics, ...(firstImage && { firstImage }) };
}
