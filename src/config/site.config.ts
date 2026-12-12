/**
 * 站点默认配置声明文件，集中管理博客元数据、主题样式、导航菜单与边栏信息。
 */

import type { SiteConfigInput } from './schema.ts';

// 内容源在启动或构建时选定，WordPress 的连接凭据由 Worker 在运行时读取。
const contentSource = (process.env.CONTENT_SOURCE ?? 'markdown') as SiteConfigInput['contentSource'];
const wordpress = contentSource === 'wordpress';

const site = wordpress ? {
  title: "Longtianmu's BLOG",
  subtitle: 'Just BLOG.',
  description: "Longtianmu's BLOG – Just BLOG.",
  url: 'https://ltm.ink',
  author: {
    name: "Longtianmu's BLOG",
    avatar: 'https://gravatar.com/avatar/953884ca91aa5db87f622a291524f7c913a263d64919787f77321d8a5600e680?size=256',
    bio: '',
  },
} : {
  title: 'Argon Blog',
  subtitle: '轻盈、优雅、现代化的静态博客主题',
  description: '基于 Astro 与 Argon 设计语言打造的现代化个人技术博客，支持多栏布局、暗黑模式与静态内容管线。',
  url: 'https://blog.example.com',
  author: {
    name: 'Alex Chen',
    avatar: '/avatar.svg',
    bio: '全栈开发者 / 开源爱好者，专注 Web 架构、静态站点生成与前端工程化。',
    location: '上海 · 中国',
  },
};

/**
 * 原始站点配置对象，导出前会经由 `siteConfigSchema` 进行校验与默认值填充。
 */
export const rawSiteConfig: SiteConfigInput = {
  site,
  contentSource,

  // 本地 Markdown 文章目录配置
  markdown: {
    postsDir: './content/posts',
  },

  // 文章列表分页大小配置
  pagination: {
    pageSize: 10,
  },

  // 主题视觉配置（包含站长固定外观选项与访客设置弹窗开关）
  theme: {
    // 站长固定外观选项
    primaryColor: wordpress ? '#ff8112' : '#5e72e4',
    immersionColor: wordpress,
    defaultColorMode: 'light',
    frostedGlass: false,
    cardRadius: 4,
    dayBgImage: undefined,
    nightBgImage: undefined,

    // 访客设置弹窗交互开关（对应 #fabtn_blog_settings_popup）
    showSettingsButton: true,
    allowUserColorPicker: wordpress,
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
    title: site.title,
    subtitles: wordpress ? [] : [
      '轻盈、优雅、现代化的 Astro 静态博客',
      '记录代码、架构思考与数字花园',
      '专注阅读体验与简洁清晰的层次感',
    ],
    enableTyping: false,
    coverImage: undefined,
  },

  // 顶部导航栏品牌名称、站内搜索与多级菜单
  navbar: {
    brandText: site.title,
    enableSearch: true,
    searchPlaceholder: '搜索什么...',
    menus: wordpress ? [] : [
      {
        label: '首页',
        href: '/',
        icon: 'fa fa-home',
      },
      {
        label: '分类浏览',
        icon: 'ni ni-folder-17',
        children: [
          {
            label: 'Astro 实践',
            category: 'Astro 实践',
            icon: 'ni ni-spaceship',
          },
          {
            label: '前端工程',
            category: '前端工程',
            icon: 'fa fa-code',
          },
          {
            label: '设计系统',
            category: '设计系统',
            icon: 'ni ni-palette',
          },
          {
            label: '运维与部署',
            category: '运维与部署',
            icon: 'fa fa-server',
          },
        ],
      },
      {
        label: '文章归档',
        href: '/archives',
        icon: 'fa fa-archive',
      },
      {
        label: '主题介绍',
        post: 'welcome-to-astro-argon',
        icon: 'fa fa-book',
      },
    ],
  },

  // 左侧边栏搜索框、快捷导航与社交图标链接
  leftbar: {
    searchPlaceholder: '搜索什么...',
    archiveUrl: wordpress ? undefined : '/archives#archive-timeline',
    menus: wordpress ? [] : [
      { label: '首页', href: '/', icon: 'fa fa-home' },
      { label: '文章归档', href: '/archives', icon: 'fa fa-calendar' },
      {
        label: 'Astro 实践',
        category: 'Astro 实践',
        icon: 'ni ni-spaceship',
      },
      {
        label: '设计系统',
        category: '设计系统',
        icon: 'ni ni-palette',
      },
      {
        label: '主题介绍',
        post: 'welcome-to-astro-argon',
        icon: 'fa fa-info-circle',
      },
    ],
    socialLinks: wordpress ? [] : [
      {
        label: 'GitHub',
        href: 'https://github.com/solstice23/argon-theme',
        icon: 'fa fa-github',
      },
      { label: 'Twitter / X', href: 'https://x.com', icon: 'fa fa-twitter' },
      { label: 'Email', href: 'mailto:hello@example.com', icon: 'fa fa-envelope' },
    ],
  },

  // 右侧边栏公告板与分类/标签/近期文章模块开关
  rightbar: {
    announcement: {
      title: '站点公告',
      content: wordpress ? site.description :
        '欢迎来到 Argon Blog！本站基于 Astro 7 与 Argon 设计语言构建，记录前端工程、静态架构与日常技术随笔。',
      icon: 'ni ni-bell-55',
    },
    showCategories: true,
    showTags: true,
    showRecentPosts: true,
  },

  // 页脚版权信息与主题署名开关
  footer: {
    customHtml: wordpress ? '' : '© 2024 - 2026 Alex Chen · Powered by Astro',
    hideThemeAuthor: false,
  },

  // 本地开发调试配置
  dev: {
    enableTestSwitcher: true,
  },
};

export default rawSiteConfig;
