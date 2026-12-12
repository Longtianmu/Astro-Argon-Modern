/** 解析 WordPress 输出的 HTML，同时兼容已渲染的 Argon 区块和未展开的文本短代码。 */
import type { MarkdownHeading } from 'astro';
import type { Element } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { toHtml } from 'hast-util-to-html';
import { toText } from 'hast-util-to-text';
import type { renderToString } from 'katex';
import { SKIP, visit } from 'unist-util-visit';

import { slugify } from '@/utils/slug';
import { buildExcerptFromPlain } from '@/utils/text';

import { formulaSource, h, textNode, wrapTables } from '../pipeline/hast';
import { extractCodeLanguage, wrapCodeblock } from '../pipeline/rehype-codeblock';
import { headingTag, visitPublicHeadings } from '../pipeline/rehype-headings';
import { articleSummary } from '../pipeline/summary';
import type { ContentRoutes } from '../types';
import { expandShortcodes, prepareArgonBlock, renderPreparedComponents, restoreArgonBlock, type PostDates } from './argon';
import type { highlight } from './code';
import { wordpressLinks, type MediaProxy } from './links';
import { resolveMedia, restoreMedia } from './media';
import { prepareReferences } from './references';
import { idPrefix, sanitizeWordPress } from './sanitize';

/** 未注明语言的 Gutenberg 代码块只需分行和工具栏。 */
function renderCodeBlock(pre: Element, highlightCode?: typeof highlight) {
  const language = extractCodeLanguage(pre).toLowerCase();
  if (language === 'text' && !pre.children.some((node) => node.type === 'element' && node.tagName === 'code')) {
    return pre;
  }
  const code = toText(pre);
  const block = highlightCode?.(code, language) ?? h('pre', { tabIndex: 0 }, [
    h('code', {}, code.split('\n').flatMap((line, index) => {
      const span = h('span', { className: ['line'] }, [textNode(line)]);
      return index === 0 ? [span] : [textNode('\n'), span];
    })),
  ]);
  block.properties.class = 'astro-code';
  block.properties.dataLanguage = language;
  block.properties.id = pre.properties.id;
  return wrapCodeblock(block);
}

export function parseArticle(
  html: string,
  link: string,
  dates: PostDates,
  data: ContentRoutes,
  proxy?: MediaProxy,
  highlightCode?: typeof highlight,
  renderMath?: typeof renderToString,
) {
  const tree = fromHtml(html, { fragment: true });
  const hasReferences = html.includes('data-content') && prepareReferences(tree);
  const links = wordpressLinks(data.posts, data.pages ?? [], new URL(link), proxy);
  const headings: MarkdownHeading[] = [];
  const ids = new Set<string>();
  const reservedHeadings = new Set<string>();
  let hasComponents = false;

  visit(tree, 'element', (node) => {
    // 先为显式锚点预留 ID，避免前面的自动标题占用了后面的跳转目标。
    if (node.properties.id) {
      const target = headingTag.test(node.tagName) ? reservedHeadings : ids;
      target.add(idPrefix + node.properties.id);
    }
    if (['pre', 'code', 'kbd', 'samp'].includes(node.tagName)) return SKIP;
    prepareArgonBlock(node);
    if (node.data?.argonComponent) hasComponents = true;
    restoreMedia(node);
    const formula = formulaSource(node);
    if (formula !== undefined) node.children = [textNode(formula)];
  });

  const clean = sanitizeWordPress(tree);
  if (hasComponents) renderPreparedComponents(clean);
  if (/<table\b/i.test(html)) wrapTables(clean);
  // 先过滤远程 HTML，再用本地模板展开文本短代码，避免放宽自定义元素的白名单。
  if (hasReferences || html.includes('[')) expandShortcodes(clean, dates);
  const { text, metrics } = articleSummary(clean);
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

  visit(clean, 'element', (node, index, parent) => {
    if (node.tagName === 'pre' && parent && index !== undefined) {
      const block = renderCodeBlock(node, highlightCode);
      if (block !== node) {
        parent.children[index] = block;
        return SKIP;
      }
    }
    const props = node.properties;
    const classes = Array.isArray(props.className) ? props.className : [];
    const displayMode = classes.includes('katex-display');
    if (renderMath && node.tagName === 'span' && (displayMode || classes.includes('katex'))) {
      const [tex] = node.children;
      if (tex?.type !== 'text' || node.children.length !== 1) return;
      const formula = renderMath(tex.value, { displayMode, throwOnError: false });
      const [rendered] = fromHtml(formula, { fragment: true }).children;
      if (rendered?.type === 'element') {
        rendered.properties.id = props.id;
        Object.assign(node, rendered);
      }
      return SKIP;
    }
    if (node.tagName === 'a' && typeof props.href === 'string') {
      if (!classes.includes('argon-ref-link') && !classes.includes('argon-ref-back')) {
        props.href = links.href(props.href, props.download !== undefined || classes.includes('wp-block-file__button'));
      }
      if (props.target === '_blank') props.rel = ['noopener', 'noreferrer'];
    }
    if (['img', 'source', 'video', 'audio'].includes(node.tagName)) resolveMedia(node, links);

    restoreArgonBlock(node);
  });

  return { html: toHtml(clean), headings, metrics, excerpt: buildExcerptFromPlain(text) };
}
