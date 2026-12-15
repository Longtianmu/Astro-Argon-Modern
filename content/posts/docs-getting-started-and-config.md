---
articleId: md/c0a935ce-02cc-4332-b518-729403a7485e
title: "快速开始与站点配置指南"
publishedAt: 2026-12-14 00:00:00
updatedAt: 2026-12-14 00:00:00
excerpt: "介绍 Astro Argon Modern 的环境要求、本地配置页（npm run config）、配置文件优先级以及 RSS、Atom、站点地图与 robots.txt 的生成规则。"
categories:
  - "主题文档"
tags:
  - "快速开始"
  - "站点配置"
  - "RSS"
pinned: true
---

Astro Argon Modern 是基于 [Astro](https://astro.build/) 和 [Tailwind CSS v4](https://tailwindcss.com/) 构建的博客主题，外观与交互参考自 [Argon](https://github.com/solstice23/argon-theme)。支持 **Markdown 静态构建**与 **WordPress 动态渲染**两种模式。

## 环境要求与快速启动

需要 **Node.js ≥ `22.23.4`**。克隆仓库后安装依赖并启动本机配置页：

```bash
npm ci
npm run config
```

在打开的浏览器页面中填写博客标题、站点地址与作者并保存，回到终端按 `Ctrl+C` 停止配置服务，然后启动开发服务器（也可跳过配置直接预览默认效果）：

```bash
npm run dev -- --background
```

### 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run config` | 启动本机配置页（支持 `-- --no-open`、`-- --port <端口>`；macOS 也可双击 `配置博客.command`） |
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

## 本机配置页

运行 `npm run config` 会启动只监听 `127.0.0.1` 的本机配置页，包含六个分类：**站点信息**、**主题外观**、**布局与横幅**、**文章与阅读**、**导航菜单**、**侧栏与页脚**。

- 首次打开读取仓库默认配置，保存后才生成个人配置文件。保存时会检查个人文件与默认文件的版本，防止旧标签页覆盖新设置。
- 横幅背景图、日夜背景图、顶栏标志、头像与赞赏收款码均支持点击「选择站内图片」从 `public/` 目录选取（自动排除 `public-loaders/`、隐藏文件与符号链接）；外链图片需先点击「预览外链」才会加载预览。
- 横幅背景图填写 `--bing--` 可显示必应每日一图，左栏副标题填写 `--hitokoto--` 可显示一言。各字段的填写位置、示例及过时提醒、文末附言的变量见[配置占位符](./docs-appearance-and-reading.md#配置占位符)。
- 配置页顶栏「预览」可查看布局、横幅、渐变、背景图、顶栏毛玻璃与配色组合；实际文章、菜单与高级 HTML/脚本效果请运行 `npm run dev` 或 `npm run preview` 查看。修改 `contentSource`、`posts.math`、`posts.codeHighlight`、`posts.codeStyle`、`posts.codePalettes`、`posts.codeThemeMode` 或 `posts.codeWrap` 等构建期选项后，需重启开发服务。

---

## 配置文件与环境变量

| 文件 | 说明 |
| --- | --- |
| `src/config/site.defaults.json` | 随仓库发布的默认配置 |
| `src/config/site.settings.json` | 本机个人配置，可手写或由配置页生成，已被 Git 忽略 |
| `.env`（参考 `.env.example`） | 公开地址覆盖 `SITE_URL`、内容源覆盖、WordPress 源站地址与认证凭据 |
| `wrangler.jsonc` | Cloudflare Worker 名称、兼容性与运行时绑定配置 |

### 只写需要修改的设置

个人文件可以只写几个字段。下面的示例会修改站名、作者、主题色和中文阅读速度，关闭分享，并清空左侧菜单。作者头像、其他阅读速度和顶栏菜单仍沿用仓库默认值。

```json
{
  "site": { "title": "山间笔记", "author": { "name": "小林" } },
  "theme": { "primaryColor": "#286663" },
  "posts": { "readingSpeed": { "han": 420 }, "showShare": false },
  "leftbar": { "menus": [] }
}
```

对象逐层合并，菜单、色板、分享渠道等数组整体替换。允许为空的列表可用 `[]` 清空。合法的 `false`、`0` 和 `""` 都会生效。删除某个字段即可重新继承该项默认值，空对象 `{}` 表示全部继承。

「站点信息 → 配置文件 → 保存方式」提供两种选择，切换后点击「保存配置」即可转换现有文件。

- **仅保存差异**是新站的默认方式。与仓库默认值相同的字段会从个人文件移除，以后随默认值更新。
- **保存完整配置**会写入当前表单的全部设置。旧版完整文件默认沿用这种方式，适合固定当前取值。

**版本升级时可以直接沿用旧文件。** 构建日志和配置页会列出未识别的字段及其路径，忽略这些字段后继续运行。旧版 `theme.smoothScroll` 的 `ease` 和 `pulse` 会按 `native` 读取并提示。读取不会改写文件。

手写时拼错的字段名同样会触发警告。请先核对拼写，需要保留的设置应在文件中更正并刷新配置页。确认只剩废弃字段后，可直接点击「保存配置」清理。无效 JSON、现有字段的错误取值或互相冲突的选项仍需修正，避免按错误设置部署。

### 环境变量优先级

内容源依次采用**进程环境变量 `CONTENT_SOURCE`、Vite 环境文件、个人配置、仓库默认值**（默认 `markdown`）。若需通过配置页切换内容源，请移除环境变量中的 `CONTENT_SOURCE`（切勿设为空字符串）。配置页与 `astro dev` 读取 `development` 环境，构建与部署脚本读取 `production` 环境，可通过 `npm run deploy:plan` 核对生产构建的实际内容源。环境变量覆盖不会写入个人文件。

WordPress 开发服务会优先从 `.dev.vars.<环境名>` 或 `.dev.vars` 读取源站连接配置；存在该文件时请将相关变量集中放在其中，否则沿用 Vite 环境变量。`WP_CACHE_TTL` 会覆盖配置页保存的缓存时长。

---

## 订阅与站点地图

将「站点地址」设为读者访问的完整公开网址（`site.url`），也可通过环境变量 `SITE_URL` 覆盖。下表中的路径相对于部署目录，例如站点地址为 `https://example.com/blog/` 时，订阅地址为 `https://example.com/blog/rss.xml`。Markdown 模式在构建时生成静态文件，WordPress 模式由 Worker 按请求生成。请勿在 `public/` 下放置同名文件。

| 地址 | 内容 |
| --- | --- |
| `/rss.xml`、`/atom.xml` | 按发布时间倒序输出最近 20 篇公开文章的标题、作者、分类、标签、摘要与原文链接（置顶文章同样按发布时间参与排序）。页脚提供 RSS 与 Atom 链接，页面头部包含自动发现标记。 |
| `/sitemap.xml` | 收录首页、公开文章、独立页、归档、分类、标签与分页，跳过搜索、404 与重定向别名；文章与独立页有时间信息时优先使用更新日期。 |
| `/robots.txt` | 声明站点地图的完整网址。 |

保留站点公开地址和文章 `articleId` 时，即使更改路径别名（`slug`）、调整分类或从 WordPress 迁移到 Markdown，阅读器仍能按同一标识识别文章。仅收录已公开的正式文章。WordPress 模式默认每次请求核对公开状态，开启 `WP_PUBLIC_WINDOW` 后撤稿和设密会受缓存窗口影响。

更多主题能力与配置可继续阅读：

- [外观主题、布局与阅读体验配置](./docs-appearance-and-reading.md) — 多栏布局、横幅、亮暗与 AMOLED 模式、搜索、灯箱、代码块与逐篇设置
- [内容管理指南：本地 Markdown 与 WordPress 对接](./docs-content-and-wordpress.md) — Frontmatter 规范、永久 `articleId`、短代码速览与 WordPress 回源
- [Argon 短代码完整排版指南](./argon-shortcodes-guide.md) — 全部短代码语法、参数说明与交互效果演示
- [构建与部署指南：Cloudflare、Vercel 与 GitHub Pages](./docs-build-and-deploy.md) — 静态托管与 Cloudflare Workers 动态部署流程
