/** 所有 WordPress 正文共用同一套规则，不依赖源站主题或插件。 */
import type { Root } from 'hast';
import { defaultSchema, sanitize, type Schema } from 'hast-util-sanitize';

export const idPrefix = 'wp-';

const wordpressClasses = [
  /^wp-/, /^align/, /^has-text-align-/, 'gallery', 'gallery-item', 'is-cropped',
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
    'audio', 'video', 'argon-github',
  ],
  attributes: {
    ...defaultSchema.attributes,
    '*': [
      ...defaultSchema.attributes!['*'],
      ['className', ...wordpressClasses, ...argonClasses, 'katex', 'katex-display'],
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
    video: ['src', 'controls', 'poster', 'preload', 'playsInline', 'muted', 'loop', 'autoPlay'],
    audio: ['src', 'controls', 'preload', 'loop'],
  },
};

export function sanitizeWordPress(tree: Root): Root {
  return sanitize(tree, schema) as Root;
}
