/** 站点配置在构建阶段校验，输入与解析结果的类型均从这里推导。 */
import { z } from 'astro/zod';

import { parseHttpUrl, tryParseUrl } from '../utils/url.ts';
import { colorModes, layoutOptions, maxCardRadius } from './preferences.ts';

// 全站菜单在任意文章下都从站点根目录解析，保留当前页的锚点和查询链接。
const siteLink = z.string().trim().min(1).transform((value) =>
  /^(?:[/#?]|[a-z][\w+.-]*:)/i.test(value) ? value : '/' + value,
);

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

const socialLinkSchema = z.object({
  label: z.string().min(1),
  href: navigationLink,
  icon: z.string().min(1),
});

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const siteConfigSchema = z.object({
  site: z.object({
    title: z.string().min(1),
    subtitle: z.string(),
    description: z.string(),
    url: z.url(),
    lang: z.string().min(1),
    timeZone: z.string().min(1),
    author: z.object({
      name: z.string().min(1),
      avatar: z.string().min(1),
      bio: z.string(),
      location: z.string().optional(),
    }),
  }),

  contentSource: z.enum(['markdown', 'wordpress']),
  markdown: z.object({
    postsDir: z.string().min(1),
    pagesDir: z.string().min(1),
  }),
  wordpress: z.object({
    navigation: z.enum(['source', 'local']),
    media: z.enum(['auto', 'direct', 'proxy']),
    cacheTtl: z.number().int().min(0),
  }),
  pagination: z.object({ pageSize: z.number().int().min(1) }),

  theme: z.object({
    primaryColor: hexColor,
    defaultColorMode: z.enum(colorModes.map(({ value }) => value)),
    immersionColor: z.boolean(),
    frostedGlass: z.boolean(),
    cardRadius: z.number().min(0).max(maxCardRadius).multipleOf(0.5),
    dayBgImage: z.string().optional(),
    nightBgImage: z.string().optional(),

    showSettingsButton: z.boolean(),
    allowUserColorPicker: z.boolean(),
    enableAmoledDark: z.boolean(),
    presetColors: z.array(hexColor).min(1),
  }),

  layout: z.object({
    mode: z.enum(layoutOptions.map(({ value }) => value)),
    postListColumns: z.union([z.literal(1), z.literal(2)]),
    showBannerWave: z.boolean(),
  }),

  banner: z.object({
    title: z.string().min(1),
    subtitles: z.array(z.string().min(1)),
    enableTyping: z.boolean(),
    height: z.number().int().min(200).max(800).optional(),
    coverImage: z.string().optional(),
  }),

  navbar: z.object({
    brandText: z.string().min(1).optional(),
    enableSearch: z.boolean(),
    searchPlaceholder: z.string(),
    menus: z.array(menuItemSchema),
  }),

  leftbar: z.object({
    searchPlaceholder: z.string(),
    /** 配置归档时间轴后，站点概览中的文章数才可点击。 */
    archiveUrl: siteLink.refine(
      (value) => parseHttpUrl(value, 'https://example.invalid/'),
      '归档链接请填写站内路径或 HTTP、HTTPS 网址。',
    ).optional(),
    menus: z.array(menuItemSchema),
    socialLinks: z.array(socialLinkSchema),
  }),

  rightbar: z.object({
    announcement: z.object({
      title: z.string().min(1),
      content: z.string().min(1),
      icon: z.string().optional(),
    }),
    showCategories: z.boolean(),
    showTags: z.boolean(),
    showRecentPosts: z.boolean(),
  }),

  footer: z.object({
    customHtml: z.string(),
    hideThemeAuthor: z.boolean(),
  }),

  dev: z.object({ enableTestSwitcher: z.boolean() }),
});

export type SiteConfig = z.infer<typeof siteConfigSchema>;
export type SiteConfigInput = z.input<typeof siteConfigSchema>;
