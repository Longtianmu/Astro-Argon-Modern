/** 站长配置。内容源只决定从哪里读取内容，站点资料与主题由两种模式共用。 */
import type { SiteConfigInput } from './schema.ts';

const title = "Argon Blog";
const subtitle = '记录与分享';
const description = `${title} – ${subtitle}`;

const site = {
  lang: 'zh-CN',
  timeZone: 'Asia/Shanghai',
  title,
  subtitle,
  description,
  url: 'https://blog.example.com',
  author: {
    name: title,
    avatar: '/avatar.svg',
    bio: '',
  },
};

// 时间短代码在浏览器也会用到时区，单独导出以避免引入校验模块。
export const siteTimeZone = site.timeZone;

const home = { label: '首页', href: '/', icon: 'fa fa-home' };
const archives = { label: '文章归档', href: '/archives', icon: 'fa fa-archive' };

export const rawSiteConfig: SiteConfigInput = {
  site,

  // 默认内容源。命令行和 .env 中的 CONTENT_SOURCE 优先。
  contentSource: 'markdown',
  markdown: {
    postsDir: './content/posts',
    pagesDir: './content/pages',
  },
  wordpress: {
    navigation: 'source', // source 优先读取源站菜单，local 只使用下面的菜单
    media: 'auto', // auto、direct 或 proxy
    cacheTtl: 60, // 秒，0 关闭缓存，可用 WP_CACHE_TTL 覆盖
  },
  pagination: { pageSize: 10 },

  theme: {
    primaryColor: '#ff8112',
    immersionColor: true,
    defaultColorMode: 'light',
    frostedGlass: false,
    cardRadius: 4,
    dayBgImage: undefined,
    nightBgImage: undefined,

    // 访客可调整的外观选项
    showSettingsButton: true,
    allowUserColorPicker: true,
    enableAmoledDark: true,
    presetColors: [
      '#5e72e4',
      '#fa7298',
      '#009688',
      '#607d8b',
      '#2196f3',
      '#3f51b5',
      '#ff9700',
      '#109d58',
      '#dc4437',
      '#673bb7',
      '#212121',
      '#795547',
    ],
  },

  layout: {
    mode: 'double',
    postListColumns: 1,
    showBannerWave: false,
  },

  banner: {
    title,
    subtitles: [],
    enableTyping: false,
    coverImage: undefined,
  },

  // 两栏菜单都支持用 children 分组，用 href、post、category 或 tag 指定链接。
  navbar: {
    brandText: title,
    enableSearch: true,
    searchPlaceholder: '搜索什么...',
    menus: [home, archives],
  },
  leftbar: {
    searchPlaceholder: '搜索什么...',
    archiveUrl: undefined,
    menus: [home, archives],
    socialLinks: [],
  },

  rightbar: {
    announcement: {
      title: '站点公告',
      content: description,
      icon: 'ni ni-bell-55',
    },
    showCategories: true,
    showTags: true,
    showRecentPosts: true,
  },

  footer: {
    customHtml: '',
    hideThemeAuthor: false,
  },
  dev: { enableTestSwitcher: true },
};
