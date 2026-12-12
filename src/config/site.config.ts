/** 站长配置。内容源只决定从哪里读取内容，站点资料与主题由两种模式共用。 */
import type { SiteConfigInput } from './schema.ts';

export const siteTimeZone = 'Asia/Shanghai';

const title = "Argon Blog";
const subtitle = '记录与分享';
const description = `${title} – ${subtitle}`;

const site = {
  lang: 'zh-CN',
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

const home = { label: '首页', href: '/', icon: 'fa fa-home' };
const archives = { label: '文章归档', href: '/archives', icon: 'fa fa-archive' };

export const rawSiteConfig: SiteConfigInput = {
  site,

  // 启动或构建时可用 CONTENT_SOURCE 覆盖。连接地址和凭据由 Worker 运行时提供。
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

  // 主题视觉配置（包含站长固定外观选项与访客设置弹窗开关）
  theme: {
    // 站长固定外观选项
    primaryColor: '#ff8112',
    immersionColor: true,
    defaultColorMode: 'light',
    frostedGlass: false,
    cardRadius: 4,
    dayBgImage: undefined,
    nightBgImage: undefined,

    // 访客设置弹窗交互开关（对应 #fabtn_blog_settings_popup）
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

  // 页面整体栏位布局（仅由站长配置决定，不向访客开放切换）
  layout: {
    mode: 'double',
    postListColumns: 1,
    showBannerWave: false,
  },

  // 顶部横幅（Banner）展示与打字机动画配置
  banner: {
    title,
    subtitles: [],
    enableTyping: false,
    coverImage: undefined,
  },

  // 默认链接只指向固定路由。需要时还可按 post、category 或 tag 引用自己的内容。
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

export default rawSiteConfig;
