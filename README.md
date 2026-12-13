# Astro Argon Modern

基于 [Astro](https://astro.build/) 和 [Tailwind CSS](https://tailwindcss.com/) 构建的博客主题，外观与交互参考自 [Argon](https://github.com/solstice23/argon-theme)。支持 **Markdown 静态构建**（可部署到 Cloudflare Pages、Vercel、GitHub Pages）和 **WordPress 动态渲染**（部署到 Cloudflare Workers）两种模式。

## 特性

- **多种布局与主题**：支持单栏、双栏、反向双栏和三栏布局，文章列表可选单列、双列或瀑布流。内置亮色、暗色和 AMOLED 纯黑模式，可自定义主题色、圆角、毛玻璃与背景图。
- **双内容源**：默认读取本地 Markdown 生成静态站点并集成 Pagefind 全文搜索；也可接入 WordPress REST API 动态渲染。
- **写作支持**：内置 KaTeX 数学公式、Shiki 亮暗双主题代码高亮、Argon 常用短代码，以及字数与阅读时长统计。
- **轻量交互**：站内跳转时顶部进度条和右上角加载圈提示加载状态，当前卡片保持原位。新页面的外层卡片缩放淡入，恢复阅读位置时只淡入。支持长目录跟随、脚注预览、多图灯箱和横幅打字机动画，矢量图标在构建时按需内联。

### 与原版 Argon 的差异

两种内容源都由 Astro 负责阅读界面和本地设置。文章可以按永久 ID 单独调整，WordPress 保持只读。

- 友链支持手写短代码和源站已渲染的 Argon 卡片，未接入 WordPress 书签管理。
- 归档按年、月分组，搜索可筛选文章或独立页。暂未提供分类组合搜索、评论与留言板、说说、密码保护文章、阅读量统计或多语言界面。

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

### 外观与浏览

- 在「主题外观」设置日间、夜间、AMOLED 纯黑、跟随系统或定时切换。定时使用访客设备的当地时间，默认夜间为 22:00 至次日 07:00。手动切换后保持所选模式，在访客设置中重新选择定时或跟随系统即可恢复自动切换。AMOLED 偏好在自动模式下也会保留。
- 「访客设置」可单独启用夜间快捷按钮和浮动按钮换边。位置与外观偏好由浏览器记忆。「导航菜单」可设置顶栏始终固定、下滚隐藏上滚恢复或随页面滚动。
- 搜索结果在标题和摘要中高亮匹配词。选择范围后，搜索网址会保留 `q` 和 `post_type=post` 或 `post_type=page`，可以收藏或分享。关闭独立页检索时只显示文章。
- 归档可以按年份、月份跳转，也可从日期选择器筛选或点击文章日期只看当天。网址使用 `/archives?date=2026`、`/archives?date=2026-04` 或 `/archives?date=2026-04-12`。静态站的日期筛选需要 JavaScript。
- 正文目录可显示层级编号，滚动时跟随当前章节。悬停脚注或在触屏上轻点上标可预览，选择「跳至脚注」查看完整内容。内容与格式都相同的匿名 `[ref]` 会合并，文末保留每个引用点的回链。
- 点击正文图片打开灯箱。用方向键、缩略图或触屏左右滑动切换，滚轮或 `+`、`-` 键缩放，放大后可拖动。`0` 复位，`F` 切换全屏，`Esc` 退出。带有链接的图片保留原操作。

### 文章与阅读

Markdown 和 WordPress 共用配置页的「文章与阅读」选项。置顶只影响博客文章列表，分类、标签、时间归档和上下篇都按发布时间排序。

- **列表排版**可选单列、双列或瀑布流（`layout.postListColumns` 分别为 `1`、`2` 和 `"masonry"`）。瀑布流按文章顺序填入较短的一列，屏幕宽度小于 768px 时显示单列。
- **封面与卡片**默认保留封面叠字。可选左图右文或上图下标题，较窄的卡片自动改为上下排列。详情页可在正文卡片内显示封面或用它替换顶部横幅。启用自动首图后，手写封面或 WordPress 特色图仍优先，未指定时从正文提取首张可用图片，跳过遮罩与友链头像。
- **自动摘要**默认截取 175 个字符，可设置字数上限、显示行数和短代码内容的保留方式。手写摘要优先。省略短代码不会改变全文检索、字数和阅读时长。
- **文章信息**可独立选择发布时间、更新时间、作者、分类、字数和阅读时长，使用上下箭头调整顺序。简洁模式使用短日期并隐藏信息图标。独立页可启用封面、分享、作者、发布时间和阅读统计。
- **分享文章**默认开启。在「分享渠道及顺序」中勾选渠道并用上下箭头排序。点击文章卡片下方靠右的箭头可展开微信、豆瓣、QQ、QQ 空间、微博、Facebook、Twitter、Telegram 和复制链接。微信二维码由浏览器根据站点地址和文章路径生成，复制链接会保留当前阅读位置的锚点。浏览器拒绝复制时会选中链接，并在设备支持时提供系统分享。
- **文章赞赏**位于正文之后、文末附言和标签之前。点击赞赏按钮可查看收款码，单独填写赞赏链接时直接打开该链接。图片可用公开网址，或将文件放在 `public/` 下并填写 `/donate.png` 这样的站内路径。两项留空即可隐藏入口。
- **过时提醒**可按发布日或最近更新日计算，缺少更新日期时回退到发布日。支持正文内提示和可关闭的浮动提示。文案中的 `%basis%` 和 `%days%` 分别替换为计算基准及经过的天数。
- **相关文章**可按共同标签、分类或两者匹配。默认按共同标签数、共同分类数及发布时间排序，也可按发布时间升序或降序、最近更新、标题排序。提醒天数和推荐篇数设为 `0` 时关闭。
- **文末附言**支持 `%title%`、`%author%`、`%url%` 与 `%link%`，分别显示标题、作者、可点击的网址和带链接的标题。附言中的 HTML 字符按纯文本展示。

#### 逐篇设置

在「文章与阅读 → 逐篇设置」输入永久 ID，例如 `md/welcome` 或 `wp/42`。规则存入本机配置的 `articleOverrides`，不需要改动 WordPress。Markdown 还可在 Frontmatter 中添加以下字段。优先顺序为文章内的 `display`、逐篇设置、全站默认值，省略的字段自动继承。

```yaml
display:
  showToc: true
  cover: detail          # both、list、detail、none
  autoCover: true
  coverPosition: banner  # card 或 banner
  showPublished: true
  showAuthor: true
  simpleMeta: false
  showWordCount: true
  showReadingTime: false
  outdatedDays: 0
  footerNote: "%author% · %link%"
  showShare: true
  showDonation: false
```

`footerNote: ""` 可关闭单篇附言。Markdown 独立页也可填写 `cover`、`publishedAt` 和上述 `display` 中的展示字段，过时提醒、文末附言与赞赏仅适用于文章。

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
- **搜索范围**默认包含公开独立页面。在配置页关闭“搜索包含公开独立页面”（`search.includePages` 设为 `false`）可将它们从 Pagefind 和 JSON 搜索索引中排除。Markdown 模式需重新构建。
- **署名**可在文章和独立页的 Frontmatter 中填写 `author`，用于网页作者元数据。留空时使用站长名称。
- **草稿**：文章和独立页面均可设置 `draft: true`，仅在 `npm run dev` 时可见。构建时文章目录必须存在，可以为空。
- **相对链接**可直接指向文章或独立页面的 `.md` 文件，如 `[关于](../pages/about.md#简介)`。构建时自动替换为对应的站内路径，保留查询参数和锚点。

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

两种内容源都提供 `post.articleId`。本地菜单的 `post` 字段可填写永久 ID，文章改址后菜单会自动指向当前地址。文章详情的 `data-article-id` 和 `search-index.json` 也使用同一个值。原有的 `post.id` 继续用于读取 Markdown 文件或请求 WordPress 正文，文章网址按分类、日期和短名生成。

#### 友链与常用短代码

在 Markdown 正文里写 `\[br\]` 可以直接显示 `[br]`。展示整段示例时可用代码块或 `[noshortcode]…[/noshortcode]`。WordPress 读取的是已渲染的 HTML，建议使用代码块或 `[noshortcode]`。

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

列表、详情页描述与搜索索引优先使用 WordPress 手写摘要。未填写摘要、接口只返回 `[…]` 等占位符或检测到剧透时，沿用 Argon 默认规则，从可见正文截取约 175 个字符，超长时追加 `…`。

- **首页**默认跟随源站（`wordpress.homepage` 为 `"source"`）。公开独立页的源站链接指向根路径时，该页作为首页，文章列表从 `/page/1` 进入。未找到静态首页或选用 `"posts"` 时，首页直接展示文章列表。
- **分类和旧链接**按最小分类 ID 确定文章路径。父分类归档包含子分类文章，同一篇只计一次。站内链接与直接访问使用相同的公开地址映射，能识别的旧永久链接、搜索和日期归档会跳转到本地页面。
- **署名和日期**优先使用 REST 公开返回的作者名，缺失时使用站长名称。显示日期、归档和文章路径都采用 `site.timeZone`。要与源站日期一致，请选择相同时区。
- **正文**移除带 `hidden` 属性的内容。`data-pagefind-ignore` 区域可见，但不计入目录、正文统计或搜索文本。支持的 YouTube、Vimeo 和哔哩哔哩嵌入视频转为观看链接，其他 iframe 会被过滤。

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
