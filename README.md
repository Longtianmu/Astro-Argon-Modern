# Astro Argon Modern

一款基于 **Astro 7** 与 **Tailwind CSS v4** 构建的 Argon 风格博客主题，延续 [Argon](https://github.com/solstice23/argon-theme) 简洁轻盈的设计语言，支持本地 **Markdown** 静态构建与 **WordPress** 动态渲染双内容源。

## 特性

- **外观与布局**：支持单栏、双栏、反向双栏、三栏四种栏位布局与单/双列文章列表；提供日间、夜间及 AMOLED 纯黑模式，首屏无闪烁切换；支持自定义主题色、卡片圆角、毛玻璃效果、日/夜间背景图以及护眼滤镜（日落、暗化、灰度）。
- **双内容源支持**：默认支持本地 Markdown 静态构建，内置 KaTeX 数学公式渲染、Argon 常用短代码与亮暗双主题代码高亮；也可对接 WordPress，结合 Cloudflare Workers 实现动态渲染。
- **阅读与浏览体验**：支持页面平滑过渡与顶部加载进度条；内置全站全文搜索以及分类、标签、按年归档时间线页面；提供文章目录滚动高亮、阅读进度、字数与预计阅读时间统计、文章置顶及顶部横幅打字机动画。
- **轻量图标系统**：内置 Nucleo 与 FontAwesome 图标支持，构建时自动转为内联 SVG，无需额外加载图标字体文件。

## 快速开始

环境要求：Node.js `>= 22.23.4`。

```bash
# 安装依赖
npm install

# 启动后台开发服务器
npm run dev -- --background

# 类型检查
npm run check

# 构建静态产物并预览
npm run build
npm run preview
```

## 配置说明

### 站点配置

站点配置文件位于 `src/config/site.config.ts`，可自定义站点信息、主题配色、栏位布局、顶部横幅、导航栏、侧边栏、页脚及开发面板等选项。

### 编写 Markdown 文章

默认从 `content/posts/`（可在 `siteConfig.markdown.postsDir` 中修改）读取 `.md` 文件，Frontmatter 格式定义在 `src/content.config.ts`：

```markdown
---
title: 文章标题
publishedAt: 2026-12-12 00:00:00
updatedAt: 2026-12-12 12:00:00 # 可选
excerpt: 自定义摘要             # 可选，缺省时自动从正文提取
cover: /covers/argon-gradient.svg # 可选
categories:
  - Astro 实践
tags:
  - Astro
pinned: false                     # 可选，是否置顶
---
```

### WordPress + Cloudflare Workers 模式

如需对接现有的 WordPress 站点，可在启动或构建时设置 `CONTENT_SOURCE=wordpress`，通过 Cloudflare Workers 动态读取已发布且无密码保护的文章、独立页面、分类、标签、导航菜单与媒体资源。首页、分类和标签列表按 `pagination.pageSize` 分页。

1. 在项目根目录创建 `.dev.vars`（已被 `.gitignore` 忽略），配置源站地址及所需的访问凭据；线上部署时在 Cloudflare Workers 中配置同名环境变量或 Secret：

```dotenv
WP_ORIGIN=https://your-wordpress-site.example
WP_CACHE_TTL=60

# 若源站启用了 Cloudflare Access，填写 Service Token
CF_ACCESS_CLIENT_ID=
CF_ACCESS_CLIENT_SECRET=

# 若 WordPress REST API 需要基础认证，可选配置应用密码
WP_USERNAME=
WP_APP_PASSWORD=
```

> `WP_ORIGIN` 必填，使用 HTTPS 源站地址（可带端口，本地开发时允许本机 HTTP）。如果配置了 `WP_VPC` 服务绑定，Worker 会优先通过该绑定访问源站。

`WP_CACHE_TTL` 控制公开文章元数据、独立页面路由、导航和搜索文本的缓存秒数，默认 60，设为 0 可关闭。新文章、菜单和路由变更在缓存到期后生效。详情与卡片按需读取公开正文，搜索索引每次核对文章公开状态并按修改时间复用文本。

2. 本地开发、检查与构建：

```bash
CONTENT_SOURCE=wordpress npm run dev -- --background
npx astro dev stop
CONTENT_SOURCE=wordpress npm run check
CONTENT_SOURCE=wordpress npm run build

# 使用 Wrangler 本地预览 Worker
npx wrangler dev --config dist/server/wrangler.json --local --env-file "$PWD/.dev.vars"
```

## 开源协议

- 本项目遵循 **GPL-3.0** 开源协议，详见 [LICENSE](./LICENSE)。
- 主题视觉与交互设计参考自 Argon Theme，默认页脚保留 Argon 主题名称与仓库链接。

## 致谢

- [solstice23/argon-theme](https://github.com/solstice23/argon-theme) — 主题设计语言、色彩体系、布局结构与交互细节的参考来源（GPL-3.0）。
- [Astro](https://astro.build/) — 现代 Web 框架，提供 Content Layer、`ClientRouter` 与适配器生态。
- [Tailwind CSS](https://tailwindcss.com/) & `@tailwindcss/vite` — 原子化样式框架（v4）。
- [Open Sans (`@fontsource/open-sans`)](https://fontsource.org/fonts/open-sans) — 站点正文字体。
- [KaTeX](https://katex.org/)（`katex`、`remark-math`、`rehype-katex`）— 数学公式渲染。
- [Shiki](https://shiki.style/) & `@astrojs/markdown-remark` — 代码块双主题语法高亮与内容转换管线。
- [Zod](https://zod.dev/)（via `astro/zod`）— 配置与 Frontmatter 类型校验。
- [Iconify](https://iconify.design/)（`@iconify/utils`、`@iconify-json/fa`）— FontAwesome 图标解析与 SVG 输出。
- [Nucleo Icons](https://nucleoapp.com/) — `ni ni-*` 内联 SVG 图标集参考。
- [Typed.js](https://github.com/mattboldt/typed.js) — Banner 副标题打字机动画。
- [reading-time](https://github.com/ngryman/reading-time) — 文章字数与预计阅读时间计算。
