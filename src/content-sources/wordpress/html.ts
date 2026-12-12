/** 读取 WordPress 标准 HTML，兼容已渲染的 Argon 区块和未注册的文本短代码。 */
import type { MarkdownHeading } from 'astro';
import type { Element, Root } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { defaultSchema, sanitize, type Schema } from 'hast-util-sanitize';
import { toHtml } from 'hast-util-to-html';
import { toText } from 'hast-util-to-text';
import { SKIP, visit } from 'unist-util-visit';

import { slugify } from '@/utils/slug';
import { buildExcerptFromPlain } from '@/utils/text';

import { h, textNode } from '../pipeline/hast';
import { extractCodeLanguage, wrapCodeblock } from '../pipeline/rehype-codeblock';
import { articleSummary } from '../pipeline/summary';
import type { ContentRoutes } from '../types';
import { expandShortcodes, prepareArgonBlock, restoreArgonBlock, type PostDates } from './argon';
import type { highlight } from './code';
import { wordpressLinks, type MediaProxy } from './links';
import { resolveMedia, restoreMedia } from './media';

// Argon 区块只需要纯色背景和左边框，正文中的其他内联样式仍由清理器移除。
const blockColor = /^(?:background-color|border-left-color):\s*#(?:[\da-f]{6}|[\da-f]{8});?$/i;
const schema: Schema = {
  ...defaultSchema,
  clobberPrefix: 'wp-',
  strip: ['script', 'style', 'noscript', 'iframe'],
  tagNames: [
    ...defaultSchema.tagNames!, 'figure', 'figcaption', 'mark', 'u', 'abbr', 'time', 'cite',
    'audio', 'video', 'argon-github',
  ],
  attributes: {
    ...defaultSchema.attributes,
    '*': [
      ...defaultSchema.attributes!['*'],
      [
        'className', /^wp-/, /^align/, /^has-text-align-/, /^alert\b/, /^collapse-block\b/,
        'gallery', 'gallery-item', 'is-cropped', 'hide-border-left', /^admonition\b/, /^github-info-card\b/,
        /^argon-hidden-text\b/, 'argon-noshortcode',
      ],
    ],
    'argon-github': [
      'dataAuthor', 'dataProject', 'dataGetdata', 'dataDescription', 'dataHomepage', 'dataStars', 'dataForks',
    ],
    a: ['href', 'ariaLabel', 'download', ['target', '_blank']],
    div: [...defaultSchema.attributes!.div, ['style', blockColor]],
    details: [['style', blockColor]],
    summary: [...defaultSchema.attributes!.summary, ['style', blockColor]],
    i: [['className', 'collapse-icon', /^fa-[\w-]+$/]],
    pre: ['dataLanguage', 'dataLang', ['className', /^lang(?:uage)?-/, 'wp-block-code', 'wp-block-preformatted']],
    code: ['dataLanguage', 'dataLang', ['className', /^lang(?:uage)?-/]],
    img: ['src', 'srcSet', 'sizes', 'loading', 'decoding', 'dataFullUrl'],
    source: ['src', 'srcSet', 'sizes', 'type', 'media'],
    video: ['src', 'controls', 'poster', 'preload', 'playsInline', 'muted', 'loop'],
    audio: ['src', 'controls', 'preload', 'loop'],
  },
};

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
) {
  const tree = fromHtml(html, { fragment: true });
  const links = wordpressLinks(data.posts, data.pages ?? [], new URL(link), proxy);
  const headings: MarkdownHeading[] = [];
  const ids = new Set<string>();

  visit(tree, 'element', (node) => {
    prepareArgonBlock(node);
    restoreMedia(node);
  });

  const clean = sanitize(tree, schema) as Root;
  // 先清理远程 HTML，再用本地模板展开文本节点，避免放宽远程自定义元素的白名单。
  if (html.includes('[')) expandShortcodes(clean, dates);
  const { text, metrics } = articleSummary(clean);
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
    if (node.tagName === 'a' && typeof props.href === 'string') {
      if (!classes.includes('argon-ref-link') && !classes.includes('argon-ref-back')) {
        props.href = links.href(props.href, props.download !== undefined || classes.includes('wp-block-file__button'));
      }
      if (props.target === '_blank') props.rel = ['noopener', 'noreferrer'];
    }
    if (['img', 'source', 'video', 'audio'].includes(node.tagName)) resolveMedia(node, links);

    restoreArgonBlock(node);

    if (!/^h[1-6]$/.test(node.tagName)) return;
    const text = toText(node).trim();
    if (!text) return;
    const id = String(node.properties.id || `wp-${slugify(text)}`);
    let slug = id;
    let suffix = 2;
    while (ids.has(slug)) slug = `${id}-${suffix++}`;
    ids.add(slug);
    node.properties.id = slug;
    headings.push({ depth: Number(node.tagName[1]), text, slug });
  });

  return { html: toHtml(clean), headings, metrics, excerpt: buildExcerptFromPlain(text) };
}
