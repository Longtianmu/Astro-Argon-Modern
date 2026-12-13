# Astro Argon Modern

基于 [Astro](https://astro.build/) 和 [Tailwind CSS v4](https://tailwindcss.com/) 构建的现代化博客主题，外观与交互参考自 [Argon](https://github.com/solstice23/argon-theme)。支持 **Markdown 静态构建**（可部署到 Cloudflare Pages、Vercel、GitHub Pages）和 **WordPress 动态渲染**（部署到 Cloudflare Workers）两种模式。

## 特性

- **多种布局与外观**：支持单栏、双栏、双栏反转与三栏布局，文章列表支持单列、双列及三种瀑布流（双列、三列、自适应）。内置日间、夜间、AMOLED 纯黑、跟随系统与定时切换模式，支持自定义主题色、圆角、阴影、字体、毛玻璃、日夜背景图与访客滤镜。
- **双内容源**：默认读取本地 Markdown（`content/posts/`、`content/pages/`）生成静态站点并集成 Pagefind 全文搜索（含 `/search-index.json` 备用索引与文章/页面类型筛选）；也可接入 WordPress REST API 动态渲染，支持带签名的媒体代理与 Cloudflare Workers VPC 内网访问。
- **本机可视化配置**：内置仅监听 `127.0.0.1` 的本机配置页（`npm run config`），涵盖站点信息、主题外观、布局与横幅、文章与阅读、导航菜单、侧栏与页脚六大分类，支持 `public/` 站内图片选择器、代码块配色实时预览与布局配色预览。
- **写作与阅读体验**：支持 KaTeX 数学公式、Shiki 亮暗双主题代码高亮（内置主题、Argon Darcula 与 VS Code JSON 导入、语法微调、独立开关公式/高亮/代码块工具栏）、全套 Argon 短代码（提示框、警告框、强调框、折叠面板、选项卡、时间轴、友链卡片、脚注预览、剧透遮罩、GitHub 卡片、音视频播放器、进度条、徽章、任务清单、文章时间戳与隐藏阅读统计）、中西文自动间距、分级目录跟随、图集/单图灯箱、11 款 SVG 图片加载占位动画、字数/阅读时长统计以及逐篇独立设置。
- **多语言与订阅**：内置简体中文（`zh-CN`）、繁体中文（`zh-TW`）、英语（`en-US`）与俄语（`ru-RU`）界面文案，两种模式均提供 RSS 2.0、Atom 1.0、XML 站点地图与 `robots.txt`。

---

## 快速开始

需要 **Node.js ≥ `22.23.4`**。克隆仓库后安装依赖并启动本机配置页：

```bash
npm ci
npm run config
```

在打开的浏览器页面中填写博客标题、站点地址与作者并保存（生成的 `src/config/site.settings.json` 已被 Git 忽略；未保存时回退读取 `src/config/site.defaults.json`），回到终端按 `Ctrl+C` 停止配置服务，然后启动开发服务器（也可跳过配置直接预览默认效果）：

```bash
npm run dev -- --background
```

将本地图片放入 `public/` 后，可在配置页通过「选择站内图片」直接选取；在 `content/posts/` 下新增 `.md` 文章、在 `content/pages/` 下新增 `.md` 独立页面即可开始写作（构建前可用 `npm run format:posts` 自动补写永久 `articleId`）。

### 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run config` | 启动本机配置页（支持 `-- --no-open`、`-- --port <端口>`；macOS 也可双击 [配置博客.command](配置博客.command)） |
| `npm run format:posts` | 为待发布的 Markdown 文章补写永久 `articleId`，加 `-- --check` 仅校验 |
| `npm run dev -- --background` | 后台启动开发服务器；用 `npm run astro -- dev status` / `logs` / `stop` 管理 |
| `npm run check` | 运行 Astro 与 TypeScript 类型检查 |
| `npm test` | 运行单元测试与构建产物校验 |
| `npm run build` | 按当前内容源构建到 `dist/`（本地 Markdown 构建会补写缺失的 `articleId`） |
| `npm run preview` | 本地预览最近一次构建产物（Markdown 走 Astro，WordPress 走本地 Wrangler） |
| `npm run deploy:plan` | 输出当前内容源对应的部署平台与本地检查命令 |
| `npm run deploy:pages:check` | 仅在本地执行 Markdown 静态构建与产物完整性校验 |
| `npm run deploy:pages` | 上传 Markdown 静态产物到 Cloudflare Pages |
| `npm run deploy:check` | 仅在本地执行 WordPress Worker 构建、配置校验与 Wrangler `--dry-run` 试跑 |
| `npm run deploy` | 构建并发布 WordPress 动态站到 Cloudflare Workers |

---

## 文档与 GitHub Pages

在仓库 **Settings → Pages → Source** 选择 **GitHub Actions**，然后推送到 `main` 或手动运行 [Deploy Docs to GitHub Pages](.github/workflows/pages.yml)。工作流从 GitHub 读取公开地址，自动适配 `https://<用户名>.github.io/<仓库名>/` 和自定义域名，文档与主题共用同一套源码。

[文档构建脚本](scripts/prepare-docs.mjs) 在 CI 中从 `content/posts/` 选取以下五篇指南，生成文档导航。普通博客仍使用自己的内容目录和配置。其他平台部署到子目录时，可将 `site.url` 或构建环境变量 `SITE_URL` 设为包含目录的完整公开地址，详见[部署指南](content/posts/docs-build-and-deploy.md)。

- [快速开始与站点配置指南](content/posts/docs-getting-started-and-config.md) — 本机配置页、配置文件优先级、环境变量与 RSS/站点地图
- [外观主题、布局与阅读体验配置](content/posts/docs-appearance-and-reading.md) — 横幅渐变与背景、动画、导航、搜索、灯箱、懒加载占位、代码块配色与逐篇覆盖。另见[配置占位符](content/posts/docs-appearance-and-reading.md#配置占位符)，包括横幅必应每日一图 `--bing--`、左栏一言 `--hitokoto--`、过时提醒与文末附言
- [内容管理指南：本地 Markdown 与 WordPress 对接](content/posts/docs-content-and-wordpress.md) — Frontmatter 规范、永久 `articleId`、短代码、友链与 WordPress REST 回源
- [构建与部署指南：Cloudflare、Vercel 与 GitHub Pages](content/posts/docs-build-and-deploy.md) — GitHub Pages、Cloudflare Pages、Vercel 与 Cloudflare Workers（含 VPC Service）
- [Argon 短代码完整排版指南](content/posts/argon-shortcodes-guide.md) — 全部短代码语法、参数说明与交互效果演示

---

## 目录结构与 Agent 支持

```text
├── .agents/skills/        # 内置 Agent Skills（配置、Cloudflare Pages/Workers 与静态托管）
├── .github/workflows/     # GitHub Actions 工作流（GitHub Pages 文档站点部署）
├── content/               # 默认本地 Markdown 文档与示例文章（posts/）
├── integrations/          # Astro 构建集成（永久 ID 补写、Pagefind 索引、构建产物校验）
├── public/                # 原样复制的静态资源、加载占位动画（public-loaders/）与 _headers
├── scripts/               # 本机配置服务（config/）、Cloudflare 部署（cloudflare.mjs, pages.mjs）与文章格式化
├── src/                   # 主题源码（components/、config/、content-sources/、pages/、scripts/、styles/ 等）
└── tests/                 # Node 原生单元测试与集成校验
```

仓库内提供了面向 AI 编程助手的开发指南（[AGENTS.md](AGENTS.md)）与内置技能（位于 `.agents/skills/`）：

- [`configure-blog`](.agents/skills/configure-blog/SKILL.md)：通过本机配置页修改站点设置并核对页面效果。
- [`deploy-cloudflare`](.agents/skills/deploy-cloudflare/SKILL.md)：按当前内容源选择部署平台或对比静态托管方案。
- [`deploy-cloudflare-pages`](.agents/skills/deploy-cloudflare-pages/SKILL.md) / [`deploy-cloudflare-workers`](.agents/skills/deploy-cloudflare-workers/SKILL.md)：分别用于 Markdown 静态站（Cloudflare Pages）和 WordPress 动态站（Cloudflare Workers）的检查、预览与发布。

---

## 开源协议与致谢

本项目基于 **GPL-3.0** 协议开源，详见 [LICENSE](./LICENSE)。

- [solstice23/argon-theme](https://github.com/solstice23/argon-theme) — 设计与交互灵感（GPL-3.0）
- [Astro](https://astro.build/) / [Tailwind CSS](https://tailwindcss.com/) — 核心框架与样式引擎
- [Pagefind](https://pagefind.app/) / [Shiki](https://shiki.style/) / [KaTeX](https://katex.org/) — 全文检索、代码高亮与数学公式排版
- [Zod](https://zod.dev/) / [Iconify](https://iconify.design/) / [@simonwep/pickr](https://github.com/simonwep/pickr) — 配置校验、矢量图标与选色器组件
