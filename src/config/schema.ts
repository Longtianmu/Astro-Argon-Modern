/** 站点配置在构建阶段校验，输入与解析结果的类型均从这里推导。 */
import { z } from 'astro/zod';
import { defaultMessages } from '../utils/default-messages.ts';
import { createCodePalettes } from './code-theme-settings.ts';
import { articleIdPattern } from '../utils/article-id.ts';

import { parseHttpUrl, siteHref, tryParseUrl } from '../utils/url.ts';
import { readingOptions, optionIds } from './reading-options.ts';
import { placeholders } from './placeholders.ts';
import { colorModes, fontOptions, layoutOptions, maxCardRadius, postListOptions, shadowOptions } from './preferences.ts';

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

const siteLink = z.string().trim().min(1).transform(siteHref);
const webLink = siteLink.refine(
  (value) => parseHttpUrl(value, 'https://example.invalid/'),
  '请填写站内路径或 HTTP、HTTPS 网址。',
);

const optionalImage = webLink.or(z.literal('')).optional();

const navigationLink = siteLink.refine((value) => {
  const url = tryParseUrl(value, 'https://example.invalid/');
  return url && ['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol);
}, '请填写站内路径、HTTP、HTTPS、邮件或电话链接。');

const menuLabel = {
  label: z.string().min(1),
  icon: z.string().optional(),
};

// 顶栏和侧栏共用菜单结构：分组可以自带链接，末级菜单项只能指定一种目标。
const menuGroup = z.strictObject({
  ...menuLabel,
  href: navigationLink.optional(),
  external: z.boolean().optional(),
});

const menuLeaf = z.union([
  menuGroup.required({ href: true }),
  z.strictObject({ ...menuLabel, post: z.string().trim().regex(articleIdPattern) }),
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

// 先按所有菜单分支的字段过滤，再严格判断目标。逐个分支直接忽略多余键会把带链接的分组误认成普通链接。
const menuKeys = new Set(['children', ...menuLeaf.options.flatMap((item) => Object.keys(item.shape))]);
function cleanMenuItem(input: unknown): unknown {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return input;
  const item = Object.fromEntries(Object.entries(input).filter(([key]) => menuKeys.has(key)));
  if (Array.isArray(item.children)) item.children = item.children.map(cleanMenuItem);
  return item;
}
const storedMenuItem = z.preprocess(cleanMenuItem, menuItemSchema);
const smoothScroll = z.enum(['native', 'instant']);
const storedScroll = z.preprocess((value) => value === 'ease' || value === 'pulse' ? 'native' : value, smoothScroll);

// 原版概览中的作者链接、友链均为单层链接，图标可选。
const sidebarLink = { ...menuLabel, href: navigationLink };

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, '请填写有效的时分。');
const { choices } = readingOptions;
const coverScope = z.enum(optionIds(choices.cover));
const coverPosition = z.enum(optionIds(choices.coverPosition));
const channelIds = optionIds(readingOptions.channels);
const metaIds = optionIds(readingOptions.metadata);
const unique = (values: string[]) => new Set(values).size === values.length;
// 0 关闭自动提醒，正整数为触发天数。
const outdatedDays = z.number().int().min(readingOptions.minOutdatedDays);

// Frontmatter 和按永久 ID 配置的本地规则只允许覆盖展示字段。
export const displaySchema = z.strictObject({
  cover: coverScope,
  autoCover: z.boolean(),
  coverPosition,
  showToc: z.boolean(),
  showWordCount: z.boolean(),
  showReadingTime: z.boolean(),
  showPublished: z.boolean(),
  showAuthor: z.boolean(),
  showCategories: z.boolean(),
  showUpdated: z.boolean(),
  hideReadingScope: z.enum(optionIds(choices.hideReadingScope)),
  simpleMetaScope: z.enum(optionIds(choices.simpleMetaScope)),
  simpleMeta: z.boolean(),
  showShare: z.boolean(),
  showDonation: z.boolean(),
  outdatedDays,
  outdatedMode: z.enum(optionIds(choices.outdatedMode)),
  footerNote: z.string(),
}).partial();
export type DisplayOptions = z.infer<typeof displaySchema>;

// 读取文件时忽略旧版本的多余字段，编辑器提交与仓库内生成的配置仍严格校验。
const createSiteSchema = (
  object: typeof z.object | typeof z.strictObject,
  menu: typeof menuItemSchema | typeof storedMenuItem,
  scroll: typeof smoothScroll | typeof storedScroll,
) => object({
  site: object({
    keywords: z.string().default(''),
    headHtml: z.string().default(''),
    bodyEndHtml: z.string().default(''),
    customHtmlArticleStyles: z.boolean().default(false),
    title: z.string().min(1),
    subtitle: z.string(),
    description: z.string(),
    url: z.url({ protocol: /^https?$/ }).refine((value) => {
      const url = URL.parse(value);
      return url && !url.username && !url.password;
    }, '站点地址不能包含账号或密码。').refine((value) => {
      const url = URL.parse(value);
      return url && !url.search && !url.hash && !url.pathname.includes('//');
    }, '站点地址可包含部署目录，请去掉查询参数、锚点和重复的路径斜杠。'),
    lang: z.string().min(1).refine(validLocale, '请填写有效的语言代码，例如 zh-CN。'),
    timeZone: z.string().min(1).refine(validTimeZone, '请填写有效的时区，例如 Asia/Taipei。'),
    author: object({
      name: z.string().min(1),
      avatar: webLink,
      bio: z.string(),
      location: z.string().optional(),
    }),
  }),

  contentSource: z.enum(['markdown', 'wordpress']),
  markdown: object({
    postsDir: z.string().min(1),
    pagesDir: z.string().min(1),
  }),
  search: object({
    showFilters: z.boolean().default(true),
    pageFirst: z.boolean().default(false),
    defaultType: z.enum(['all', 'post', 'page']).default('all'),
    includePages: z.boolean().default(true),
  }).prefault({}),
  wordpress: object({
    homepage: z.enum(['source', 'posts']).default('source'),
    navigation: z.enum(['source', 'local']),
    media: z.enum(['auto', 'direct', 'proxy']),
    cacheTtl: z.number().int().min(0),
  }),
  pagination: object({ pageSize: z.number().int().min(1) }),

  posts: object({
    footerHtml: z.string().default(''),
    math: z.boolean().default(true),
    codeHighlight: z.boolean().default(true),
    codeStyle: z.boolean().default(true),
    hideReadingScope: z.enum(optionIds(choices.hideReadingScope)).default('row'),
    simpleMetaScope: z.enum(optionIds(choices.simpleMetaScope)).default('both'),
    dateFormat: z.enum(['YMD', 'DMY', 'MDY']).default('YMD'),
    referenceTitle: z.string().trim().default(''),
    headingStyle: z.enum(['plain', 'underline', 'bar']).default('plain'),
    pangu: z.boolean().default(false),
    authorArchive: z.boolean().default(true),
    excludeCategories: z.array(z.string().trim().min(1)).default([]),
    excludeTags: z.array(z.string().trim().min(1)).default([]),
    relatedOrder: z.enum(['auto', 'asc', 'desc']).default('auto'),
    imageMode: z.enum(['gallery', 'zoom']).default('gallery'),
    imageIdle: z.number().int().min(0).max(120).default(3),
    imageZoom: z.enum(['natural', 'double']).default('natural'),
    zoomScale: z.number().min(0.01).max(1).default(0.9),
    zoomDuration: z.number().int().min(0).max(10000).default(200),
    zoomEasing: z.string().trim().refine((value) => {
      if (['argon', 'ease', 'linear', 'ease-in', 'ease-out', 'ease-in-out'].includes(value)) return true;
      const points = /^cubic-bezier\(([^()]+)\)$/.exec(value)?.[1].split(',').map((s) => s.trim());
      return points?.length === 4 && points.every((s, i) => /^[+-]?(?:\d+|\d*\.\d+)$/.test(s)
        && Number.isFinite(Number(s)) && (i % 2 === 1 || (Number(s) >= 0 && Number(s) <= 1)));
    }, '请使用预设值或 cubic-bezier(x1,y1,x2,y2)，横坐标须在 0 到 1 之间。').default('argon'),
    lazyImages: z.boolean().default(true),
    lazyThreshold: z.number().int().min(0).max(5000).default(800),
    lazyEffect: z.enum(['fade', 'slideDown', 'none']).default('fade'),
    lazyPlaceholder: z.enum(['none', 'color', 'pulse', 'loader1', 'loader2', 'loader3', 'loader4', 'loader5', 'loader6', 'loader7', 'loader8', 'loader9', 'loader10', 'loader11']).default('none'),
    codePalettes: createCodePalettes(object).prefault({
      light: { theme: 'github-light' },
      dark: { theme: 'github-dark' },
    }),
    codeThemeMode: z.enum(['auto', 'light', 'dark']).default('auto'),
    codeTransparent: z.boolean().default(false),
    codeWrap: z.literal([true, false, 'mobile']).default(true),
    codeLineNumbers: z.boolean().default(true),
    codeTransparentNumbers: z.boolean().default(true),
    archiveMonths: z.boolean().default(true),
    archiveView: z.enum(['timeline', 'cards']).default('cards'),
    cover: coverScope.default('both'),
    autoCover: z.boolean().default(false),
    coverPosition: coverPosition.default('card'),
    cardStyle: z.enum(['overlay', 'side', 'stacked']).default('overlay'),
    excerptLength: z.number().int().min(0).max(5000).default(175),
    excerptShortcodes: z.enum(['text', 'omit']).default('text'),
    showPublished: z.boolean().default(true),
    showAuthor: z.boolean().default(false),
    simpleMeta: z.boolean().default(false),
    metaOrder: z.array(z.enum(metaIds)).length(metaIds.length).refine(unique, '信息项不能重复。').default([...metaIds]),
    showExcerpt: z.boolean().default(true),
    excerptLines: z.number().int().min(0).max(readingOptions.maxExcerptLines).default(0),
    showListTags: z.boolean().default(true),
    showCategories: z.boolean().default(true),
    showUpdated: z.boolean().default(true),
    showWordCount: z.boolean().default(true),
    showReadingTime: z.boolean().default(true),
    readingSpeed: object({
      han: z.number().int().positive().default(300),
      words: z.number().int().positive().default(160),
      lines: z.number().int().positive().default(20),
    }).prefault({}),
    showToc: z.boolean().default(true),
    tocNumbered: z.boolean().default(false),
    tocDepth: z.number().int().min(1).max(readingOptions.maxTocDepth).default(6),
    imageViewer: z.boolean().default(true),
    imageWheel: z.enum(['navigate', 'zoom']).default('navigate'),
    readingProgress: z.boolean().default(true),
    showAdjacent: z.boolean().default(true),
    relatedCount: z.number().int().min(0).max(100).default(0),
    relatedBy: z.enum(['both', 'categories', 'tags']).default('both'),
    relatedSort: z.enum(['relevance', 'newest', 'oldest', 'updated', 'title', 'author', 'id', 'random']).default('relevance'),
    outdatedDays: outdatedDays.default(0),
    outdatedBasis: z.enum(['published', 'updated']).default('updated'),
    outdatedStyle: z.enum(['inline', 'toast']).default('inline'),
    outdatedMessage: z.string().trim().min(1).default(defaultMessages.outdated),
    showDonation: z.boolean().default(true),
    shareChannels: z.array(z.enum(channelIds)).min(1).refine(unique, '分享渠道不能重复。').default([...channelIds]),
    showShare: z.boolean().default(true),
    donation: object({
      qrCode: webLink.or(z.literal('')).default(''),
      url: webLink.or(z.literal('')).default(''),
      message: z.string().trim().default(defaultMessages.donation),
    }).prefault({}),
    footerNote: z.string().default(''),
  }).prefault({}),

  pages: object({
    showCover: z.boolean().default(false),
    showShare: z.boolean().default(false),
    showPublished: z.boolean().default(false),
    showAuthor: z.boolean().default(false),
    showWordCount: z.boolean().default(false),
    showReadingTime: z.boolean().default(false),
  }).prefault({}),
  articleOverrides: z.record(z.string().regex(articleIdPattern), object(displaySchema.shape)).default({}),

  theme: object({
    backgroundOpacity: z.number().min(0).max(1).default(0.25),
    defaultAmoled: z.boolean().default(false),
    scrollAfterNavigation: z.boolean().default(false),
    clientNavigation: z.boolean().default(true),
    pageAnimation: z.boolean().default(true),
    smoothScroll: scroll.default('native'),
    collapseButtons: z.boolean().default(false),
    nightStart: clockTime.default('22:00'),
    nightEnd: clockTime.default('07:00'),
    showNightButton: z.boolean().default(false),
    showSideButton: z.boolean().default(false),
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
  }).refine((theme) => theme.nightStart !== theme.nightEnd, {
    path: ['nightEnd'], message: '夜间模式起止时间不能相同。',
  }).refine((theme) => theme.enableAmoledDark || theme.defaultColorMode !== 'amoled', {
    path: ['defaultColorMode'],
    message: '默认使用纯黑模式时需要开启 AMOLED。',
  }),

  layout: object({
    masonryGap: z.number().int().min(0).max(80).default(10),
    wideWidth: z.number().int().min(1200).max(2400).default(1500),
    mode: z.enum(layoutOptions.map(({ value }) => value)),
    postListColumns: z.literal(postListOptions.map(({ value }) => value)),
    showBannerWave: z.boolean(),
  }),

  banner: object({
    gradient: z.enum(['primary', 'default', 'dark', 'success', 'info', 'warning', 'danger']).default('primary'),
    transparent: z.boolean().default(false),
    textShadow: z.boolean().default(false),
    size: z.enum(['full', 'mini', 'hide', 'fullscreen']).default('full'),
    showShapes: z.boolean().default(true),
    typingInterval: z.number().int().min(1).max(10000).default(100),
    title: z.string().trim(),
    subtitles: z.array(z.string().min(1)),
    enableTyping: z.boolean(),
    height: z.number().int().min(200).max(800).optional(),
    // 在 siteHref 为相对路径添加斜杠之前识别横幅专用的每日一图。
    coverImage: z.string().trim().pipe(z.literal(placeholders.bing)).or(optionalImage),
  }),

  navbar: object({
    blur: z.boolean().default(true),
    brandDisplay: z.enum(['auto', 'both', 'text', 'logo', 'none']).default('auto'),
    logo: webLink.or(z.literal('')).default(''),
    brandLink: webLink.or(z.literal('')).default('/'),
    mask: z.boolean().default(false),
    groupAction: z.enum(['expand', 'link']).default('expand'),
    collapseSearch: z.boolean().default(true),
    mode: z.enum(['fixed', 'auto', 'static']).default('fixed'),
    brandText: z.string().min(1).optional(),
    enableSearch: z.boolean(),
    searchPlaceholder: z.string(),
    menus: z.array(menu),
  }),

  leftbar: object({
    authorName: z.string().default(''),
    title: z.string().trim().default(''),
    subtitle: z.string().trim().default(''),
    enableSearch: z.boolean().default(true),
    showStats: z.boolean().default(true),
    searchPlaceholder: z.string(),
    /** 配置归档时间轴后，站点概览中的文章数才可点击。 */
    archiveUrl: webLink.optional(),
    menus: z.array(menu),
    socialLinks: z.array(object(sidebarLink)),
    friendLinks: z.array(object(sidebarLink)).default([]),
    tools: z.array(z.enum(['categories', 'tags', 'recentPosts'])).refine(unique, '侧栏功能不能重复。').default([]),
  }),

  rightbar: object({
    announcementPosition: z.enum(['auto', 'left', 'right']).default('auto'),
    showAnnouncement: z.boolean().default(true),
    recentPostsCount: z.number().int().min(1).max(20).default(5),
    announcement: object({
      html: z.boolean().default(false),
      title: z.string().min(1),
      content: z.string().min(1),
      icon: z.string().optional(),
    }),
    showCategories: z.boolean(),
    showTags: z.boolean(),
    showRecentPosts: z.boolean(),
  }),

  footer: object({
    text: z.string().default(''),
    customHtml: z.string(),
    hideThemeAuthor: z.boolean(),
  }),
});

export const siteConfigSchema = createSiteSchema(z.strictObject, menuItemSchema, smoothScroll);
export const siteFileSchema = createSiteSchema(z.object, storedMenuItem, storedScroll);
export type SiteConfig = z.infer<typeof siteConfigSchema>;
export type SiteConfigInput = z.input<typeof siteConfigSchema>;
