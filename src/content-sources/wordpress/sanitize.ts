/** 所有 WordPress 正文共用同一套规则，不依赖源站主题或插件。 */
import type { Root } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { defaultSchema, sanitize, type Schema } from 'hast-util-sanitize';
import { SKIP, visit } from 'unist-util-visit';

import { isBlock } from '../pipeline/hast';

export const idPrefix = 'wp-';

const wordpressClasses = [
  /^wp-/, /^align/, /^has-text-align-/, 'gallery', 'gallery-item', 'is-cropped', 'has-media-on-the-right',
];

// 需要直接保留的原版结构。可转换成短代码组件的区块不放行 Bootstrap 通用类。
const argonClasses = [
  /^alert\b/, /^collapse-block\b/, 'hide-border-left', /^admonition\b/, /^github-info-card\b/,
  /^argon-hidden-text\b/, 'argon-noshortcode',
  'argon-timeline', 'argon-timeline-time', 'argon-timeline-card', 'argon-timeline-title', 'argon-timeline-content',
  'argon-tabs', 'argon-tab', 'argon-tab-title', 'argon-tab-selected',
  'reference', 'reference-link', 'reference-list-container', 'reference-list', 'reference-list-backlink',
  'friend-links', 'friend-links-style1', 'friend-links-style1-square', 'friend-links-style2',
  'friend-links-style2-big', 'friend-links-simple', 'friend-category-title', 'friend-link-container',
  'friend-link-avatar', 'friend-link-content', 'friend-link-title', 'friend-link-description', 'friend-link-links',
];

// Argon 区块只需要纯色背景和左边框，正文中的其他内联样式仍由清理器移除。
const blockColor = /^(?:background-color|border-left-color):\s*#(?:[\da-f]{6}|[\da-f]{8});?$/i;
const schema: Schema = {
  ...defaultSchema,
  clobberPrefix: idPrefix,
  protocols: { ...defaultSchema.protocols, href: ['http', 'https', 'mailto', 'tel'] },
  strip: ['script', 'style', 'noscript', 'iframe'],
  tagNames: [
    ...defaultSchema.tagNames!, 'figure', 'figcaption', 'mark', 'u', 'abbr', 'time', 'cite',
    'audio', 'video', 'argon-github', 'argon-hidden',
  ],
  attributes: {
    ...defaultSchema.attributes,
    '*': [
      ...defaultSchema.attributes!['*'],
      'dataArgonIgnore', 'dataNoPreview',
      ['className', ...wordpressClasses, ...argonClasses, 'katex', 'katex-display'],
    ],
    'argon-github': [
      'dataAuthor', 'dataProject', 'dataGetdata', 'dataDescription', 'dataHomepage', 'dataStars', 'dataForks',
    ],
    'argon-hidden': [['className', 'argon-hidden-background']],
    a: ['href', 'ariaLabel', 'download', ['target', '_blank']],
    div: [...defaultSchema.attributes!.div, ['style', blockColor]],
    section: ['dataFootnotes', ['className', 'footnotes', 'wp-block-cover']],
    details: [['style', blockColor]],
    summary: [...defaultSchema.attributes!.summary, ['style', blockColor]],
    i: [['className', 'collapse-icon', /^fa-[\w-]+$/]],
    pre: ['dataLanguage', 'dataLang', ['className', /^lang(?:uage)?-/, 'wp-block-code', 'wp-block-preformatted', 'code', 'no-hljs']],
    code: ['dataLanguage', 'dataLang', ['className', /^lang(?:uage)?-/, 'no-hljs']],
    img: ['src', 'srcSet', 'sizes', 'loading', 'decoding', 'dataFullUrl'],
    source: ['src', 'srcSet', 'sizes', 'type', 'media'],
    video: ['src', 'controls', 'poster', 'preload', 'playsInline', 'muted', 'loop', 'autoPlay'],
    audio: ['src', 'controls', 'preload', 'loop'],
  },
};

/** 组件重排和清洗都可能去掉外层标签，先处理原生隐藏节点及检索排除范围。 */
export function parseWordPressFragment(html: string): Root {
  const tree = fromHtml(html, { fragment: true });
  if (!/hidden|data-(?:argon|pagefind)-ignore/i.test(html)) return tree;
  visit(tree, 'element', (node, index, parent) => {
    if ('hidden' in node.properties && parent && index !== undefined) {
      parent.children.splice(index, 1);
      return [SKIP, index];
    }
    if ('dataPagefindIgnore' in node.properties) {
      node.properties.dataArgonIgnore ??= node.properties.dataPagefindIgnore;
      delete node.properties.dataPagefindIgnore;
    }
    // 未知标签通常只保留子节点，给排除范围补一个能通过清洗的容器。
    if ('dataArgonIgnore' in node.properties && !schema.tagNames!.includes(node.tagName) &&
        !schema.strip!.includes(node.tagName)) {
      node.tagName = isBlock(node) ? 'div' : 'span';
    }
  });
  return tree;
}

export function sanitizeWordPress(tree: Root): Root {
  return sanitize(tree, schema) as Root;
}
