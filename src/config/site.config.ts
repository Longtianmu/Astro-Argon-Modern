import type { SiteConfig } from './schema';

export const rawSiteConfig: SiteConfig = {
  site: {
    title: 'Argon Blog',
    subtitle: '轻盈、优雅、现代化的静态博客主题',
    description: '基于 Astro 与 Argon 设计语言打造的现代化个人技术博客，支持多栏布局、暗黑模式与静态内容管线。',
    url: 'https://blog.example.com',
    lang: 'zh-CN',
    author: {
      name: 'Alex Chen',
      avatar: '/avatar.svg',
      bio: '全栈开发者 / 开源爱好者，专注 Web 架构、静态站点生成与前端工程化。',
      location: '上海 · 中国',
    },
  },
  contentSource: 'markdown',

  // Theme Options (Site-owner defaults + Visitor popup flags)
  theme: {
    // Authoritative site-owner appearance options
    primaryColor: '#5e72e4',
    defaultColorMode: 'light',
    frostedGlass: false,
    cardRadius: 6,
    dayBgImage: undefined,
    nightBgImage: undefined,

    // Visitor popup flags (#fabtn_blog_settings_popup)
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

  // Authoritative site-owner layout options (not exposed to visitors)
  layout: {
    mode: 'double',
    postListColumns: 1,
    showBannerWave: true,
  },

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
          { label: 'Astro 实践', href: '/?category=Astro%20%E5%AE%9E%E8%B7%B5', icon: 'ni ni-spaceship' },
          { label: '前端工程', href: '/?category=%E5%89%8D%E7%AB%AF%E5%B7%A5%E7%A8%8B', icon: 'fa fa-code' },
          { label: '设计系统', href: '/?category=%E8%AE%BE%E8%AE%A1%E7%B3%BB%E7%BB%9F', icon: 'ni ni-palette' },
          { label: '运维与部署', href: '/?category=%E8%BF%90%E7%BB%B4%E4%B8%8E%E9%83%A8%E7%BD%B2', icon: 'fa fa-server' },
        ],
      },
      {
        label: '文章归档',
        href: '/archives',
        icon: 'fa fa-archive',
      },
      {
        label: '主题介绍',
        href: '/posts/welcome-to-astro-argon',
        icon: 'fa fa-book',
      },
    ],
  },

  leftbar: {
    searchPlaceholder: '搜索文章标题、标签或摘要...',
    menus: [
      { label: '首页', href: '/', icon: 'fa fa-home' },
      { label: '文章归档', href: '/archives', icon: 'fa fa-calendar' },
      { label: 'Astro 实践', href: '/?category=Astro%20%E5%AE%9E%E8%B7%B5', icon: 'ni ni-spaceship' },
      { label: '设计系统', href: '/?category=%E8%AE%BE%E8%AE%A1%E7%B3%BB%E7%BB%9F', icon: 'ni ni-palette' },
      { label: '主题介绍', href: '/posts/welcome-to-astro-argon', icon: 'fa fa-info-circle' },
    ],
    socialLinks: [
      { label: 'GitHub', href: 'https://github.com/solstice23/argon-theme', icon: 'fa fa-github' },
      { label: 'Twitter / X', href: 'https://x.com', icon: 'fa fa-twitter' },
      { label: 'Email', href: 'mailto:hello@example.com', icon: 'fa fa-envelope' },
    ],
  },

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

  footer: {
    customHtml: '© 2024 - 2026 Alex Chen · Powered by Astro',
    hideThemeAuthor: false,
  },

  dev: {
    enableTestSwitcher: true,
  },
};

export default rawSiteConfig;
