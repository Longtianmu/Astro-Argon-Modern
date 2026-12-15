# Astro Argon Modern

基于 [Astro](https://astro.build/) 和 [Tailwind CSS v4](https://tailwindcss.com/) 构建的博客主题，外观与交互参考自 [Argon](https://github.com/solstice23/argon-theme)。

## 特性

- **两种内容源**：既可以读取本地 Markdown 构建纯静态站点（可部署到 Cloudflare Pages、Vercel、GitHub Pages），也可以接入 WordPress REST API 部署到 Cloudflare Workers 动态渲染，WordPress 源站无需安装 Argon 主题。
- **还原 Argon 体验**：延续 Argon 的视觉风格和无刷新切页，支持单栏/双栏/三栏与瀑布流布局，以及日间、夜间和 AMOLED 纯黑模式。
- **本机可视化配置**：运行 `npm run config` 即可在浏览器里完成站点信息、菜单、侧栏、横幅和代码高亮等设置，并能实时预览布局效果，不用手改配置文件。
- **写作与阅读支持**：两种内容源共用 [Argon 短代码与本站扩展](content/posts/argon-shortcodes-guide.md)，支持 KaTeX 数学公式、Shiki 代码高亮、文章目录跟随、图片灯箱以及单篇文章的独立显示设置。
- **搜索、订阅与多语言**：两种内容源共用 JSON 全文搜索索引，并提供 RSS、Atom、站点地图和 `robots.txt`，界面支持简繁中文、英语与俄语。

---

## 快速开始

需要 **Node.js ≥ `22.23.4`**。克隆仓库后安装依赖并启动本机配置页：

```bash
npm ci
npm run config
```

在浏览器中填写博客标题、站点地址与作者并保存。新站默认只把改动写入 `src/config/site.settings.json`，未设置的字段继承[仓库默认值](src/config/site.defaults.json)。也可以在「站点信息 → 配置文件」选择保存完整配置，或[直接编写局部配置](content/posts/docs-getting-started-and-config.md#配置文件与环境变量)。个人文件已被 Git 忽略。

升级后可沿用旧配置。构建日志和配置页会提示哪些字段已被忽略，确认后可直接保存以清理旧字段。

回到终端按 `Ctrl+C` 停止配置服务，运行以下命令启动开发服务器。跳过配置也可以直接预览默认效果。

```bash
npm run dev -- --background
```

将本地图片放入 `public/` 后，可在配置页直接选取站内图片；在 `content/posts/` 下新增 `.md` 文章、在 `content/pages/` 下新增 `.md` 独立页面即可开始写作。新文章缺少永久 `articleId` 时，请在检查或构建前运行 `npm run format:posts` 并提交生成的 ID。

### 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run config` | 启动本机配置页（支持 `-- --no-open`、`-- --port <端口>`；macOS 也可双击 [配置博客.command](配置博客.command)） |
| `npm run format` 或 `npm run format:posts` | 为待发布的 Markdown 文章补写永久 `articleId`，加 `-- --check` 仅校验 |
| `npm run dev -- --background` | 后台启动开发服务器；用 `npm run astro -- dev status` / `logs` / `stop` 管理 |
| `npm run check` | 检查 Astro 与 TypeScript，在 Markdown 模式下同时校验文章永久 ID，不改写文章 |
| `npm test` | 运行所有单元与集成测试，含配置服务 HTTP 测试 |
| `npm run test:unit` | 无需监听端口的测试，含配置校验和构建产物校验 |
| `npm run test:http` | 仅运行本机配置服务集成测试，临时监听 `127.0.0.1` |
| `npm run build` | 先校验文章与 Astro、TypeScript 类型，发现错误即停止。通过后构建到 `dist/`，不改写文章 |
| `npm run preview` | 本地预览最近一次构建产物（Markdown 使用 Astro 预览，WordPress 使用本地 Wrangler） |
| `npm run deploy:plan` | 输出当前内容源对应的部署平台与本地检查命令 |
| `npm run deploy:pages:check` | 仅在本地执行 Markdown 静态构建与产物完整性校验 |
| `npm run deploy:pages` | 上传 Markdown 静态产物到 Cloudflare Pages |
| `npm run deploy:check` | 仅在本地执行 WordPress Worker 构建、配置校验与 Wrangler `--dry-run` 试跑 |
| `npm run deploy` | 构建并发布 WordPress 动态站到 Cloudflare Workers |

---

## 文档

本项目的在线演示与使用文档托管在 [GitHub Pages](https://longtianmu.github.io/Astro-Argon-Modern/)，源文件位于 `content/posts/` 目录下：

- [快速开始与站点配置指南](content/posts/docs-getting-started-and-config.md) — 本机配置页、配置文件优先级、环境变量与 RSS / 站点地图
- [外观主题、布局与阅读体验配置](content/posts/docs-appearance-and-reading.md) — 布局、横幅、配色、搜索、灯箱、代码块、配置占位符与逐篇覆盖
- [内容管理指南：本地 Markdown 与 WordPress 对接](content/posts/docs-content-and-wordpress.md) — Frontmatter 规范、永久 `articleId`、短代码与 WordPress REST 回源
- [构建与部署指南：Cloudflare、Vercel 与 GitHub Pages](content/posts/docs-build-and-deploy.md) — GitHub Pages、Cloudflare Pages、Vercel 与 Cloudflare Workers 部署流程
- [Argon 短代码完整排版指南](content/posts/argon-shortcodes-guide.md) — 全部短代码语法、参数说明与交互效果演示

---

## 目录结构与 Agent 支持

```text
├── .agents/skills/        # 内置 Agent Skills（配置、Cloudflare Pages/Workers 与静态托管）
├── .github/workflows/     # GitHub Actions 工作流
├── content/               # 本地 Markdown 文章（posts/）与独立页面（pages/），含项目文档
├── integrations/          # Astro 构建集成（永久 ID 校验、Markdown 渲染、构建产物校验）
├── public/                # 原样复制的静态资源、加载占位动画（public-loaders/）与 _headers
├── scripts/               # 本机配置服务（config/）、Cloudflare 部署（cloudflare.mjs）与文章格式化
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
- [Shiki](https://shiki.style/) / [KaTeX](https://katex.org/) — 代码高亮与数学公式排版
- [Zod](https://zod.dev/) / [Iconify](https://iconify.design/) / [@simonwep/pickr](https://github.com/simonwep/pickr) — 配置校验、矢量图标与选色器组件
