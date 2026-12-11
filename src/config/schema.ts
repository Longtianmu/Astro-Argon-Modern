import { z } from 'astro/zod';

export const navMenuItemBaseSchema = z.object({
  label: z.string().min(1),
  href: z.string().min(1),
  icon: z.string().optional(),
  external: z.boolean().optional(),
});

export const navMenuItemSchema = navMenuItemBaseSchema.extend({
  children: z.array(navMenuItemBaseSchema).optional(),
});

export const leftbarMenuItemSchema = z.object({
  label: z.string().min(1),
  href: z.string().min(1),
  icon: z.string().optional(),
});

export const socialLinkSchema = z.object({
  label: z.string().min(1),
  href: z.string().min(1),
  icon: z.string().min(1),
});

export const siteConfigSchema = z.object({
  site: z.object({
    title: z.string().min(1),
    subtitle: z.string(),
    description: z.string(),
    url: z.string().url(),
    lang: z.string().default('zh-CN'),
    author: z.object({
      name: z.string().min(1),
      avatar: z.string().min(1),
      bio: z.string(),
      location: z.string().optional(),
    }),
  }),
  contentSource: z.enum(['markdown', 'wordpress']).default('markdown'),

  /**
   * Theme & Visitor Popup Options (mirrors Argon settings.php):
   * - Site-owner appearance options (primaryColor, frostedGlass, cardRadius, dayBgImage, nightBgImage)
   *   are authoritative at build/render time.
   * - Visitor popup flags (showSettingsButton, allowUserColorPicker, enableAmoledDark)
   *   control what visitors may toggle inside #fabtn_blog_settings_popup.
   */
  theme: z.object({
    // Site-owner appearance options
    primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#5e72e4'),
    defaultColorMode: z.enum(['light', 'dark', 'amoled', 'system']).default('light'),
    frostedGlass: z.boolean().default(false),
    cardRadius: z.number().int().min(0).max(24).default(6),
    dayBgImage: z.string().optional(),
    nightBgImage: z.string().optional(),

    // Visitor popup toggles (Argon #fabtn_blog_settings_popup)
    showSettingsButton: z.boolean().default(true),
    allowUserColorPicker: z.boolean().default(false),
    enableAmoledDark: z.boolean().default(true),
    presetColors: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).min(1),
  }),

  /**
   * Site-owner layout options (authoritative at build/render time, never editable by visitors)
   */
  layout: z.object({
    mode: z.enum(['single', 'double', 'double-reverse', 'triple']).default('double'),
    postListColumns: z.union([z.literal(1), z.literal(2)]).default(1),
    showBannerWave: z.boolean().default(true),
  }),

  banner: z.object({
    title: z.string().min(1),
    subtitles: z.array(z.string().min(1)).min(1),
    enableTyping: z.boolean().default(true),
    height: z.number().int().min(200).max(800).default(420),
    coverImage: z.string().optional(),
  }),

  navbar: z.object({
    brandText: z.string().min(1),
    enableSearch: z.boolean().default(true),
    searchPlaceholder: z.string().default('搜索什么...'),
    menus: z.array(navMenuItemSchema),
  }),

  leftbar: z.object({
    searchPlaceholder: z.string().default('搜索文章...'),
    menus: z.array(leftbarMenuItemSchema),
    socialLinks: z.array(socialLinkSchema),
  }),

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
   * Footer options (mirrors Argon footer.php: customHtml + hideThemeAuthor)
   */
  footer: z.object({
    customHtml: z.string().default(''),
    hideThemeAuthor: z.boolean().default(false),
  }),

  dev: z
    .object({
      enableTestSwitcher: z.boolean().default(true),
    })
    .default({ enableTestSwitcher: true }),
});

export type NavMenuItem = z.infer<typeof navMenuItemSchema>;
export type LeftbarMenuItem = z.infer<typeof leftbarMenuItemSchema>;
export type SocialLink = z.infer<typeof socialLinkSchema>;
export type SiteConfig = z.infer<typeof siteConfigSchema>;
export type LayoutMode = SiteConfig['layout']['mode'];
export type ColorMode = SiteConfig['theme']['defaultColorMode'];
