/**
 * 站点默认配置声明文件，集中管理博客元数据、主题样式、导航菜单与边栏信息。
 */

import type { SiteConfigInput } from './schema.ts';

/**
 * 原始站点配置对象，导出前会经由 `siteConfigSchema` 进行校验与默认值填充。
 */
export const rawSiteConfig: SiteConfigInput = {
  // 站点基本元数据与作者信息
  site: {
    title: 'Argon Blog',
    subtitle: '轻盈、优雅、现代化的静态博客主题',
    description:
      '基于 Astro 与 Argon 设计语言打造的现代化个人技术博客，支持多栏布局、暗黑模式与静态内容管线。',
    url: 'https://blog.example.com',
    lang: 'zh-CN',
    author: {
      name: 'Alex Chen',
      avatar: '/avatar.svg',
      bio: '全栈开发者 / 开源爱好者，专注 Web 架构、静态站点生成与前端工程化。',
      location: '上海 · 中国',
    },
  },

  // 内容源选择：当前默认读取本地 Markdown 文章集合
  contentSource: 'markdown',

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
    primaryColor: '#5e72e4',
    defaultColorMode: 'light',
    frostedGlass: false,
    cardRadius: 6,
    dayBgImage: undefined,
    nightBgImage: undefined,

    // 访客设置弹窗交互开关（对应 #fabtn_blog_settings_popup）
    showSettingsButton: true,
    allowUserColorPicker: false,
    enableAmoledDark: true,
    presetColors: [
      '#5e72e4',
      '#2dce89',
      '#11cdef',
      '#fb6340',
      '#f5365c',
      '#8965e0',
      '#f3a4b5',
      '#172b4d',
    ],
  },

  // 页面整体栏位布局（仅由站长配置决定，不向访客开放切换）
  layout: {
    mode: 'double',
    postListColumns: 1,
    postsPerPage: 10,
    showBannerWave: true,
  },

  // 顶部横幅（Banner）展示与打字机动画配置
  banner: {
    title: 'Argon Blog',
    subtitles: [
      '轻盈、优雅、现代化的 Astro 静态博客',
      '记录代码、架构思考与数字花园',
      '专注阅读体验与简洁清晰的层次感',
    ],
    enableTyping: true,
    height: 420,
    coverImage: undefined,
  },

  // 顶部导航栏品牌名称、站内搜索与多级菜单
  navbar: {
    brandText: 'Argon Blog',
    enableSearch: true,
    searchPlaceholder: '搜索什么...',
    menus: [
      {
        label: '首页',
        href: '/',
        icon: 'fa fa-home',
      },
      {
        label: '分类浏览',
        href: '/archives',
        icon: 'ni ni-folder-17',
        children: [
          {
            label: 'Astro 实践',
            href: '/categories/astro-实践',
            icon: 'ni ni-spaceship',
          },
          {
            label: '前端工程',
            href: '/categories/前端工程',
            icon: 'fa fa-code',
          },
          {
            label: '设计系统',
            href: '/categories/设计系统',
            icon: 'ni ni-palette',
          },
          {
            label: '运维与部署',
            href: '/categories/运维与部署',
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
        href: '/astro-实践/2026-04-10/welcome-to-astro-argon',
        icon: 'fa fa-book',
      },
    ],
  },

  // 左侧边栏搜索框、快捷导航与社交图标链接
  leftbar: {
    searchPlaceholder: '搜索文章标题、标签或摘要...',
    menus: [
      { label: '首页', href: '/', icon: 'fa fa-home' },
      { label: '文章归档', href: '/archives', icon: 'fa fa-calendar' },
      {
        label: 'Astro 实践',
        href: '/categories/astro-实践',
        icon: 'ni ni-spaceship',
      },
      {
        label: '设计系统',
        href: '/categories/设计系统',
        icon: 'ni ni-palette',
      },
      {
        label: '主题介绍',
        href: '/astro-实践/2026-04-10/welcome-to-astro-argon',
        icon: 'fa fa-info-circle',
      },
    ],
    socialLinks: [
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
      content:
        '欢迎来到 Argon Blog！本站基于 Astro 7 与 Argon 设计语言构建，记录前端工程、静态架构与日常技术随笔。',
      icon: 'ni ni-bell-55',
    },
    showCategories: true,
    showTags: true,
    showRecentPosts: true,
  },

  // 页脚版权信息与主题署名开关
  footer: {
    customHtml: '© 2024 - 2026 Alex Chen · Powered by Astro',
    hideThemeAuthor: false,
  },

  // 本地开发调试配置
  dev: {
    enableTestSwitcher: true,
  },
};

export default rawSiteConfig;
