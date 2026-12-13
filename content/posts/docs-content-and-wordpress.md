---
articleId: md/7a300941-ed6b-44aa-a72d-2831769d411a
title: "内容管理指南：本地 Markdown 与 WordPress 对接"
publishedAt: 2026-12-14 00:20:00
updatedAt: 2026-12-14 00:20:00
excerpt: "说明本地 Markdown 文章与独立页面的 Frontmatter 规范、永久 ID（articleId）、短代码与友链语法，以及 WordPress REST API 动态回源配置。"
categories:
  - "主题文档"
tags:
  - "Markdown"
  - "WordPress"
  - "短代码"
---

Astro Argon Modern 支持**本地 Markdown 静态内容**与 **WordPress REST API 动态内容**两种内容源。

## 1. 本地 Markdown

- **目录与加载**：文章默认位于 `content/posts/`，独立页面位于 `content/pages/`，两者均只加载 `.md` 文件，目录可在「站点信息 → 内容源与开发」修改，完整字段校验见 `src/content.config.ts`。
- **独立页面路由**：不计入文章统计与归档。顶层页面如 `about.md` 映射为 `/about`，子目录页面或与固定路由（见 `src/utils/url.ts`）重名的页面映射为 `/pages/...`（如 `archives.md` → `/pages/archives`）。
- **搜索范围**：默认包含公开独立页面；可在「导航菜单 → 顶栏与搜索」关闭 `search.includePages` 将其从 Pagefind 与 JSON 索引中排除。
- **署名与草稿**：文章和独立页均支持 `author` 字段（留空使用站长名称）；`draft: true` 仅在 `npm run dev` 下可见。构建时文章目录必须存在（允许为空目录），独立页面目录允许缺失。
- **相对链接**：正文内可直接书写指向文章或独立页 `.md` 文件的相对链接（如 `[关于](../pages/about.md#简介)`），构建时自动解析为最终站内路径并保留查询参数与锚点。

```markdown
---
title: 文章标题
publishedAt: 2026-12-12 00:00:00
updatedAt: 2026-12-12 12:00:00 # 可选
excerpt: 自定义摘要               # 可选，留空则自动截取正文
cover: /covers/argon-gradient.svg # 可选，./ 或 ../ 相对路径会自动由 Astro 优化
categories:
  - Astro 实践
tags:
  - Astro
pinned: false                     # 可选，设为 true 时在首页列表置顶
---
```

默认以文件名作为 `slug`，也可通过 `slug` 字段手动指定。未注明时区的时间按 UTC 解析，展示日期与文章路径统一按 `site.timeZone` 计算；若需按东八区解析，可写成 `publishedAt: "2026-12-12T00:00:00+08:00"`。

### 文章永久 ID

新文章可省略 `articleId`。本地执行 `npm run build` 时，文章 formatter（`integrations/format-posts.ts`）会为缺失 ID 的非草稿文章自动向 Frontmatter 开头补写 `articleId: md/<UUID>`（跳过草稿与独立页面；`dev` 和 `check` 不会修改文件）。

- **Git 自动发布**：提交前运行 `npm run format:posts` 将生成的 `articleId` 随文章一起提交；CI 环境只校验不写入，缺少 ID 会报错终止构建。
- **迁移与改名**：重命名、移动文件或调整分类/日期时保留原 `articleId`；复制旧文写新文章时请删除副本的 `articleId` 与 `wordpress_id`。从 WordPress 迁移时可写 `articleId: wp/42` 或保留 `wordpress_id: 42` 由 formatter 自动转换。
- 菜单中的 `post` 引用、详情页 `data-article-id` 与搜索索引均使用同一永久 ID，文章改址后菜单链接自动更新。

### 短代码与友链

- **展示原文**：行内用反引号包住（如 `` `[br]` ``），或在 Markdown 中转义 `\[br\]`；整段示例可使用代码块或 `[noshortcode]…[/noshortcode]`。
- **跨段容器**：将 `[collapse]` 与 `[/collapse]` 等容器标记各占独立一行且置于同一层级；时间轴、友链字段与进度条说明按纯文本解析，网址直接填写。
- **公式与金额**：支持 `$2x+1$` 行内公式与前后各占一行的 `$$` 块公式；同段出现多个美元金额时写成 `\$100 和 \$200`。

#### 支持的短代码一览

| 分类 | 短代码 | 说明 |
| --- | --- | --- |
| 友链卡片 | `[friend]`、`[friendlinks]`、`[sfriendlinks]` | 单张卡片或分组列表；`style` 可选 `1`、`1-square`、`2`、`2-big`。行格式 `link\|网址\|站名\|简介\|头像`（可在头像后继续追加 `\|图标\|链接`） |
| 容器与排版 | `[collapse]`/`[fold]`、`[alert]`/`[warning]`、`[admonition]`、`[tabs]`/`[tab]`、`[timeline]`/`[timeline_item]`、`[hidden]`/`[hide]`/`[spoiler]`、`[noshortcode]` | 折叠面板、提示框、强调框（支持 `title`/`icon`/`color`）、选项卡、时间轴、剧透遮罩、原样保留区块 |
| 行内与元数据 | `[label]`、`[checkbox]`/`[todo]`、`[progressbar]`、`[ref]`、`[br]`、`[hr]`、`[post_time]`、`[post_modified_time]`、`[hide_reading_time]` | 徽章、任务框、进度条（默认 100%）、脚注、换行/分割线、文章时间（支持 PHP 格式如 `format="Y D"`）、隐藏阅读统计 |
| 媒体与仓库 | `[github]`、`[video]`、`[audio]` | GitHub 仓库卡片、原生视频/音频播放器 |

```markdown
[friend name="Astro" url="https://astro.build" desc="网站开发框架" avatar="/favicon.svg" /]

[friendlinks style="1"]
category|开发工具
link|https://astro.build|Astro|网站开发框架|/favicon.svg|fa-github|https://github.com/withastro
link|https://pagefind.app|Pagefind|静态搜索
[/friendlinks]
```

更多写法可参考示例文章：[项目里程碑与常用开源链接](./project-roadmap-and-links.md) 与 [Argon 短代码完整排版指南](./argon-shortcodes-guide.md)。

---

## 2. 对接 WordPress

源站无需安装 Argon 主题。Astro 通过 WordPress REST API 读取 `content.rendered`，清洗 HTML 后还原已渲染的 Argon 区块、Gutenberg 区块与文本短代码；第三方插件脚本会被移除，部分内联对齐与列宽样式不保留。

- **首页与路由**：`wordpress.homepage` 默认为 `"source"`（跟随源站静态首页，文章列表在 `/page/1`；未找到静态首页或设为 `"posts"` 时，首页直接展示文章列表）。文章路径按最小分类 ID 确定，父分类归档自动汇总子分类文章，并兼容识别旧永久链接、日期归档与搜索跳转。
- **摘要与阅读信息**：优先使用 WordPress 手写摘要，缺失、仅含 `[…]` 占位符或存在剧透时自动从可见正文截取。若源站已将 `[hide_reading_time]` 展开为空，可在「逐篇设置」中按 `wp/<ID>` 关闭该篇的字数与阅读时长。
- **署名、日期与正文**：作者优先取 REST 公开返回的显示名，缺失时回退站长名称；日期与路径统一按 `site.timeZone` 格式化。支持识别带 TeX 源码的 `span.katex` / `span.katex-display`；原始 `<pre><code>` 对预载语言（见 `src/content-sources/pipeline/highlight.ts`）启用 Shiki 高亮，带 `no-hljs` 或普通 `<pre>` 保留原样。支持的 YouTube、Vimeo 与哔哩哔哩嵌入转为观看链接，其他 `iframe` 与 `hidden` 元素会被过滤；`data-pagefind-ignore` 区域可见但不计入目录、统计与搜索。

Worker 仅读取**已公开且未加密**的内容。参考 `.env.example` 在 `.env` 中配置（若希望在配置页切换内容源，请省略 `CONTENT_SOURCE`）：

```dotenv
CONTENT_SOURCE=wordpress
WP_ORIGIN=https://example.invalid
```

| 环境变量 | 必填 | 说明 |
| --- | --- | --- |
| `WP_ORIGIN` | 是 | 仅协议、域名与可选端口，不带子目录或 `/wp-json`。公网使用 HTTPS；HTTP 仅限本机回环地址或绑定 `VPC_SERVICE` 的私网源站 |
| `WP_CACHE_TTL` | 否 | Worker 数据缓存上限（非负整数秒），默认沿用 `wordpress.cacheTtl`（初始 `60`），`0` 关闭缓存 |
| `WP_PUBLIC_WINDOW` | 否 | 默认 `0`（每次请求正文或搜索均向源站核对公开状态）。与 `WP_CACHE_TTL` 同为正值时，按较短时长复用正文 |
| `CF_ACCESS_CLIENT_ID` / `CF_ACCESS_CLIENT_SECRET` | 否 | 源站启用 Cloudflare Access 时成对填写 |
| `WP_USER` / `WP_APP_PASSWORD` | 否 | 默认匿名读取；REST 要求认证时填写用户名与应用密码（`WP_USER` 优先于旧名 `WP_USERNAME`；仅 `WP_USER` 非空且未设 `WP_APP_PASSWORD` 时回退 `WP_PASSWORD`） |
| `WP_MEDIA_SECRET` | 视配置而定 | 未提供完整 Access 凭据时，`proxy` 模式或私网绑定下的 `auto` 模式需配置此签名密钥 |

> 菜单读取（`wordpress.navigation`）默认优先抓取原站首页导航并在缺失时按栏位回退到本地菜单；媒体加载（`wordpress.media`）默认自动决定直连或通过 `/wp-media/` 签名代理，均可在配置页调整。
