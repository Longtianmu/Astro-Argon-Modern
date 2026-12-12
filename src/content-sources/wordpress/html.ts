/** 读取 WordPress 标准 HTML，兼容已渲染的 Argon 区块和未注册的文本短代码。 */
import type { MarkdownHeading } from 'astro';
import type { Root, RootContent } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { defaultSchema, sanitize, type Schema } from 'hast-util-sanitize';
import { toHtml } from 'hast-util-to-html';
import { toText } from 'hast-util-to-text';
import { SKIP, visit } from 'unist-util-visit';

import { slugify } from '@/utils/slug';
import type { ReadingMetrics } from '@/utils/text';

import { expandArgonShortcodes } from '../pipeline/shortcodes/rehype-shortcodes';
import { createIconNode } from '../pipeline/shortcodes/renderers';
import type { HomepageData, SourcePost } from '../types';
import { resolveLink, wordpressLinks } from './links';
import { mediaUrl, restoreImage } from './media';

type PostDates = Pick<SourcePost, 'publishedAt' | 'updatedAt'>;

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
        'gallery', 'gallery-item', 'hide-border-left', /^admonition\b/, /^github-info-card\b/,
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
    img: ['src', 'srcSet', 'sizes', 'loading', 'decoding'],
    source: ['src', 'srcSet', 'sizes', 'type', 'media'],
    video: ['src', 'controls', 'poster', 'preload', 'playsInline', 'muted', 'loop'],
    audio: ['src', 'controls', 'preload', 'loop'],
  },
};

function articleText(tree: Root): string {
  return toText(tree).replace(/\s+/g, ' ').trim();
}

/** 还原 wpautop 为短代码单独添加的段落和首尾换行，保留内容里的段落与富文本。 */
function expandShortcodes(tree: Root, dates: PostDates) {
  const marker = /^\s*\[\/?(hidden|hide|spoiler|collapse|fold|alert|admonition|warning|noshortcode|github)(?:\s+[^\]]*)?\]\s*$/i;
  visit(tree, 'element', (node, index, parent) => {
    if (node.tagName === 'pre' || node.tagName === 'code') return SKIP;
    if (node.tagName !== 'p' || !parent || index === undefined) return;
    const [first] = node.children;
    if (first?.type !== 'text') return;
    const tag = marker.exec(first.value)?.[1].toLowerCase();
    if (!tag) return;

    if (node.children.length === 1) {
      if (tag !== 'github') parent.children[index] = first;
      return;
    }
    const last = node.children.at(-1);
    if (last?.type !== 'text' || last.value.trim().toLowerCase() !== `[/${tag}]`) return;
    const body = node.children.slice(1, -1).filter((child, i, children) => {
      const edge = i === 0 || i === children.length - 1;
      return !(edge && child.type === 'element' && child.tagName === 'br');
    });
    node.children = body.length ? [first, ...body, last] : [{ type: 'text', value: first.value + last.value }];
  });
  expandArgonShortcodes(tree, dates);
}

function textTree(html: string, dates?: PostDates): Root {
  const tree = fromHtml(html, { fragment: true });
  if (dates && html.includes('[')) expandShortcodes(tree, dates);
  return tree;
}

export function plainText(html: string, dates?: PostDates): string {
  return articleText(textTree(html, dates));
}

/** 对齐 Argon 的 get_article_words：汉字、连续词组、代码行分别计数。 */
function readingMetrics(tree: Root): ReadingMetrics {
  let lines = 0;
  function prose(node: RootContent): string {
    if (node.type === 'text') return node.value;
    if (node.type !== 'element') return ' ';
    if (node.tagName === 'pre') {
      if (node.children.some((child) => child.type === 'element' && child.tagName === 'code')) {
        lines += toText(node).split('\n').length;
      }
      return '';
    }
    if (['code', 'style', 'script'].includes(node.tagName)) return '';
    return ` ${node.children.map(prose).join('')} `;
  }

  const text = tree.children.map(prose).join('');
  const han = text.match(/[\u4e00-\u9fa5]/g)?.length ?? 0;
  const tokens = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+|[\w\p{Script=Greek}\p{Script=Cyrillic}]+/gu;
  const words = text.match(tokens)?.length ?? 0;
  return { wordCount: han + words + lines, readingMinutes: han / 300 + words / 160 + lines / 20 };
}

export function parsePreview(html: string, dates: PostDates) {
  const tree = textTree(html, dates);
  return { text: articleText(tree), metrics: readingMetrics(tree) };
}

export function parseArticle(html: string, link: string, dates: PostDates, data: HomepageData) {
  const base = new URL(link);
  const tree = fromHtml(html, { fragment: true });
  const links = wordpressLinks(data.posts, data.pages ?? []);
  const headings: MarkdownHeading[] = [];
  const ids = new Set<string>();

  visit(tree, 'element', (node) => {
    const props = node.properties;
    const classes = Array.isArray(props.className) ? props.className : [];
    if (classes.includes('github-info-card')) {
      node.tagName = 'argon-github';
    } else if (classes.includes('collapse-block')) {
      node.tagName = 'details';
      props.open = !classes.includes('collapsed');
    } else if (classes.includes('collapse-block-title')) {
      node.tagName = 'summary';
    }

    if (node.tagName === 'img' || node.tagName === 'source') restoreImage(node, base);
    if (node.tagName === 'a' && typeof props.href === 'string') {
      props.href = resolveLink(props.href, base, links);
    }
  });

  const clean = sanitize(tree, schema) as Root;
  // 先清理远程 HTML，再用本地模板展开文本节点，避免放宽远程自定义元素的白名单。
  if (html.includes('[')) expandShortcodes(clean, dates);
  const metrics = readingMetrics(clean);
  visit(clean, 'element', (node) => {
    const props = node.properties;
    const classes = Array.isArray(props.className) ? props.className : [];
    if (node.tagName === 'a' && props.target === '_blank') props.rel = ['noopener', 'noreferrer'];
    if (node.tagName === 'video' || node.tagName === 'audio') {
      if (typeof props.src === 'string') props.src = mediaUrl(props.src, base);
      if (typeof props.poster === 'string') props.poster = mediaUrl(props.poster, base);
    }

    if (classes.includes('argon-hidden-text')) {
      const mode = classes.includes('argon-hidden-text-background') ? 'background' : 'blur';
      node.tagName = 'argon-hidden';
      props.className = ['argon-hidden', `argon-hidden-${mode}`];
      props.tabIndex = 0;
      props.role = 'button';
      props.ariaPressed = 'false';
    }

    // 仅用本地图标库补上主题原先通过 Font Awesome 字体显示的图标。
    if (node.tagName === 'i' && classes.length) {
      const icon = createIconNode(classes.join(' '));
      if (icon) node.children = [icon];
    }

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

  return { html: toHtml(clean), headings, metrics };
}
