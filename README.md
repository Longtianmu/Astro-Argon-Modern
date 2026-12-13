# Astro Argon Modern

基于 [Astro](https://astro.build/) 和 [Tailwind CSS](https://tailwindcss.com/) 构建的博客主题，外观与交互参考自 [Argon](https://github.com/solstice23/argon-theme)。支持 **Markdown 静态构建**（可部署到 Cloudflare Pages、Vercel、GitHub Pages）和 **WordPress 动态渲染**（部署到 Cloudflare Workers）两种模式。

## 特性

- **多种布局与主题**：支持单栏、双栏、反向双栏和三栏布局；内置亮色、暗色和 AMOLED 纯黑模式，可自定义主题色、圆角、毛玻璃与背景图。
- **双内容源**：默认读取本地 Markdown 生成静态站点并集成 Pagefind 全文搜索；也可接入 WordPress REST API 动态渲染。
- **写作支持**：内置 KaTeX 数学公式、Shiki 亮暗双主题代码高亮、Argon 常用短代码，以及字数与阅读时长统计。
- **轻量交互**：支持视图过渡动画、顶部进度条、目录滚动高亮、图片灯箱和横幅打字机动画，矢量图标在构建时按需内联。

### 与原版 Argon 的差异

本项目定位为轻量化复刻，当前聚焦于文章阅读、排版与基础检索。相比原版 WordPress Argon 主题：

- **暂不支持**：评论与留言板、说说、密码保护文章、阅读量统计、分享与赞赏、文章过时提醒、相似文章推荐、多语言界面、瀑布流布局、定时切换夜间模式，以及单篇文章的独立外观覆盖。
- **简化实现**：友链支持手写短代码和 WordPress 已渲染的 Argon 卡片；归档按年展示时间轴（不按月细分）；搜索仅支持全站关键词检索（不按分类或内容类型筛选）。

---

## 快速开始

需要 **Node.js ≥ `22.23.4`**。克隆仓库后安装依赖并启动本机配置页：

```bash
npm ci
npm run config
```

在打开的浏览器页面中填写博客标题、站点地址和作者并保存，回到终端按 `Ctrl+C` 停止配置服务，然后启动开发服务器（也可以跳过配置直接预览默认效果）：

```bash
npm run dev -- --background
```

### 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run config` | 启动本机配置页（macOS 也可双击 [配置博客.command](配置博客.command)） |
| `npm run format:posts` | 为待发布的 Markdown 文章补写永久 ID，加 `-- --check` 只校验 |
| `npm run dev -- --background` | 后台启动开发服务器（停止用 `npm run astro -- dev stop`） |
| `npm run check` | 运行 Astro 与 TypeScript 类型检查 |
| `npm test` | 运行单元测试与构建产物检查 |
| `npm run build` | 按当前内容源构建到 `dist/` |
| `npm run preview` | 本地预览最近一次构建的产物 |

---

## 站点配置

### 本机配置页

运行 `npm run config` 会启动只监听 `127.0.0.1` 的本机配置页，可调整站点信息、主题外观、布局横幅、文章阅读、导航菜单和侧栏页脚。

- 首次打开读取[仓库默认配置](src/config/site.defaults.json)，保存后生成被 Git 忽略的 `src/config/site.settings.json`。
- 配置页内的「预览」仅用于示意布局与配色；实际页面效果请运行 `npm run dev` 或 `npm run preview` 查看。

### 配置文件

| 文件 | 说明 |
| --- | --- |
| [src/config/site.defaults.json](src/config/site.defaults.json) | 随仓库发布的默认配置 |
| `src/config/site.settings.json` | 本机个人配置，由配置页生成，已被 Git 忽略 |
| `.env`（参考 [.env.example](.env.example)） | 内容源覆盖、WordPress 源站地址与认证凭据 |
| [wrangler.jsonc](wrangler.jsonc) | Cloudflare Worker 名称与运行时配置 |

> 环境变量中的 `CONTENT_SOURCE` 和 `WP_CACHE_TTL` 会覆盖配置页里的对应设置（读取优先级：进程环境变量 > `.env` > 站点配置，默认 `markdown`）。

---

## 内容管理

### 1. 本地 Markdown

- **文章**：默认存放在 `content/posts/`，Frontmatter 字段定义见 [src/content.config.ts](src/content.config.ts)。
- **独立页面**：存放在 `content/pages/`，顶层文件（如 `about.md`）直接映射为 `/about`，子目录页面及与 `archives`、`search` 重名的页面映射至 `/pages/...`。独立页面不计入文章统计与归档。
- **草稿**：文章和独立页面均可设置 `draft: true`，仅在 `npm run dev` 时可见。构建时文章目录必须存在，可以为空。

```markdown
---
title: 文章标题
publishedAt: 2026-12-12 00:00:00
updatedAt: 2026-12-12 12:00:00 # 可选
excerpt: 自定义摘要               # 可选，留空则自动截取正文
cover: /covers/argon-gradient.svg # 可选，相对路径 (./ 或 ../) 会自动优化
categories:
  - Astro 实践
tags:
  - Astro
pinned: false                     # 可选，设为 true 时置顶
---
```

默认以文件名作为文章 slug，也可通过 `slug` 字段手动指定。

#### 文章永久 ID

新文章可省略 `articleId`。本地首次构建 Markdown 站点时，[文章 formatter](integrations/format-posts.ts) 会把 `articleId: md/<UUID>` 写回文章开头的 Frontmatter。它只补全缺失的字段，跳过 `draft: true` 的草稿和独立页面。开发预览和类型检查不会修改文章。

- **Git 自动发布**时，在提交前运行 `npm run format:posts`，将生成的 ID 随文章一起提交。CI 只校验，缺少 ID 会停止构建，避免临时环境每次生成不同的 ID。
- **改名、移动文件、调整分类和日期**时保留原 ID。复制文章写新篇时删掉副本的 `articleId` 和 `wordpress_id`。重复或冲突的 ID 会触发报错。
- **从 WordPress 迁移**时保留原编号。例如 WordPress 文章 42 的永久 ID 为 `wp/42`，Markdown 可直接写 `articleId: wp/42`，也可以保留 `wordpress_id: 42` 让 formatter 自动补写。此约定以单个 WordPress 站点为范围。

两种内容源都提供 `post.articleId`。本地菜单的 `post` 字段可填写永久 ID，文章改址后菜单会自动指向当前地址。文章详情的 `data-article-id` 和 `search-index.json` 也使用同一个值。原有的 `post.id` 继续用于读取 Markdown 文件或请求 WordPress 正文，文章网址规则保持不变。

#### 友链与常用短代码

单张卡片用 `[friend]`，多张卡片用 `[friendlinks]`。每行按 `link|网址|站名|简介|头像` 填写，可在头像后继续添加成对的图标和链接，例如 `|fa-github|https://github.com/withastro`。没有头像时保留空字段即可。

```markdown
[friend name="Astro" url="https://astro.build" desc="网站开发框架" avatar="/favicon.svg" /]

[friendlinks style="1"]
category|开发工具
link|https://astro.build|Astro|网站开发框架|/favicon.svg|fa-github|https://github.com/withastro
link|https://pagefind.app|Pagefind|静态搜索
[/friendlinks]
```

`style` 可选 `1`（侧边圆弧头像）、`1-square`（侧边方图）、`2`（顶部封面）和 `2-big`（大封面）。单张默认用 `1`。成组的 `[friendlinks]` 和 `[sfriendlinks]` 不指定样式时沿用紧凑网格，整张卡片链接到主站，不显示附加图标。

时间轴见[项目里程碑示例](content/posts/project-roadmap-and-links.md)。徽章、任务和进度条分别用 `[label color="green"]已发布[/label]`、`[checkbox checked="true"]完成[/checkbox]` 和 `[progressbar progress="60" color="#2480ab"]进度[/progressbar]`。选项卡 `[tabs]`、`[tab]` 和阅读时间开关见[短代码指南](content/posts/argon-shortcodes-guide.md)。

### 2. 对接 WordPress

源站无需安装 Argon 主题：Astro 会读取 REST 返回的 `content.rendered`，清洗 HTML 后识别已有的 Argon 区块并展开文本短代码，同时兼容普通 Gutenberg 内容（第三方插件脚本与任意内联样式不会加载）。

列表、详情页描述与搜索索引优先使用源站的 `excerpt.rendered`（转为纯文本并保留省略标记）；若摘要为空或包含剧透内容，则自动从可见正文截取。

动态短代码 `[friendlinks sort="rand"/]` 需要源站先展开输出；若源站未渲染，请改用上面的成对短代码写法。

Worker 只读取**已公开且未加密**的文章、独立页面、分类、标签、导航菜单和媒体文件。参考 [.env.example](.env.example) 在 `.env` 中配置源站地址即可（若希望在配置页切换内容源，可省略第一行的 `CONTENT_SOURCE`）：

```dotenv
CONTENT_SOURCE=wordpress
WP_ORIGIN=https://example.invalid
```

| 环境变量 | 必填 | 说明 |
| --- | --- | --- |
| `WP_ORIGIN` | 是 | WordPress 源站地址（公网需使用 HTTPS，固定目标的 `VPC_SERVICE` 可使用 HTTP） |
| `WP_CACHE_TTL` | 否 | 元数据与路由缓存秒数（默认 `60`，`0` 为关闭） |
| `WP_PUBLIC_WINDOW` | 否 | 公开正文缓存秒数（默认 `0`，每次请求校验公开状态；设为 `30` 可减少回源） |
| `CF_ACCESS_CLIENT_ID` / `CF_ACCESS_CLIENT_SECRET` | 否 | 源站启用 Cloudflare Access 时成对填写 |
| `WP_USERNAME` / `WP_APP_PASSWORD` | 否 | REST 接口需要认证时成对填写 |
| `WP_MEDIA_SECRET` | 否 | 媒体代理签名密钥（未配 Access 时，`proxy` 模式或私网绑定下的 `auto` 模式必填） |

> 菜单读取（`wordpress.navigation`）默认优先抓取原站首页导航并在缺失时回退到本地菜单；媒体加载（`wordpress.media`）默认自动决定直连或走 `/wp-media/` 签名代理，均可在配置页调整。

---

## 构建与部署

运行 `npm run deploy:plan` 可查看当前内容源对应的部署平台与检查命令。使用 Git 自动部署时，如需沿用本机的站名、外观与内容目录，请在构建前将个人配置写入 `src/config/site.settings.json`（缺少该文件时使用仓库默认配置）。

### Markdown 静态站 → Cloudflare Pages

先在本地检查并预览：

```bash
CONTENT_SOURCE=markdown npm run check
CONTENT_SOURCE=markdown npm run deploy:pages:check
npm run preview
```

- **Git 自动部署**：在 Cloudflare Pages 中连接仓库，设置环境变量 `CONTENT_SOURCE=markdown`，构建命令为 `npm run build`，输出目录为 `dist`。
- **命令行直接上传**：确认 `npx wrangler whoami` 已登录并导出 `CLOUDFLARE_ACCOUNT_ID`（CI 中还需提供 `CLOUDFLARE_API_TOKEN`）：

```bash
# 首次创建项目并发布预览
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name my-blog --branch preview \
  --create --production-branch main

# 已有项目发布预览
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name my-blog --branch preview

# 发布到生产环境
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name my-blog --branch main --production
```

### Markdown 静态站 → Vercel / GitHub Pages

在构建环境设置 `CONTENT_SOURCE=markdown`，构建命令为 `npm run build`，输出目录为 `dist`（Pagefind 索引已集成在构建流程中）：

- **Vercel**：框架选择 Astro，纯静态模式无需安装 Vercel 适配器。
- **GitHub Pages**：通过 GitHub Actions 发布 `dist/`。若部署在 `/仓库名/` 子路径下，目前导航、搜索和媒体链接仍按根路径拼接，详见[子路径说明](.agents/skills/deploy-cloudflare/references/static-hosts.md)。

### WordPress 动态站 → Cloudflare Workers

在 [wrangler.jsonc](wrangler.jsonc) 中确认 Worker 名称，配置好 `WP_ORIGIN` 与所需凭据后先执行类型检查与试跑：

```bash
CONTENT_SOURCE=wordpress npm run check
CONTENT_SOURCE=wordpress npm run deploy:check
```

确认无误后发布到 Workers（无真实凭据时可用 `WP_ORIGIN=https://example.invalid` 仅测试打包）：

```bash
CONTENT_SOURCE=wordpress npm run deploy
```

> 使用 Cloudflare Workers Builds 自动发布时，生产构建命令留空，部署命令填 `CONTENT_SOURCE=wordpress npm run deploy`。

#### 内网源站（VPC Service）

若源站通过 [Workers VPC Service](https://developers.cloudflare.com/workers-vpc/configuration/vpc-services/) 接入，在构建使用的 `wrangler.jsonc` 中添加 `vpc_services`（绑定名用 `VPC_SERVICE`，填入 `service_id`），保留 Astro 自动生成的入口（旧绑定 `WP_VPC` 仍支持 HTTPS，不要同时配置两个绑定）。

- 若隧道连接的是 HTTP 源站，可在 `WP_ORIGIN` 中填写 WordPress 使用的主机名（如 `http://wordpress.example.com`），实际 IP 和端口由 VPC Service 决定；主机名中不要带非标准内网端口，以免触发 WordPress 重定向导致菜单缺失。
- 建议使用独立的 `WP_MEDIA_SECRET` 对媒体代理签名，避免把公网入口的 Access 凭据传给内网服务。
- 本机测试真实 VPC 时，可在绑定上加上 `"remote": true`，构建后通过 `npx wrangler dev --config dist/server/wrangler.json --env-file /path/to/test.env --ip 127.0.0.1` 启动（`npm run preview` 默认关闭远程绑定）。

---

## Agent 支持

仓库内提供了面向编程 Agent 的开发指南（[AGENTS.md](AGENTS.md)）与内置 Skill（位于 `.agents/skills/`），可在支持 Skill 的 Agent 中直接调用：

- [`$configure-blog`](.agents/skills/configure-blog/SKILL.md)：通过本机配置页修改站点设置并核对效果。
- [`$deploy-cloudflare`](.agents/skills/deploy-cloudflare/SKILL.md)：按当前内容源选择部署平台或对比静态托管方案。
- [`$deploy-cloudflare-pages`](.agents/skills/deploy-cloudflare-pages/SKILL.md) / [`$deploy-cloudflare-workers`](.agents/skills/deploy-cloudflare-workers/SKILL.md)：分别用于 Markdown 静态站（Pages）和 WordPress 动态站（Workers）的检查、预览与发布。

---

## 开源协议与致谢

本项目基于 **GPL-3.0** 协议开源，详见 [LICENSE](./LICENSE)。

- [solstice23/argon-theme](https://github.com/solstice23/argon-theme) — 设计与交互灵感（GPL-3.0）
- [Astro](https://astro.build/) / [Tailwind CSS](https://tailwindcss.com/) — 核心框架与样式引擎
- [Pagefind](https://pagefind.app/) / [Shiki](https://shiki.style/) / [KaTeX](https://katex.org/) — 全文检索、代码高亮与数学公式排版
- [Zod](https://zod.dev/) / [Iconify](https://iconify.design/) / [Typed.js](https://github.com/mattboldt/typed.js) / [@simonwep/pickr](https://github.com/simonwep/pickr) — 配置校验、矢量图标与交互组件
