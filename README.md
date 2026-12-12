# Astro Argon Modern

基于 [Astro](https://astro.build/) 与 [Tailwind CSS](https://tailwindcss.com/) 构建的博客主题，外观与交互参考自 [Argon](https://github.com/solstice23/argon-theme)。支持 **Markdown 静态构建**（部署至 Cloudflare Pages）与 **WordPress 实时渲染**（部署至 Cloudflare Workers）两种内容源。

---

## 核心特性

- **灵活的外观与布局**：支持单栏、双栏、反向双栏及三栏布局，内置亮色、暗色与 AMOLED 纯黑模式（加载和切换无闪烁），支持自定义主题色、卡片圆角、毛玻璃与背景图。
- **两种内容源**：默认读取本地 Markdown 并生成纯静态站点，集成 Pagefind 全文检索；也可接入 WordPress REST API，在 Cloudflare Workers 上动态渲染。
- **增强写作体验**：支持 KaTeX 数学公式、Shiki 亮暗双主题代码块、Argon 常用短代码排版，以及自动字数与阅读时长统计。
- **轻量化阅读交互**：支持视图过渡动画、顶部加载进度条、实时滚动高亮目录、灯箱看图与顶部横幅打字机动画；图标在构建时按需内联到页面中。

---

## 快速上手

使用 **Node.js ≥ `22.23.4`**。首次检出后在仓库根目录按锁文件安装依赖，以下命令适用于 macOS 和 Linux。

```bash
npm ci
npm run config
```

在自动打开的[本机配置页](#本机配置页)里填写博客标题、站点地址和作者，点击「保存配置」。回到终端按 `Ctrl+C` 关闭配置页服务，再启动博客。想先看默认效果也可以跳过配置。

```bash
npm run dev -- --background
```

### 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run config` | 启动本机配置页并自动打开浏览器 |
| `npm run dev -- --background` | 后台启动开发服务器（停止使用 `npm run astro -- dev stop`） |
| `npm run check` | 运行 Astro 与 TypeScript 类型检查 |
| `npm test` | 运行单元与构建校验测试 |
| `npm run build` | 直接运行 `astro build`，按当前内容源构建并检查 `dist/` |
| `npm run deploy:plan` | 查看实际内容源、对应的 Cloudflare 平台和检查命令，不联网 |
| `npm run deploy:pages:check` | 本地构建并校验 Markdown 静态产物，不上传 |
| `npm run deploy:pages` | 指定项目和分支发布到 Pages，生产发布需加 `--production` |
| `npm run preview` | 本地预览最近一次构建产物 |
| `npm run deploy:check` | WordPress 模式构建并执行 Wrangler `--dry-run` 试跑 |
| `npm run deploy` | WordPress 模式重新构建并发布至 Cloudflare Workers |

---

## 站点配置

### 本机配置页

**配置页只保存本机设置。** 首次使用时读取[仓库默认配置](src/config/site.defaults.json)，首次保存会创建 Git 忽略的 `src/config/site.settings.json`。已有本机配置时，博客和配置页都优先使用这份完整配置。保存设置不会连接或回写 WordPress，也不会修改文章文件。

安装依赖后，随时可在仓库根目录运行 **`npm run config`**，macOS 也可双击 [配置博客.command](配置博客.command)。无需启动 Astro。配置服务只监听 `127.0.0.1`，端口默认自动分配。浏览器没有打开时，访问终端显示的地址。要固定端口并手动打开，可运行 `npm run config -- --no-open --port 62041`。

| 配置页分类 | 常用设置 |
| --- | --- |
| 站点信息 | 标题、Astro 站点地址、作者、时区。展开「内容源与开发」可切换内容来源、填写 Markdown 目录或设置媒体加载方式和缓存时长 |
| 主题外观 | 默认明暗模式、主题色、字体、卡片、背景图和访客可选的外观 |
| 布局与横幅 | 页面栏数、横幅标题、背景图、打字机轮播 |
| 文章与阅读 | 列表单双列、每页文章数、封面、摘要、阅读速度、目录层级和文末附言 |
| 导航菜单 | 本地顶栏与侧栏菜单、搜索入口、是否优先读取 WordPress 菜单 |
| 侧栏与页脚 | 社交链接、站点统计、页脚。选用三栏布局后可设置右侧公告、分类和近期文章 |

**保存和查看效果**

1. 点击「预览」可查看布局和配色效果；点击「保存配置」或按 `⌘/Ctrl + S` 保存，看到「已保存」后可以刷新页面确认已写入。如果其他窗口刚刚保存过配置，先复制本地还没保存的改动，刷新后再重新填上。
2. 保存设置不会改动 `.env`，也不会触发构建或发布。用完后按 `Ctrl+C` 关闭配置服务。首次保存或移走本机配置后，重启已运行的开发服务。
3. 运行 `npm run dev -- --background`，打开终端显示的博客地址查看首页和文章页。如果开发服务已经在后台运行，先用 `npm run astro -- dev stop` 停掉旧服务。要查看构建后的效果，先执行 `npm run build`，再执行 `npm run preview`。

**找不到选项或保存后没变化？**

- 切换布局、内容源或关闭某项功能时，不展示的相关选项会自动收起，但原设置仍会保留。如果开发环境里已经指定了 `CONTENT_SOURCE` 或 `WP_CACHE_TTL`，对应的默认值控件会隐藏。WordPress 源站地址和凭据请按[对接说明](#2-对接-wordpress)配置。
- 浏览器窗口宽度达到 1101 px 才会显示三栏，达到 768 px 才会显示双列文章。建议用新的隐私窗口检查默认外观。如果用过开发页左下角的「测试切换」，点击「清除预览覆盖」即可恢复访客偏好。
- Markdown 文章列表为空时，检查「站点信息 → 内容源与开发」里的目录里是否真的有文章。菜单引用的文章、分类和标签会在博客读取内容时校验。
- WordPress 模式默认优先读取源站菜单，顶栏和侧栏缺失时分别回退到本地菜单。如果把「导航菜单 → 菜单来源」设为「只使用本地菜单」，顶栏和侧栏会一并切回本地配置。菜单里匹配不到的文章、分类和标签会自动跳过。

支持仓库 Skill 的 Agent 可以使用 [`$configure-blog`](.agents/skills/configure-blog/SKILL.md)。例如，发送 `$configure-blog 把文章列表改为双列，每页 6 篇，保存后在本机核对首页。`

### 配置文件

| 文件 | 用途 |
| --- | --- |
| [src/config/site.defaults.json](src/config/site.defaults.json) | 随仓库发布的通用配置，保留示例网址和本地头像 |
| `src/config/site.settings.json` | 个人站点设置，由配置页保存。Git 忽略此文件及其临时文件 |
| [tests/fixtures/config.mjs](tests/fixtures/config.mjs) | 测试共用的模拟源站、账号与凭据。运行测试无需填写真实值 |
| `.env`（参考 [.env.example](.env.example)） | 内容源覆盖、WordPress 源站地址与认证凭据 |
| [wrangler.jsonc](wrangler.jsonc) | Cloudflare Worker 名称与运行时兼容性配置 |

> **配置页显示开发环境，发布前请核对生产环境。** `npm run deploy:plan` 优先读取当前进程的 `CONTENT_SOURCE`，再依次查找 `.env.production.local`、`.env.production`、`.env.local`、`.env`，最后使用站点配置的 `contentSource`（默认 `markdown`）。写在命令前的临时变量只对该次命令有效。[Vite 环境文件说明](https://vite.dev/guide/env-and-mode)

### 基本规则

- **站点地址**：填写访客访问 Astro 博客的网址；WordPress 源站地址由 `WP_ORIGIN` 单独指定。
- **字段相互独立**：修改博客标题不会改动作者名称、导航文字或横幅标题；修改站点描述也不会影响公告内容。
- **导航菜单**：顶栏 `navbar.menus` 与侧栏 `leftbar.menus` 共用同一格式，支持通过 `children` 嵌套分组。末级菜单项从 `href`、`post`、`category`、`tag` 中任选其一；文章重名时填写 Markdown 相对路径（不含 `.md`）或 WordPress 数字 ID 字符串。

---

## 内容管理

### 1. 本地 Markdown

- **文章目录**：默认位于 `content/posts/`，Frontmatter 字段定义见 [src/content.config.ts](src/content.config.ts)。
- **独立页面**：位于 `content/pages/`，顶层文件（如 `about.md`）直接映射为 `/about`；子目录页面及与 `archives`、`search` 重名的页面映射至 `/pages/...`。独立页面不计入文章统计与归档。

```markdown
---
title: 文章标题
publishedAt: 2026-12-12 00:00:00
updatedAt: 2026-12-12 12:00:00 # 可选
excerpt: 自定义摘要               # 可选，留空则自动截取正文
cover: /covers/argon-gradient.svg # 可选，相对路径 (./ 或 ../) 会自动压缩优化
categories:
  - Astro 实践
tags:
  - Astro
pinned: false                     # 可选，设为 true 时置顶
---
```

> 默认使用文件名作为文章 Slug；含 `#`、`?`、`%` 等字符时会自动规范化（如 `C# 笔记.md` → `c-sharp-笔记`），也可通过 `slug` 手动指定。

### 2. 对接 WordPress

Worker 仅读取**已公开且未加密**的文章、独立页面、分类、标签、导航菜单和媒体附件。首次接入可参考 [.env.example](.env.example) 在本机 `.env` 中填写以下配置。**想用配置页切换内容源时，省略第一行 `CONTENT_SOURCE`**，在页面选择 WordPress。源站地址和所需凭据仍放在环境变量中。

```dotenv
CONTENT_SOURCE=wordpress
WP_ORIGIN=https://example.invalid
```

#### 环境变量

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `WP_ORIGIN` | 是 | WordPress 源站地址（正式环境必须用 HTTPS，只填协议、域名和可选端口） |
| `WP_CACHE_TTL` | 否 | 缓存秒数（非负整数，默认沿用配置 `60`，`0` 表示关闭缓存） |
| `WP_PUBLIC_WINDOW` | 否 | 公开正文的缓存秒数，默认 `0`（每次请求都回源核验）。设为 `30` 可减少回源，实际时长不超过 `WP_CACHE_TTL` |
| `CF_ACCESS_CLIENT_ID` / `CF_ACCESS_CLIENT_SECRET` | 否 | 源站启用 Cloudflare Access 时成对填写 |
| `WP_USERNAME` / `WP_APP_PASSWORD` | 否 | REST 接口需要认证时成对填写 |
| `WP_MEDIA_SECRET` | 否 | 媒体代理签名密钥；开启 `proxy` 模式或内网 `WP_VPC` 且未配 Access 时必填 |

#### 运行机制

| 配置项 | 行为说明 |
| --- | --- |
| **导航（`wordpress.navigation`）** | 默认 `source`，抓取原站首页导航并在缺失时回退到本地配置；设为 `local` 则只用本地菜单。 |
| **缓存（`wordpress.cacheTtl`）** | 缓存文章元数据、路由与导航。开启正文缓存后，列表、详情、独立页面和搜索共用这一截止时间，过期后的首次访问会重新请求 WordPress。 |
| **媒体（`wordpress.media`）** | 默认 `auto`（公开媒体直连，配置了代理密钥或 Access 时走 `/wp-media/` 签名流式代理）；也可手动选 `direct` 或 `proxy`。 |

需要减少回源时，可以在本机 `.env.local` 或部署环境中设置 `WP_PUBLIC_WINDOW=30`。缓存按数据中心各自刷新，因此**文章撤稿或设密后，缓存窗口内的新请求仍可能读到旧正文和搜索内容**；要求实时生效请保持为 `0`。搜索接口对浏览器返回 `no-store`，已打开的搜索页会复用内存里的索引，刷新页面后重新获取。该设置不会缓存整页 HTML。

---

## 构建和部署

### 用 Agent 选择发布方式

在支持仓库 Skill 的 Agent 中打开本项目，按任务选择一个入口。也可以直接使用下文的终端命令。

| 任务 | 可以直接发给 Agent 的指令 |
| --- | --- |
| [自动选择平台](.agents/skills/deploy-cloudflare/SKILL.md) | `$deploy-cloudflare 按当前配置检查能否发布，只做本地验证。` |
| [Markdown 静态站](.agents/skills/deploy-cloudflare-pages/SKILL.md) | `$deploy-cloudflare-pages 将当前工作区上传到已有项目 my-blog 的 review-42 预览分支，检查文章和搜索，不上线生产。` |
| [WordPress 动态站](.agents/skills/deploy-cloudflare-workers/SKILL.md) | `$deploy-cloudflare-workers 在干净副本用占位源站试跑，核对入口和公开目录，不上传。` |

先运行 `npm run deploy:plan` 查看当前内容源、对应平台和检查命令（该命令只做本地判断，不验证账号或源站连通性）。Pages 和 Workers 的发布脚本都会校验内容源，不匹配时会拒绝执行。两种模式共用 `dist/` 目录，切换时请先后单独构建。

`npm run preview` 会在本机启动最近一次构建的预览服务。线上预览会实际上传文件，[Pages 预览](https://developers.cloudflare.com/pages/configuration/preview-deployments/)和 [Workers 预览](https://developers.cloudflare.com/workers/previews/)默认都可公开访问。

**本机直接上传会使用本机设置，Git 自动部署默认使用仓库的通用配置。** 如需个性化自动部署，在构建平台保存完整的站点 JSON，构建前将它写到 `src/config/site.settings.json`。例如，平台把 JSON 注入 `SITE_SETTINGS_JSON` 后，可在构建命令前执行以下步骤。

```sh
umask 077
printf '%s\n' "${SITE_SETTINGS_JSON:?缺少站点设置}" > src/config/site.settings.json
```

站名、作者、网址和头像会出现在网页中。WordPress 源站和凭据单独放在平台的环境变量和机密管理中。提交前核对文章、资源、默认配置、部署脚本和锁文件，保留 Git 对个人设置、`.env` 和 `.dev.vars` 的忽略规则。

### Markdown 静态站 → Cloudflare Pages

**先在本机检查**（无需登录 Cloudflare）：

```bash
CONTENT_SOURCE=markdown npm run check
CONTENT_SOURCE=markdown npm run deploy:pages:check
npm run preview
```

如果博客里已有文章，预览时顺手打开一篇文章并搜一下标题。因为即使文章目录写错或为空，构建依然能成功，只是索引是空的；遇到这种情况先核对 `markdown.postsDir`、`markdown.pagesDir` 和要发布的文件。

**首次建站先选接入方式。** 需要推送即发布时，使用 [Pages Git 集成](https://developers.cloudflare.com/pages/configuration/git-integration/)，生产与预览都设 `CONTENT_SOURCE=markdown`，构建命令为 `npm run build`，输出目录为 `dist`。如果选择 [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)，以后要接入原生 Git 集成需新建项目。

**从本机直接上传**时，用 `npx wrangler whoami` 核对账号，未登录先运行 `npx wrangler login`。将目标账号的 32 位十六进制 ID 导出为环境变量 `CLOUDFLARE_ACCOUNT_ID`。外部 CI 另通过机密管理注入具有 Pages Write 权限的 `CLOUDFLARE_API_TOKEN`。

以下示例使用项目 `my-blog` 和生产分支 `main`。每条上传命令都会重新构建。`--branch` 指定 Pages 部署分支，不会切换本地 Git 分支。

首次创建 Direct Upload 项目并只发预览时使用以下命令。

```bash
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name my-blog --branch review-42 \
  --create --production-branch main
```

已有项目发预览时，选择非生产分支。

```bash
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name my-blog --branch review-42
```

**正式上线**要同时指定 `--production` 和远端生产分支。

```bash
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name my-blog --branch main --production
```

[Pages 脚本](scripts/pages.mjs)会核对远端生产分支，成功后输出包含项目、环境、分支、部署 ID 和 URL 的 JSON。如果上传超时或回查失败，先运行 `npx wrangler pages deployment list --project-name my-blog` 查看历史记录，确认是否已经上传，避免重复发布。

### Markdown 静态站 → Vercel 或 GitHub Pages

在构建环境设置 `CONTENT_SOURCE=markdown`，直接使用 `npm run build`（即 `astro build`），发布 `dist/`。Pagefind、备用搜索索引及产物检查已集成到构建流程，无需另写平台打包脚本或提供 WordPress 凭据。请将站点地址设为正式域名。

- [Vercel](https://vercel.com/docs/frameworks/frontend/astro) 选择 Astro，纯静态站无需 Vercel 适配器。
- [GitHub Pages](https://docs.astro.build/en/guides/deploy/github/) 选择 GitHub Actions 发布。用户根站或独立域名可直接使用静态产物。若网址包含 `/仓库名/`，当前主题的导航、搜索和媒体链接仍指向根目录，单加 `--base` 不够。详见[子路径适配与验收](.agents/skills/deploy-cloudflare/references/static-hosts.md)。

### WordPress 动态站 → Cloudflare Workers

在 [wrangler.jsonc](wrangler.jsonc) 中确认 Worker 名称。配置真实的 HTTPS 源站及必要凭据后，先检查类型和发布包。

```bash
CONTENT_SOURCE=wordpress npm run check
CONTENT_SOURCE=wordpress npm run deploy:check
```

只想验证打包时，可在无真实凭据的干净副本中运行 `CONTENT_SOURCE=wordpress WP_ORIGIN=https://example.invalid npm run deploy:check`。试跑不验证真实源站。需要 Access 或 REST 认证时留意告警，成对凭据缺一项会被跳过。用真实配置运行 `npm run preview` 时，打开页面可能会访问源站。

**正式发布**前用 `npx wrangler whoami` 核对账号。以下命令会重新构建并上线。

```bash
CONTENT_SOURCE=wordpress npm run deploy
```

> [部署脚本](scripts/cloudflare.mjs) 基于 Astro 生成的 `dist/server/wrangler.json` 发布 Worker，仅公开 `dist/client/` 静态资源。源站地址、缓存配置与启用清单作为运行时变量传入，认证凭据和媒体密钥通过 Workers Secrets 同步。

使用 Workers Builds 自动发布时，生产构建命令可留空，部署命令填 `CONTENT_SOURCE=wordpress npm run deploy`。远程预览要单独配置测试源站和预览机密，详见 [Workers Skill](.agents/skills/deploy-cloudflare-workers/SKILL.md)。上线后核对当前版本，再访问首页、文章、搜索和媒体链接。

---

## 开源协议与致谢

本项目基于 **GPL-3.0** 协议开源，详见 [LICENSE](./LICENSE)。默认页脚保留了对 Argon 主题的署名与链接。

- [solstice23/argon-theme](https://github.com/solstice23/argon-theme) — 设计与交互灵感（GPL-3.0）
- [Astro](https://astro.build/) / [Tailwind CSS](https://tailwindcss.com/) — 核心框架与样式引擎
- [Pagefind](https://pagefind.app/) / [Shiki](https://shiki.style/) / [KaTeX](https://katex.org/) — 全文检索、代码高亮与数学公式排版
- [Zod](https://zod.dev/) / [Iconify](https://iconify.design/) / [Typed.js](https://github.com/mattboldt/typed.js) / [@simonwep/pickr](https://github.com/simonwep/pickr) — 配置校验、矢量图标与交互组件
