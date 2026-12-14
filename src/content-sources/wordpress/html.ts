/** 解析 WordPress 输出的 HTML，同时兼容已渲染的 Argon 区块和未展开的文本短代码。 */
import type { MarkdownHeading } from 'astro';
import { fromHtml } from 'hast-util-from-html';
import { toHtml } from 'hast-util-to-html';
import type { renderToString } from 'katex';
import { SKIP, visit } from 'unist-util-visit';

import siteConfig from '@/config';
import { t } from '@/utils/i18n';
import { slugify } from '@/utils/slug';
import { decodeSegment } from '@/utils/url';

import { firstArticleImage, wrapTables } from '../pipeline/hast';
import { renderCodeBlock } from '../pipeline/rehype-codeblock';
import { headingTag, visitPublicHeadings } from '../pipeline/rehype-headings';
import type { ContentRoutes } from '../types';
import { restoreArgonBlock } from './argon';
import { renderSettings } from '../pipeline/render-settings';
import type { Highlight } from '../pipeline/shiki';
import { wordpressLinks, type MediaProxy } from './links';
import { resolveMedia } from './media';
import { idPrefix } from './sanitize';
import { articleTree, wordpressSummary, type ArticleInfo } from './text';

export function parseArticle(
  html: string,
  link: string,
  post: ArticleInfo,
  data: ContentRoutes,
  proxy?: MediaProxy,
  highlightCode?: Highlight,
  renderMath?: typeof renderToString,
  autoCover = false,
) {
  const clean = articleTree(html, post);
  const links = wordpressLinks(data.posts, data.pages ?? [], new URL(link), proxy);
  const headings: MarkdownHeading[] = [];
  const ids = new Set<string>();
  const reservedHeadings = new Set<string>();
  const namedAnchors = new Set<string>();
  visit(clean, 'element', (node) => {
    // Gutenberg 已提供表格容器，复用它以免出现双重滚动条。
    const classes = node.properties.className;
    if (classes?.includes('wp-block-table')) classes.push('argon-table-scroll');
    // 先为显式锚点预留 ID，避免前面的自动标题占用了后面的跳转目标。
    if (node.properties.id) {
      const target = headingTag.test(node.tagName) ? reservedHeadings : ids;
      target.add(node.properties.id);
    }
    if (node.tagName === 'a' && typeof node.properties.name === 'string') namedAnchors.add(node.properties.name);
  });

  const { metrics, excerpt } = wordpressSummary(clean, post.excerpt);
  if (/<table\b/i.test(html)) wrapTables(clean);
  visitPublicHeadings(clean, (node, text) => {
    const props = node.properties;
    const id = String(props.id || idPrefix + slugify(text));
    if (props.id) reservedHeadings.delete(id);
    let slug = id;
    let suffix = 2;
    while (ids.has(slug) || reservedHeadings.has(slug)) slug = `${id}-${suffix++}`;
    ids.add(slug);
    props.id = slug;
    headings.push({ depth: Number(node.tagName[1]), text, slug });
  });

  // 手写片段优先匹配作者的锚点。只有本篇实际生成的脚注或回链目标才沿用无前缀的 ID。
  function linksToLocalReference(href: string) {
    if (!href.startsWith('#')) return false;
    const id = decodeSegment(href.slice(1));
    if (!id.startsWith('argon-ref-') || !ids.has(id)) return false;
    const sourceId = idPrefix + id;
    return !ids.has(sourceId) && !reservedHeadings.has(sourceId) && !namedAnchors.has(sourceId);
  }

  const settings = { ...renderSettings(siteConfig), t };
  let hasMath = false;
  visit(clean, 'element', (node, index, parent) => {
    const props = node.properties;
    const classes = Array.isArray(props.className) ? props.className : [];
    if (node.tagName === 'pre' && parent && index !== undefined) {
      const marked = classes.includes('code') || classes.includes('wp-block-code');
      const block = renderCodeBlock(node, { highlightCode, settings, marked });
      if (block !== node) {
        parent.children[index] = block;
        return SKIP;
      }
    }
    const displayMode = classes.includes('katex-display');
    if (node.tagName === 'span' && (displayMode || classes.includes('katex'))) {
      if (!settings.math) {
        // 纯文本公式保留原文，避免加载数学字体后残留专用样式。
        props.className = classes.filter((name) => name !== 'katex' && name !== 'katex-display');
        return;
      }
      if (!renderMath) return;
      const [tex] = node.children;
      if (tex?.type !== 'text' || node.children.length !== 1) return;
      const formula = renderMath(tex.value, { displayMode, throwOnError: false });
      const [rendered] = fromHtml(formula, { fragment: true }).children;
      if (rendered?.type === 'element') {
        hasMath = true;
        rendered.properties.id = props.id;
        Object.assign(node, rendered);
      }
      return SKIP;
    }
    if (node.tagName === 'a' && typeof props.href === 'string') {
      if (!classes.includes('argon-ref-link') && !classes.includes('argon-ref-back') && !linksToLocalReference(props.href)) {
        props.href = links.href(props.href, props.download !== undefined || classes.includes('wp-block-file__button'));
      }
      if (props.target === '_blank') props.rel = ['noopener', 'noreferrer'];
    }
    if (['img', 'source', 'video', 'audio'].includes(node.tagName)) resolveMedia(node, links);

    restoreArgonBlock(node);
  });

  return { html: toHtml(clean), headings, metrics, excerpt, hasMath, firstImage: autoCover ? firstArticleImage(clean) : undefined };
}
