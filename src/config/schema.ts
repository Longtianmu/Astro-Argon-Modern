/**
 * 站点配置 Zod Schema 定义模块，用于在构建时校验站点配置并推导 TypeScript 类型。
 */

import { z } from 'astro/zod';

import { colorModes, layoutOptions, maxCardRadius } from './preferences.ts';

export type { ColorMode, LayoutMode } from './preferences.ts';

/**
 * 菜单叶子节点基础字段（标签名与可选图标）。
 */
const menuBaseFields = {
  label: z.string().min(1),
  icon: z.string().optional(),
};

/**
 * 菜单叶子节点校验规则：必须且仅能指定 `href`、`post`、`category` 或 `tag` 之一。
 */
export const menuLeafSchema = z.union([
  z
    .object({
      ...menuBaseFields,
      href: z.string().min(1),
      external: z.boolean().optional(),
    })
    .strict(),
  z
    .object({
      ...menuBaseFields,
      post: z.string().min(1),
    })
    .strict(),
  z
    .object({
      ...menuBaseFields,
      category: z.string().min(1),
    })
    .strict(),
  z
    .object({
      ...menuBaseFields,
      tag: z.string().min(1),
    })
    .strict(),
]);

/**
 * 顶部导航栏下拉分组菜单校验规则（`href` 可选）。
 */
export const navMenuGroupSchema = z
  .object({
    ...menuBaseFields,
    href: z.string().min(1).optional(),
    external: z.boolean().optional(),
    children: z.array(menuLeafSchema).min(1),
  })
  .strict();

/**
 * 顶部导航栏菜单项校验规则（支持叶子菜单项或下拉分组菜单）。
 */
export const navMenuItemSchema = z.union([navMenuGroupSchema, menuLeafSchema]);

/**
 * 左侧边栏导航菜单项校验规则。
 */
export const leftbarMenuItemSchema = menuLeafSchema;

/**
 * 左侧边栏社交链接校验规则。
 */
export const socialLinkSchema = z.object({
  label: z.string().min(1),
  href: z.string().min(1),
  icon: z.string().min(1),
});

/**
 * 完整的站点配置校验 Schema。
 */
export const siteConfigSchema = z.object({
  /** 站点基础信息与作者资料 */
  site: z.object({
    title: z.string().min(1),
    subtitle: z.string(),
    description: z.string(),
    url: z.url(),
    lang: z.string(),
    author: z.object({
      name: z.string().min(1),
      avatar: z.string().min(1),
      bio: z.string(),
      location: z.string().optional(),
    }),
  }),

  /** 内容源类型：本地 Markdown 或远端 WordPress */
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

  /**
   * 主题外观与访客设置弹窗配置（对应 Argon settings.php）：
   * - 站长外观配置（primaryColor、frostedGlass、cardRadius、dayBgImage、nightBgImage）在构建/渲染时生效。
   * - 访客弹窗开关（showSettingsButton、allowUserColorPicker、enableAmoledDark）控制设置弹窗内的可选项。
   */
  theme: z.object({
    /** 站长预设外观选项 */
    primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    defaultColorMode: z.enum(colorModes.map(({ value }) => value)),
    immersionColor: z.boolean(),
    frostedGlass: z.boolean(),
    cardRadius: z.number().min(0).max(maxCardRadius).multipleOf(0.5),
    dayBgImage: z.string().optional(),
    nightBgImage: z.string().optional(),

    /** 访客设置弹窗交互控制（对应 #fabtn_blog_settings_popup） */
    showSettingsButton: z.boolean(),
    allowUserColorPicker: z.boolean(),
    enableAmoledDark: z.boolean(),
    presetColors: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).min(1),
  }),

  /**
   * 站长页面布局配置（仅在构建/渲染时生效，不向访客开放修改）。
   */
  layout: z.object({
    mode: z.enum(layoutOptions.map(({ value }) => value)),
    postListColumns: z.union([z.literal(1), z.literal(2)]),
    showBannerWave: z.boolean(),
  }),

  /** 顶部横幅（Banner）标题、打字机副标题与背景图配置 */
  banner: z.object({
    title: z.string().min(1),
    subtitles: z.array(z.string().min(1)),
    enableTyping: z.boolean(),
    height: z.number().int().min(200).max(800).optional(),
    coverImage: z.string().optional(),
  }),

  /** 顶部导航栏品牌文案、站内搜索与菜单配置 */
  navbar: z.object({
    brandText: z.string().min(1).optional(),
    enableSearch: z.boolean(),
    searchPlaceholder: z.string(),
    menus: z.array(navMenuItemSchema),
  }),

  /** 左侧边栏搜索提示、快捷导航与社交链接配置 */
  leftbar: z.object({
    searchPlaceholder: z.string(),
    /** 配置归档时间轴后，站点概览中的文章数才可点击。 */
    archiveUrl: z.string().min(1).optional(),
    menus: z.array(leftbarMenuItemSchema),
    socialLinks: z.array(socialLinkSchema),
  }),

  /** 右侧边栏公告卡片与聚合模块开关配置 */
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

  /**
   * 页脚配置（对应 Argon footer.php 的自定义 HTML 与主题版权开关）。
   */
  footer: z.object({
    customHtml: z.string(),
    hideThemeAuthor: z.boolean(),
  }),

  /** 开发调试辅助选项 */
  dev: z.object({ enableTestSwitcher: z.boolean() }),
});

/** 菜单叶子节点类型 */
export type MenuLeafItem = z.infer<typeof menuLeafSchema>;

/** 顶部导航栏菜单项类型 */
export type NavMenuItem = z.infer<typeof navMenuItemSchema>;

/** 左侧边栏菜单项类型 */
export type LeftbarMenuItem = z.infer<typeof leftbarMenuItemSchema>;

/** 社交链接配置项类型 */
export type SocialLink = z.infer<typeof socialLinkSchema>;

/** 站点配置的校验结果与输入类型。 */
export type SiteConfig = z.infer<typeof siteConfigSchema>;
export type SiteConfigInput = z.input<typeof siteConfigSchema>;
