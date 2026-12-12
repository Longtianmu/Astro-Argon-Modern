/**
 * 站点配置 Zod Schema 定义模块，用于在构建时校验站点配置并推导 TypeScript 类型。
 */

import { z } from 'astro/zod';

import { colorModes } from './preference-options';

export const layoutModeSchema = z.enum(['single', 'double', 'double-reverse', 'triple']);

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
    lang: z.string().default('zh-CN'),
    author: z.object({
      name: z.string().min(1),
      avatar: z.string().min(1),
      bio: z.string(),
      location: z.string().optional(),
    }),
  }),

  /** 内容源类型：本地 Markdown 或远端 WordPress */
  contentSource: z.enum(['markdown', 'wordpress']).default('markdown'),

  /** 本地 Markdown 内容目录配置 */
  markdown: z
    .object({
      postsDir: z.string().default('./content/posts'),
    })
    .default({ postsDir: './content/posts' }),

  /** 文章列表分页配置 */
  pagination: z
    .object({
      pageSize: z.number().int().min(1).default(10),
    })
    .default({ pageSize: 10 }),

  /**
   * 主题外观与访客设置弹窗配置（对应 Argon settings.php）：
   * - 站长外观配置（primaryColor、frostedGlass、cardRadius、dayBgImage、nightBgImage）在构建/渲染时生效。
   * - 访客弹窗开关（showSettingsButton、allowUserColorPicker、enableAmoledDark）控制设置弹窗内的可选项。
   */
  theme: z.object({
    /** 站长预设外观选项 */
    primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#5e72e4'),
    defaultColorMode: z.enum(colorModes.map(({ value }) => value)).default('light'),
    immersionColor: z.boolean().default(false),
    frostedGlass: z.boolean().default(false),
    cardRadius: z.number().int().min(0).max(24).default(4),
    dayBgImage: z.string().optional(),
    nightBgImage: z.string().optional(),

    /** 访客设置弹窗交互控制（对应 #fabtn_blog_settings_popup） */
    showSettingsButton: z.boolean().default(true),
    allowUserColorPicker: z.boolean().default(false),
    enableAmoledDark: z.boolean().default(true),
    presetColors: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).min(1),
  }),

  /**
   * 站长页面布局配置（仅在构建/渲染时生效，不向访客开放修改）。
   */
  layout: z.object({
    mode: layoutModeSchema.default('double'),
    postListColumns: z.union([z.literal(1), z.literal(2)]).default(1),
    showBannerWave: z.boolean().default(false),
  }),

  /** 顶部横幅（Banner）标题、打字机副标题与背景图配置 */
  banner: z.object({
    title: z.string().min(1),
    subtitles: z.array(z.string().min(1)),
    enableTyping: z.boolean().default(true),
    height: z.number().int().min(200).max(800).optional(),
    coverImage: z.string().optional(),
  }),

  /** 顶部导航栏品牌文案、站内搜索与菜单配置 */
  navbar: z.object({
    brandText: z.string().min(1),
    enableSearch: z.boolean().default(true),
    searchPlaceholder: z.string().default('搜索什么...'),
    menus: z.array(navMenuItemSchema),
  }),

  /** 左侧边栏搜索提示、快捷导航与社交链接配置 */
  leftbar: z.object({
    searchPlaceholder: z.string().default('搜索文章...'),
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
    showCategories: z.boolean().default(true),
    showTags: z.boolean().default(true),
    showRecentPosts: z.boolean().default(true),
  }),

  /**
   * 页脚配置（对应 Argon footer.php 的自定义 HTML 与主题版权开关）。
   */
  footer: z.object({
    customHtml: z.string().default(''),
    hideThemeAuthor: z.boolean().default(false),
  }),

  /** 开发调试辅助选项 */
  dev: z
    .object({
      enableTestSwitcher: z.boolean().default(true),
    })
    .default({ enableTestSwitcher: true }),
});

/** 菜单叶子节点类型 */
export type MenuLeafItem = z.infer<typeof menuLeafSchema>;

/** 顶部导航栏菜单项类型 */
export type NavMenuItem = z.infer<typeof navMenuItemSchema>;

/** 左侧边栏菜单项类型 */
export type LeftbarMenuItem = z.infer<typeof leftbarMenuItemSchema>;

/** 社交链接配置项类型 */
export type SocialLink = z.infer<typeof socialLinkSchema>;

/** 完整站点配置类型（经 Schema 解析与默认值补全后的结果） */
export type SiteConfig = z.infer<typeof siteConfigSchema>;

/** 站点配置输入类型（允许省略带默认值的字段） */
export type SiteConfigInput = z.input<typeof siteConfigSchema>;

/** 页面栏位布局模式类型 */
export type LayoutMode = SiteConfig['layout']['mode'];

/** 站点默认配色模式类型 */
export type ColorMode = SiteConfig['theme']['defaultColorMode'];
