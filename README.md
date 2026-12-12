# Astro Argon Modern

基于 [Astro](https://astro.build/) 和 [Tailwind CSS](https://tailwindcss.com/) 构建的博客主题，外观与交互参考自 [Argon](https://github.com/solstice23/argon-theme)。支持 **Markdown 静态构建**（部署到 Cloudflare Pages）和 **WordPress 实时渲染**（部署到 Cloudflare Workers）两种模式。

---

## 主要特性

- **外观与布局**：支持单栏、双栏、反向双栏及三栏布局，内置亮色、暗色和 AMOLED 纯黑模式，可自定义主题色、卡片圆角、毛玻璃和背景图。
- **双内容源**：默认读取本地 Markdown 生成纯静态站点，集成 Pagefind 全文搜索；也可接入 WordPress REST API，在 Cloudflare Workers 上动态渲染。
- **写作体验**：支持 KaTeX 数学公式、Shiki 亮暗双主题代码高亮、Argon 常用短代码，以及字数与阅读时长统计。
- **轻量交互**：支持视图过渡动画、顶部加载进度条、目录滚动高亮、图片灯箱与横幅打字机动画；矢量图标在构建时按需内联。

---

## 快速上手

需要 **Node.js ≥ `22.23.4`**。首次检出后在仓库根目录安装依赖并打开配置页（以下命令适用于 macOS 和 Linux）：

```bash
npm ci
npm run config
```

在自动打开的[本机配置页](#本机配置页)中填写博客标题、站点地址和作者后点击「保存配置」。回到终端按 `Ctrl+C` 停止配置服务，再启动开发服务器（如果想先看默认效果，也可以跳过配置直接启动）：

```bash
npm run dev -- --background
```

### 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run config` | 启动本机配置页并自动打开浏览器 |
| `npm run dev -- --background` | 后台启动开发服务器（停止用 `npm run astro -- dev stop`） |
| `npm run check` | 运行 Astro 与 TypeScript 类型检查 |
| `npm test` | 运行单元测试与构建产物检查 |
| `npm run build` | 按当前内容源构建并校验 `dist/` |
| `npm run deploy:plan` | 查看当前生效的内容源、对应平台与检查命令 |
| `npm run deploy:pages:check` | 本地构建并校验 Markdown 静态产物（不上传） |
| `npm run deploy:pages` | 部署到 Cloudflare Pages（生产环境需加 `--production`） |
| `npm run preview` | 本地预览最近一次构建的产物 |
| `npm run deploy:check` | WordPress 模式构建并执行 Wrangler `--dry-run` |
| `npm run deploy` | WordPress 模式重新构建并发布到 Cloudflare Workers |

---

## 站点配置

### 本机配置页

**配置页只在本机保存设置。** 首次打开会读取[仓库默认配置](src/config/site.defaults.json)，保存后生成被 Git 忽略的 `src/config/site.settings.json`；之后博客和配置页都会优先读取这份本地配置。

安装依赖后，随时可以在仓库根目录运行 **`npm run config`**（macOS 也可直接双击 [配置博客.command](配置博客.command)），无需先启动 Astro。配置服务只监听 `127.0.0.1` 并自动分配端口；如果浏览器没有自动弹出，手动访问终端打印的地址即可。需要固定端口时可运行 `npm run config -- --no-open --port 62041`。

| 配置分类 | 主要选项 |
| --- | --- |
| 站点信息 | 标题、站点地址、作者、时区；在「内容源与开发」中可切换内容来源、修改 Markdown 目录或设置媒体代理与缓存时长 |
| 主题外观 | 默认颜色模式、主题色、字体、卡片样式、背景图以及访客可用的外观开关 |
| 布局与横幅 | 页面栏数、横幅标题、背景图、打字机轮播句 |
| 文章与阅读 | 列表单双列、每页数量、封面位置、摘要、阅读速度、目录层级与文末附言 |
| 导航菜单 | 顶栏与侧栏菜单、搜索入口、WordPress 菜单读取策略 |
| 侧栏与页脚 | 社交链接、站点统计、页脚文字；三栏布局下可配置右侧公告、分类和近期文章 |

**使用说明**

1. 「预览」可即时查看布局和配色效果；点击「保存配置」或按 `⌘/Ctrl + S` 写入本地文件，首次保存或删改配置文件后，重启正在运行的开发服务即可生效。
2. 切换布局、内容源或关闭某项功能时，不展示的相关选项会自动收起，但原有配置会保留。如果环境变量已经指定了 `CONTENT_SOURCE` 或 `WP_CACHE_TTL`，对应的表单控件会隐藏。
3. 浏览器窗口宽度 ≥ 1101 px 时才会显示三栏，≥ 768 px 时才会显示双列文章。如果之前在开发页左下角用过「测试切换」，点「清除预览覆盖」即可恢复默认访客偏好。
4. WordPress 模式默认优先读取源站菜单，顶栏和侧栏在缺失时会各自回退到本地菜单；选择「只使用本地菜单」则全部使用本地配置。匹配不到的文章、分类或标签会被跳过。

如果使用支持仓库 Skill 的 Agent，可以直接调用 [`$configure-blog`](.agents/skills/configure-blog/SKILL.md)，例如：`$configure-blog 把文章列表改为双列，每页 6 篇，保存后在本机核对首页。`

### 配置文件

| 文件 | 说明 |
| --- | --- |
| [src/config/site.defaults.json](src/config/site.defaults.json) | 随仓库发布的默认配置 |
| `src/config/site.settings.json` | 本机个人配置，由配置页生成，已被 Git 忽略 |
| [tests/fixtures/config.mjs](tests/fixtures/config.mjs) | 测试用的模拟源站、账号与凭据 |
| `.env`（参考 [.env.example](.env.example)） | 内容源覆盖、WordPress 源站地址与认证凭据 |
| [wrangler.jsonc](wrangler.jsonc) | Cloudflare Worker 名称与运行时配置 |

> **配置页显示的是开发环境，发布前请核对生产环境。** `npm run deploy:plan` 按进程环境变量 `CONTENT_SOURCE` → `.env.production.local` → `.env.production` → `.env.local` → `.env` → 站点配置 `contentSource`（默认 `markdown`）的顺序读取。详见 [Vite 环境文件说明](https://vite.dev/guide/env-and-mode)。

### 注意事项

- **站点地址**：填访客实际访问 Astro 博客的网址；WordPress 源站地址通过 `WP_ORIGIN` 单独配置。
- **字段独立**：博客标题、作者名、导航文字、横幅标题、站点描述与公告各自独立，互不联动。
- **导航菜单**：顶栏 `navbar.menus` 和侧栏 `leftbar.menus` 共用同一结构，支持 `children` 嵌套分组。末级菜单项从 `href`、`post`、`category`、`tag` 中任选其一；文章重名时填 Markdown 相对路径（不含 `.md`）或 WordPress 数字 ID 字符串。

---

## 内容管理

### 1. 本地 Markdown

- **文章**：默认存放在 `content/posts/`，Frontmatter 字段定义见 [src/content.config.ts](src/content.config.ts)。
- **独立页面**：存放在 `content/pages/`，顶层文件（如 `about.md`）直接映射为 `/about`，子目录页面及与 `archives`、`search` 重名的页面映射至 `/pages/...`。独立页面不计入文章统计和归档。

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

> 默认以文件名作为文章 slug；包含 `#`、`?`、`%` 等特殊字符时会自动规范化（例如 `C# 笔记.md` → `c-sharp-笔记`），也可以通过 `slug` 字段手动指定。

### 2. 对接 WordPress

Worker 仅读取**已公开且未加密**的文章、独立页面、分类、标签、导航菜单和媒体文件。参考 [.env.example](.env.example) 在本机 `.env` 中配置即可。如果希望通过配置页切换内容源，可省略第一行的 `CONTENT_SOURCE`，直接在配置页选择 WordPress。

```dotenv
CONTENT_SOURCE=wordpress
WP_ORIGIN=https://example.invalid
```

#### 环境变量

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `WP_ORIGIN` | 是 | WordPress 源站地址（生产环境必须使用 HTTPS，只填协议、域名和可选端口） |
| `WP_CACHE_TTL` | 否 | 元数据与路由缓存秒数（非负整数，默认沿用配置 `60`，`0` 表示关闭） |
| `WP_PUBLIC_WINDOW` | 否 | 公开正文缓存秒数，默认 `0`（每次请求都向源站校验公开状态）。设为 `30` 可减少回源，实际时长不超过 `WP_CACHE_TTL` |
| `CF_ACCESS_CLIENT_ID` / `CF_ACCESS_CLIENT_SECRET` | 否 | 源站启用 Cloudflare Access 时成对填写 |
| `WP_USERNAME` / `WP_APP_PASSWORD` | 否 | REST 接口需要认证时成对填写 |
| `WP_MEDIA_SECRET` | 否 | 媒体代理签名密钥；开启 `proxy` 模式或内网 `WP_VPC` 且未配 Access 时必填 |

#### 运行机制

| 配置项 | 行为说明 |
| --- | --- |
| **导航（`wordpress.navigation`）** | 默认 `source`，读取原站首页导航并在缺失时回退到本地配置；设为 `local` 则仅使用本地菜单。 |
| **缓存（`wordpress.cacheTtl`）** | 缓存文章元数据、路由与导航。开启正文缓存后，列表、详情、独立页面和搜索共用同一过期时间。 |
| **媒体（`wordpress.media`）** | 默认 `auto`（公开媒体直连，配置了代理密钥或 Access 时走 `/wp-media/` 签名代理）；也可手动设为 `direct` 或 `proxy`。 |

需要减少回源请求时，可以在本机 `.env.local` 或部署环境设置 `WP_PUBLIC_WINDOW=30`。缓存按数据中心各自刷新，因此**文章撤稿或设密后，缓存窗口内的新请求仍可能读到旧内容**；要求实时生效请保持为 `0`。搜索接口对浏览器返回 `no-store`，已打开的搜索页会复用内存里的索引，刷新后重新拉取。

---

## 构建与部署

### 使用 Agent Skill

在支持仓库 Skill 的 Agent 中可以直接调用以下入口，或直接运行下方的终端命令：

| 场景 | 示例指令 |
| --- | --- |
| [自动选择平台](.agents/skills/deploy-cloudflare/SKILL.md) | `$deploy-cloudflare 按当前配置检查能否发布，只做本地验证。` |
| [Markdown 静态站](.agents/skills/deploy-cloudflare-pages/SKILL.md) | `$deploy-cloudflare-pages 将当前工作区上传到已有项目 my-blog 的 review-42 预览分支，检查文章和搜索，不上线生产。` |
| [WordPress 动态站](.agents/skills/deploy-cloudflare-workers/SKILL.md) | `$deploy-cloudflare-workers 在干净副本用示例源站试跑，核对入口和公开目录，不上传。` |

部署前可先运行 `npm run deploy:plan` 查看当前内容源与对应的平台命令。Pages 和 Workers 的部署脚本都会校验内容源，不匹配时会中止执行。两种模式共用 `dist/` 目录，切换时请先后单独构建。

`npm run preview` 会在本机预览最近一次构建。注意线上预览会实际上传文件，[Pages 预览](https://developers.cloudflare.com/pages/configuration/preview-deployments/)和 [Workers 预览](https://developers.cloudflare.com/workers/previews/)默认都是公开可访问的。

**本机直接上传会打包本地的 `site.settings.json`，而 Git 自动部署默认使用仓库里的 `site.defaults.json`。** 如果需要在 CI 中使用自定义配置，可以把站点 JSON 存为环境变量（如 `SITE_SETTINGS_JSON`），在构建前写入 `src/config/site.settings.json`：

```sh
umask 077
printf '%s\n' "${SITE_SETTINGS_JSON:?缺少站点设置}" > src/config/site.settings.json
```

### Markdown 静态站 → Cloudflare Pages

**本地验证**（无需登录 Cloudflare）：

```bash
CONTENT_SOURCE=markdown npm run check
CONTENT_SOURCE=markdown npm run deploy:pages:check
npm run preview
```

如果博客里已有文章，预览时建议打开一篇文章并测试搜索。因为文章目录为空或路径写错时构建依然能通过，只是生成的搜索索引为空。

**接入方式：**

- **自动发布**：通过 [Pages Git 集成](https://developers.cloudflare.com/pages/configuration/git-integration/)连接仓库，生产与预览环境均设置 `CONTENT_SOURCE=markdown`，构建命令为 `npm run build`，输出目录为 `dist`。
- **手动上传**：使用 [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) 时，用 `npx wrangler whoami` 确认账号（未登录先运行 `npx wrangler login`），并导出 32 位十六进制的 `CLOUDFLARE_ACCOUNT_ID`。CI 环境需额外提供具备 Pages Write 权限的 `CLOUDFLARE_API_TOKEN`。注意 Direct Upload 创建的项目之后无法直接转为原生 Git 集成。

以下示例使用项目 `my-blog` 和生产分支 `main`（`--branch` 仅指定 Pages 部署分支，不会切换本地 Git 分支）：

```bash
# 首次创建项目并发布预览
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name my-blog --branch review-42 \
  --create --production-branch main

# 已有项目发布预览
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name my-blog --branch review-42

# 正式上线（必须同时指定 --production 和远端生产分支）
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name my-blog --branch main --production
```

[Pages 脚本](scripts/pages.mjs)会在成功后输出包含项目、环境、分支、部署 ID 和 URL 的 JSON。若遇到上传超时或状态不明，可先用 `npx wrangler pages deployment list --project-name my-blog` 查询记录，确认是否已上传成功，避免重复发布。

### Markdown 静态站 → Vercel 或 GitHub Pages

在构建环境设置 `CONTENT_SOURCE=markdown`，构建命令为 `npm run build`，输出目录为 `dist/`。Pagefind 与备用搜索索引已集成在构建流程中，无需额外脚本。

- [Vercel](https://vercel.com/docs/frameworks/frontend/astro)：框架选 Astro，纯静态站无需安装 Vercel 适配器。
- [GitHub Pages](https://docs.astro.build/en/guides/deploy/github/)：使用 GitHub Actions 发布。用户根站或独立域名可直接使用产物；若部署在 `/仓库名/` 子路径下，目前导航、搜索和媒体链接仍指向根路径，仅配置 `--base` 不够，详见[子路径说明](.agents/skills/deploy-cloudflare/references/static-hosts.md)。

### WordPress 动态站 → Cloudflare Workers

在 [wrangler.jsonc](wrangler.jsonc) 中确认 Worker 名称，配置好 HTTPS 源站和凭据后先做本地检查：

```bash
CONTENT_SOURCE=wordpress npm run check
CONTENT_SOURCE=wordpress npm run deploy:check
```

如果只是在没有真实凭据的环境下验证打包，可运行 `CONTENT_SOURCE=wordpress WP_ORIGIN=https://example.invalid npm run deploy:check`。注意试跑只检查打包结果，不验证源站连通性；若源站需要 Access 或 REST 认证，成对凭据缺一项时脚本会告警并跳过该组凭据。

确认 `npx wrangler whoami` 账号无误后，执行正式发布：

```bash
CONTENT_SOURCE=wordpress npm run deploy
```

> [部署脚本](scripts/cloudflare.mjs)会基于 `dist/server/wrangler.json` 发布 Worker，仅公开 `dist/client/` 静态资源；源站地址和缓存配置作为运行时变量传入，认证凭据与媒体密钥通过 Workers Secrets 同步。

使用 Workers Builds 自动发布时，生产构建命令留空，部署命令填 `CONTENT_SOURCE=wordpress npm run deploy`。远程预览需要单独配置测试源站和预览密钥，详见 [Workers Skill](.agents/skills/deploy-cloudflare-workers/SKILL.md)。

---

## 开源协议与致谢

本项目基于 **GPL-3.0** 协议开源，详见 [LICENSE](./LICENSE)。默认页脚保留了对 Argon 主题的署名与链接。

- [solstice23/argon-theme](https://github.com/solstice23/argon-theme) — 设计与交互灵感（GPL-3.0）
- [Astro](https://astro.build/) / [Tailwind CSS](https://tailwindcss.com/) — 核心框架与样式引擎
- [Pagefind](https://pagefind.app/) / [Shiki](https://shiki.style/) / [KaTeX](https://katex.org/) — 全文检索、代码高亮与数学公式排版
- [Zod](https://zod.dev/) / [Iconify](https://iconify.design/) / [Typed.js](https://github.com/mattboldt/typed.js) / [@simonwep/pickr](https://github.com/simonwep/pickr) — 配置校验、矢量图标与交互组件
