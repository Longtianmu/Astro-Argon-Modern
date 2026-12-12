/** 站点配置在构建阶段校验，输入与解析结果的类型均从这里推导。 */
import { z } from 'astro/zod';

import { parseHttpUrl, tryParseUrl } from '../utils/url.ts';
import { colorModes, fontOptions, layoutOptions, maxCardRadius, shadowOptions } from './preferences.ts';

function validLocale(value: string) {
  try {
    Intl.getCanonicalLocales(value);
    return true;
  } catch {
    return false;
  }
}

function validTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

// 全站菜单和图片从站点根目录解析，保留完整外链、当前页锚点和查询链接。
const siteLink = z.string().trim().min(1).transform((value) =>
  /^(?:[/#?]|[a-z][\w+.-]*:)/i.test(value) ? value : '/' + value,
);
const optionalImage = siteLink.or(z.literal('')).optional();

const navigationLink = siteLink.refine((value) => {
  const url = tryParseUrl(value, 'https://example.invalid/');
  return url && ['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol);
}, '请填写站内路径、HTTP、HTTPS、邮件或电话链接。');

const menuLabel = {
  label: z.string().min(1),
  icon: z.string().optional(),
};

// 顶栏与侧栏共用菜单结构。分组可以有自己的链接，叶子只指定一种目标。
const menuGroup = z.strictObject({
  ...menuLabel,
  href: navigationLink.optional(),
  external: z.boolean().optional(),
});

const menuLeaf = z.union([
  menuGroup.required({ href: true }),
  z.strictObject({ ...menuLabel, post: z.string().min(1) }),
  z.strictObject({ ...menuLabel, category: z.string().min(1) }),
  z.strictObject({ ...menuLabel, tag: z.string().min(1) }),
]);

export type NavMenuItem = z.infer<typeof menuLeaf> | (z.infer<typeof menuGroup> & { children: NavMenuItem[] });

const menuItemSchema: z.ZodType<NavMenuItem, NavMenuItem> = z.union([
  menuLeaf,
  menuGroup.extend({
    get children() {
      return z.array(menuItemSchema).min(1);
    },
  }),
]);

const socialLinkSchema = z.strictObject({
  label: z.string().min(1),
  href: navigationLink,
  icon: z.string().min(1),
});

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const siteConfigSchema = z.strictObject({
  site: z.strictObject({
    title: z.string().min(1),
    subtitle: z.string(),
    description: z.string(),
    url: z.url({ protocol: /^https?$/ }).refine((value) => {
      const url = URL.parse(value);
      return url && !url.username && !url.password;
    }, '站点地址不能包含账号或密码。'),
    lang: z.string().min(1).refine(validLocale, '请填写有效的语言代码，例如 zh-CN。'),
    timeZone: z.string().min(1).refine(validTimeZone, '请填写有效的时区，例如 Asia/Taipei。'),
    author: z.strictObject({
      name: z.string().min(1),
      avatar: siteLink,
      bio: z.string(),
      location: z.string().optional(),
    }),
  }),

  contentSource: z.enum(['markdown', 'wordpress']),
  markdown: z.strictObject({
    postsDir: z.string().min(1),
    pagesDir: z.string().min(1),
  }),
  wordpress: z.strictObject({
    navigation: z.enum(['source', 'local']),
    media: z.enum(['auto', 'direct', 'proxy']),
    cacheTtl: z.number().int().min(0),
  }),
  pagination: z.strictObject({ pageSize: z.number().int().min(1) }),

  // 旧配置未指定文章选项时保留原有显示效果。
  posts: z.strictObject({
    cover: z.enum(['both', 'list', 'detail', 'none']).default('both'),
    showExcerpt: z.boolean().default(true),
    excerptLines: z.number().int().min(0).max(12).default(0),
    showListTags: z.boolean().default(true),
    showCategories: z.boolean().default(true),
    showUpdated: z.boolean().default(true),
    showWordCount: z.boolean().default(true),
    showReadingTime: z.boolean().default(true),
    readingSpeed: z.strictObject({
      han: z.number().int().positive().default(300),
      words: z.number().int().positive().default(160),
      lines: z.number().int().positive().default(20),
    }).prefault({}),
    showToc: z.boolean().default(true),
    tocDepth: z.number().int().min(1).max(6).default(6),
    imageViewer: z.boolean().default(true),
    readingProgress: z.boolean().default(true),
    showAdjacent: z.boolean().default(true),
    footerNote: z.string().default(''),
  }).prefault({}),

  theme: z.strictObject({
    defaultFont: z.enum(fontOptions.map(({ value }) => value)).default('sans'),
    cardShadow: z.enum(shadowOptions.map(({ value }) => value)).default('default'),
    primaryColor: hexColor,
    defaultColorMode: z.enum(colorModes.map(({ value }) => value)),
    immersionColor: z.boolean(),
    frostedGlass: z.boolean(),
    cardRadius: z.number().min(0).max(maxCardRadius).multipleOf(0.5),
    dayBgImage: optionalImage,
    nightBgImage: optionalImage,

    showSettingsButton: z.boolean(),
    allowUserColorPicker: z.boolean(),
    enableAmoledDark: z.boolean(),
    presetColors: z.array(hexColor).min(1),
  }).refine((theme) => theme.enableAmoledDark || theme.defaultColorMode !== 'amoled', {
    path: ['defaultColorMode'],
    message: '默认使用纯黑模式时需要开启 AMOLED。',
  }),

  layout: z.strictObject({
    mode: z.enum(layoutOptions.map(({ value }) => value)),
    postListColumns: z.union([z.literal(1), z.literal(2)]),
    showBannerWave: z.boolean(),
  }),

  banner: z.strictObject({
    title: z.string().min(1),
    subtitles: z.array(z.string().min(1)),
    enableTyping: z.boolean(),
    height: z.number().int().min(200).max(800).optional(),
    coverImage: optionalImage,
  }),

  navbar: z.strictObject({
    brandText: z.string().min(1).optional(),
    enableSearch: z.boolean(),
    searchPlaceholder: z.string(),
    menus: z.array(menuItemSchema),
  }),

  leftbar: z.strictObject({
    enableSearch: z.boolean().default(true),
    showStats: z.boolean().default(true),
    searchPlaceholder: z.string(),
    /** 配置归档时间轴后，站点概览中的文章数才可点击。 */
    archiveUrl: siteLink.refine(
      (value) => parseHttpUrl(value, 'https://example.invalid/'),
      '归档链接请填写站内路径或 HTTP、HTTPS 网址。',
    ).optional(),
    menus: z.array(menuItemSchema),
    socialLinks: z.array(socialLinkSchema),
  }),

  rightbar: z.strictObject({
    showAnnouncement: z.boolean().default(true),
    recentPostsCount: z.number().int().min(1).max(20).default(5),
    announcement: z.strictObject({
      title: z.string().min(1),
      content: z.string().min(1),
      icon: z.string().optional(),
    }),
    showCategories: z.boolean(),
    showTags: z.boolean(),
    showRecentPosts: z.boolean(),
  }),

  footer: z.strictObject({
    text: z.string().default(''),
    customHtml: z.string(),
    hideThemeAuthor: z.boolean(),
  }),

  dev: z.strictObject({ enableTestSwitcher: z.boolean() }),
});

export type SiteConfig = z.infer<typeof siteConfigSchema>;
export type SiteConfigInput = z.input<typeof siteConfigSchema>;
