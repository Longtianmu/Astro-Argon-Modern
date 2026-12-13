# Astro Argon Modern

基于 [Astro](https://astro.build/) 和 [Tailwind CSS v4](https://tailwindcss.com/) 构建的现代化博客主题，外观与交互参考自 [Argon](https://github.com/solstice23/argon-theme)。支持 **Markdown 静态构建**（可部署到 Cloudflare Pages、Vercel、GitHub Pages）和 **WordPress 动态渲染**（部署到 Cloudflare Workers）两种模式。

## 特性

- **多种布局与主题**：支持单栏、双栏、反向双栏和三栏布局，文章列表可选单列、双列、双列瀑布流、三列瀑布流或自适应瀑布流。内置日间、夜间、AMOLED 纯黑、跟随系统与定时切换模式，支持自定义主题色、圆角（0–30 px）、阴影（浅 / 深）、字体（Sans Serif / Serif）、毛玻璃、沉浸式主题色、日夜间背景图、访客滤镜（日落 / 暗化 / 灰度）及窄屏按钮折叠。
- **双内容源**：默认读取本地 Markdown 生成静态站点并集成 Pagefind 全文搜索（含 `/search-index.json` 降级索引）；也可接入 WordPress REST API 动态渲染，支持签名媒体代理与 Workers VPC 私网回源。
- **多语言主题界面**：内置简体中文（`zh-CN`）、繁体中文（`zh-TW`）、英语（`en-US`）和俄语（`ru-RU`）界面文案，其他语言回退至简体中文。
- **[订阅与站点地图](#订阅与站点地图)**：两种模式均提供 RSS 2.0、Atom 1.0、XML 站点地图与 `robots.txt`。
- **写作与阅读体验**：内置 KaTeX 数学公式、Shiki 亮暗双主题代码高亮（GitHub / Vitesse，支持复制、行号、换行、折叠与全屏）、Argon 常用短代码、中西文自动间距，以及字数与阅读时长统计。
- **轻量交互**：站内无刷新跳转搭配顶部进度条与右上角加载指示，支持保留列表位置或开启卡片入场动效；支持分级目录跟随、脚注悬停/轻点预览、图集/单图灯箱与横幅打字机动画，矢量图标在构建时按需内联。

### 与原版 Argon 的差异

两种内容源均由 Astro 负责阅读界面与本地配置，WordPress 源站保持只读，文章可通过永久 ID（`articleId`）在本地单独覆盖展示选项。

- 友链支持手写短代码（`[friend]`、`[friendlinks]`、`[sfriendlinks]`）以及源站已渲染的 Argon 卡片，未接入 WordPress 书签管理。
- 归档按年、月分组并支持日期筛选与作者归集，搜索可分别筛选文章或独立页。暂未提供分类组合搜索、评论与留言板、说说、密码保护文章及阅读量统计。

---

## 快速开始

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
| `npm run config` | 启动本机配置页（支持 `-- --no-open`、`-- --port <端口>`；macOS 也可双击 [配置博客.command](配置博客.command)） |
| `npm run format:posts` | 为待发布的 Markdown 文章补写永久 `articleId`，加 `-- --check` 仅校验 |
| `npm run dev -- --background` | 后台启动开发服务器；用 `npm run astro -- dev status` / `logs` / `stop` 管理 |
| `npm run check` | 运行 Astro 与 TypeScript 类型检查 |
| `npm test` | 运行单元测试与构建产物校验 |
| `npm run build` | 按当前内容源构建到 `dist/`（本地 Markdown 构建会补写缺失的[文章永久 ID](#文章永久-id)） |
| `npm run preview` | 本地预览最近一次构建产物（Markdown 走 Astro，WordPress 走本地 Wrangler） |
| `npm run deploy:plan` | 输出当前内容源对应的部署平台与本地检查命令 |
| `npm run deploy:pages:check` | 执行 Markdown 静态构建与产物完整性校验（不上传） |
| `npm run deploy:pages` | 上传 Markdown 静态产物到 Cloudflare Pages |
| `npm run deploy:check` | 执行 WordPress Worker 构建、配置校验与 Wrangler `--dry-run`（不上传） |
| `npm run deploy` | 构建并发布 WordPress 动态站到 Cloudflare Workers |

---

## 站点配置

### 本机配置页

运行 `npm run config` 会启动只监听 `127.0.0.1` 的本机配置页，包含六个分类：**站点信息**、**主题外观**、**布局与横幅**、**文章与阅读**、**导航菜单**、**侧栏与页脚**。

- 首次打开读取[仓库默认配置](src/config/site.defaults.json)，保存后生成被 Git 忽略的 `src/config/site.settings.json`（使用 ETag 并发校验防止旧窗口覆盖新保存的配置，并由 [Schema](src/config/schema.ts) 验证字段）。
- 配置页顶栏「预览」仅用于示意布局与配色；实际页面与文章效果请运行 `npm run dev` 或 `npm run preview` 查看。
- 开发模式下默认在左下角显示外观测试面板（可在「站点信息 → 内容源与开发」通过 `dev.enableTestSwitcher` 关闭），用于临时测试布局、配色与亮暗模式。

### 订阅与站点地图

将「站点地址」设为读者访问的公开网址（`site.url`），订阅与站点地图使用该地址生成绝对链接。Markdown 模式在构建时生成静态文件，WordPress 模式由 Worker 按请求生成。以下路径由项目提供，请勿在 `public/` 下放置同名文件：

| 地址 | 内容 |
| --- | --- |
| `/rss.xml`、`/atom.xml` | 按发布时间倒序输出最近 20 篇公开文章的标题、作者、分类、标签、摘要与原文链接（置顶不改变订阅顺序）。页脚提供订阅复制入口，页面头部包含自动发现标记。 |
| `/sitemap.xml` | 收录首页、公开文章、独立页、归档、分类、标签与分页，跳过搜索、404 与重定向别名；文章与独立页有时间信息时优先使用更新日期。 |
| `/robots.txt` | 声明站点地图的完整网址。 |

保留站点域名和文章 `articleId` 时，即使更改短名、调整分类或从 WordPress 迁移到 Markdown，阅读器仍能按同一标识识别文章。草稿与加密文章不会收录；WordPress 模式默认每次请求核对公开状态，开启 `WP_PUBLIC_WINDOW` 后撤稿和设密会受缓存窗口影响。

### 外观与浏览

站点语言 `site.lang` 控制主题界面文案，支持简体中文（`zh-CN`）、繁体中文（`zh-TW`）、英语（`en-US`）与俄语（`ru-RU`），其他语言回退至简体中文；文章、菜单与站长自定义文案保持原文。

| 体验项 | 本机配置页中的对应设置 |
| --- | --- |
| 顶部横幅 | 在「布局与横幅」选择常规、迷你、隐藏或首页全屏，可开关背景几何装饰（`banner.showShapes`）、底部波浪（`layout.showBannerWave`）、自定义高度与背景图。打字机速度按每字毫秒数（`banner.typingInterval`）设置，相同文案在站内导航时延续。隐藏横幅后，详情页封面回到卡片顶部。 |
| 切页动画和滚动 | 在「主题外观」分别控制站内无刷新导航、切页动画与平滑滚动（`native` / `instant` / `ease` / `pulse`）。选中卡片的入场动画需同时开启无刷新导航、切页动画与「文章与阅读」的入场选项，系统「减少动态效果」偏好优先。 |
| 顶栏与侧栏 | 「导航菜单」可配置图标、品牌链接、渐变遮罩、滚动模式（固定 / 自动收起 / 随页面滚动）、搜索框失焦收起与分组点击行为（默认仅展开，选择打开父级链接后箭头仍可展开子菜单）。 |
| 公告与浮动按钮 | 公告默认优先显示在右栏，右栏不可见时移至左栏或抽屉，也可手动指定位置。开启 `theme.collapseButtons` 后，窄屏下长按设置齿轮或聚焦后按 `Shift + Enter` 可收起或展开其他浮动按钮，当前标签页记住状态。 |

- **主题与访客偏好**：在「主题外观」设置日间、夜间、AMOLED 纯黑、跟随系统或定时切换（默认夜间为 22:00 至次日 07:00，按访客本地时间判断）。手动切换亮暗仅影响当前标签页且刷新保留；在访客面板选择定时或跟随系统可恢复自动切换，AMOLED 纯黑可单独开关。访客设置面板还支持切换字体（Sans Serif / Serif）、卡片阴影、圆角大小（0–30 px）、页面滤镜（日落 / 暗化 / 灰度）和自选主题色。
- **快捷按钮**：「访客设置」可单独启用夜间快捷按钮（`theme.showNightButton`）和浮动按钮换边（`theme.showSideButton`，桌面悬停或键盘聚焦显示换边入口，触屏可直接操作）。
- **站内搜索**：可从顶栏、移动导航或侧栏输入并回车提交。静态站优先用 Pagefind 匹配连续中日韩文字；英文、含符号或空格的查询、Pagefind 未命中或加载失败时使用 `/search-index.json`。开发服务与 WordPress 模式直接使用 JSON 索引。结果页沿用列表卡片样式，支持按 `q`、`page` 与 `post_type`（`post` 仅文章、`page` 仅独立页、`none` 全部取消）保留状态并在标题与摘要中高亮匹配词。
- **归档与阅读**：归档支持按年份、月份跳转，或通过日期选择器与文章日期筛选当天（`/archives?date=2026`、`2026-04`、`2026-04-12`；静态站筛选依赖 JavaScript）。正文目录支持层级编号（`posts.tocNumbered`）与最大层级（`posts.tocDepth`），并随滚动高亮。悬停脚注或在触屏轻点上标可预览格式与链接，「跳至脚注」查看完整内容，文末回链返回引用处；内容与格式相同的匿名 `[ref]` 会自动合并并保留各引用点回链。
- **图片灯箱**：默认将同篇正文图片组成图集（`posts.imageMode: "gallery"`），也可切换为单图放大（`zoom`），带链接的图片保留原操作。图集支持滚轮、方向键或左右滑动切换，`G` 展开缩略图，`F` 切换全屏，`Esc` 退出；按住 `Ctrl`/`⌘` 滚动或按 `+`/`-` 缩放，放大后可拖动，`0` 复位；触屏可轻点显隐工具栏、双击或双指缩放；未放大时可纵向滑动关闭。将 `posts.imageWheel` 设为 `zoom` 可直接滚轮缩放（单图图集始终滚轮缩放）。单图放大模式可设置比例（`zoomScale`）、时长（`zoomDuration`）与缓动（`zoomEasing`），点击或滚动退出。
- **夜间阅读**：夜间与纯黑模式使用独立配色；正文插图亮度默认降至 90%，在灯箱中可查看原色；访客启用「暗化」滤镜后不再额外叠加变暗。

### 文章与阅读

Markdown 和 WordPress 共用「文章与阅读」设置。置顶仅影响首页文章列表，分类、标签、时间归档与上下篇均按发布时间排序。

- **分类和标签链接**：在文章详情页点击分类或标签会在新标签页打开，便于回到当前阅读位置；在列表、归档、搜索结果与侧栏中则在当前页浏览。
- **列表排版**：普通单列与双列对应 `layout.postListColumns` 的 `1` 和 `2`（普通双列在窗口不足 768 px 时回落为单列）。瀑布流按[主栏可用宽度](src/scripts/features/masonry.ts)决定列数并依次填入最短一列：双列瀑布流（`masonry`）≥ 650 px、三列瀑布流（`masonry-3`）≥ 800 px，自适应瀑布流（`masonry-auto`）在 650 px 起排双列、超过 1000 px 排三列；宽屏最大宽度与瀑布流间距分别由 `layout.wideWidth` 与 `layout.masonryGap` 控制。
- **封面与卡片**：默认保留封面叠字（`overlay`），可选左图右文（`side`）或上图下标题（`stacked`）。`posts.entryAnimation` 默认关闭，开启后点击标题或封面触发入场动效。详情页可在正文卡片内显示封面或替换顶部横幅。启用自动首图（`posts.autoCover`）后，手写封面或 WordPress 特色图仍优先，未指定时提取正文首张可用图片（跳过遮罩与友链头像）。
- **自动摘要**：默认截取 175 个字符，可调整长度（`excerptLength`）、显示行数（`excerptLines`）和短代码保留方式（`text` 或 `omit`）。自动摘要会跳过行内代码与代码块（搜索索引仍可匹配代码）；若版本号、地址等关键信息写在代码里，建议在 `excerpt` 中手写简介。
- **文章信息**：可分别开关发布时间、更新时间、作者、分类、字数与阅读时长并调整显示顺序（`metaOrder`）；简洁模式（`simpleMeta`）隐藏日期、分类与作者，支持仅在详情页生效（`simpleMetaScope: "detail"`）。独立页面可在「独立页面」分组单独开关封面、分享、作者、发布时间与阅读统计（`pages.*`）。
- **阅读统计**：`posts.argonCounting` 默认开启，逐字统计汉字并按连续片段统计词数（Markdown 列表按渲染结果计数，详情优先使用短代码展开前的统计；含剧透的文章只统计可见内容）；关闭后恢复逐字计数。`posts.readingSpeed` 可分别配置汉字/分钟、英文词/分钟与代码行/分钟速率。`[hide_reading_time]` 默认隐藏整行（`hideReadingScope: "row"`），设为 `"time"` 可保留字数、只隐藏时长。
- **归档与首页排除**：点击归档年份或月份默认打开分页文章卡片（`archiveView: "cards"`），设为 `"timeline"` 可在原时间线上按年月筛选；`archiveMonths` 控制是否显示月份节点；`authorArchive` 为作者名添加链接并按显示名归集文章。首页排除分类或标签填写名称或别名（每行一个），被排除的文章仍保留在搜索、归档、订阅与站点地图中。
- **正文排版与代码块**：支持标题样式（`plain` / `underline` / `bar`）、日期格式（`YMD` / `DMY` / `MDY`）、参考文献标题（`referenceTitle`）与中西文间距（`pangu`）。代码块支持 `github` 与 `vitesse` 双主题配色、行号与透明行号；`posts.codeWrap` 默认为 `"mobile"`（仅窄屏 < 768 px 自动换行），也可设为 `true`（始终换行）或 `false`（始终不换行），读者可单独切换单个代码块，复制始终使用原始代码。
- **图片加载**：默认保留图片尺寸，启用原生懒加载与异步解码，可配置预取距离（`lazyThreshold`）、过渡效果（`lazyEffect`）与占位（`lazyPlaceholder`）；首屏文章封面优先加载。
- **分享与赞赏**：分享支持微信（浏览器本地生成二维码）、豆瓣、QQ、QQ 空间、微博、Facebook、Twitter、Telegram 与复制链接，可自定义启用渠道与顺序。赞赏按钮位于正文之后、附言与标签之前，支持收款码图片（外链或 `public/` 路径）或赞赏链接，两项均空时隐藏。
- **过时提醒、相关文章与附言**：过时提醒支持按发布日或更新日计算（完整天数严格大于阈值才提示，`0` 或 `-1` 关闭），支持行内或右上角浮动提示（8 秒后自动关闭，悬停或聚焦暂停），支持 `%basis%`、`%days%`、`%date_delta%`、`%post_date_delta%`、`%modify_date_delta%`。相关文章可按共同标签、分类或两者匹配，支持相关度、发布/更新时间、标题、作者、ID 或随机排序及方向控制，篇数设为 `0` 关闭。文末附言支持 `%title%`、`%author%`、`%url%`、`%link%` 与 `%title_link%`。

#### 逐篇设置

在「文章与阅读 → 逐篇设置」输入永久 ID（如 `md/welcome` 或 `wp/42`），规则保存在本机配置的 `articleOverrides` 中，无需修改 WordPress 源站。Markdown 也可直接在 Frontmatter 中设置 `display` 字段。优先级为：**文章内 `display` > 本地 `articleOverrides` > 全站默认值**。

```yaml
display:
  showToc: true
  cover: detail          # both、list、detail、none
  autoCover: true
  coverPosition: banner  # card 或 banner
  showPublished: true
  showUpdated: true
  showAuthor: true
  showCategories: true
  simpleMeta: false
  simpleMetaScope: both  # both 或 detail
  showWordCount: true
  showReadingTime: false
  hideReadingScope: row  # row 或 time
  outdatedDays: 0
  outdatedMode: never    # always 或 never（省略时按 outdatedDays 判断）
  footerNote: "%author% · %link%" # 设为 "" 可关闭单篇附言
  showShare: true
  showDonation: false
```

Markdown 独立页也支持 `cover`、`publishedAt`、`updatedAt` 与上述展示字段（过时提醒、文末附言与赞赏仅适用于文章）。

### 配置文件

| 文件 | 说明 |
| --- | --- |
| [src/config/site.defaults.json](src/config/site.defaults.json) | 随仓库发布的默认配置 |
| `src/config/site.settings.json` | 本机个人配置，由配置页生成，已被 Git 忽略 |
| `.env`（参考 [.env.example](.env.example)） | 内容源覆盖、WordPress 源站地址与认证凭据 |
| [wrangler.jsonc](wrangler.jsonc) | Cloudflare Worker 名称、兼容性与运行时绑定配置 |

内容源优先级：**进程环境变量 `CONTENT_SOURCE` > Vite 环境文件 > 站点配置**（默认 `markdown`）。若需通过配置页切换内容源，请移除环境变量中的 `CONTENT_SOURCE`（切勿设为空字符串）。配置页与 `astro dev` 读取 `development` 环境，构建与部署脚本读取 `production` 环境，可通过 `npm run deploy:plan` 核对生产构建的实际内容源。

WordPress 开发服务会优先从 `.dev.vars.<环境名>` 或 `.dev.vars` 读取回源变量；存在该文件时请将回源变量集中放在其中，否则沿用 Vite 环境变量。`WP_CACHE_TTL` 会覆盖配置页保存的缓存时长。

---

## 内容管理

### 1. 本地 Markdown

- **目录与加载**：文章默认位于 `content/posts/`，独立页面位于 `content/pages/`，两者均只加载 `.md` 文件，目录可在「站点信息 → 内容源与开发」修改，完整字段校验见 [src/content.config.ts](src/content.config.ts)。
- **独立页面路由**：不计入文章统计与归档。顶层页面如 `about.md` 映射为 `/about`，子目录页面或与[固定路由](src/utils/url.ts)重名的页面映射为 `/pages/...`（如 `archives.md` → `/pages/archives`）。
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

#### 文章永久 ID

新文章可省略 `articleId`。本地执行 `npm run build` 时，[文章 formatter](integrations/format-posts.ts) 会为缺失 ID 的非草稿文章自动向 Frontmatter 开头补写 `articleId: md/<UUID>`（跳过草稿与独立页面；`dev` 和 `check` 不会修改文件）。

- **Git 自动发布**：提交前运行 `npm run format:posts` 将生成的 `articleId` 随文章一起提交；CI 环境只校验不写入，缺少 ID 会报错终止构建。
- **迁移与改名**：重命名、移动文件或调整分类/日期时保留原 `articleId`；复制旧文写新文章时请删除副本的 `articleId` 与 `wordpress_id`。从 WordPress 迁移时可写 `articleId: wp/42` 或保留 `wordpress_id: 42` 由 formatter 自动转换。
- 菜单中的 `post` 引用、详情页 `data-article-id` 与搜索索引均使用同一永久 ID，文章改址后菜单链接自动更新。

#### 短代码与友链

- **展示原文**：行内用反引号包住（如 `` `[br]` ``），或在 Markdown 中转义 `\[br\]`；整段示例可使用代码块或 `[noshortcode]…[/noshortcode]`。
- **跨段容器**：将 `[collapse]` 与 `[/collapse]` 等容器标记各占独立一行且置于同一层级；时间轴、友链字段与进度条说明按纯文本解析，网址直接填写。
- **公式与金额**：支持 `$2x+1$` 行内公式与前后各占一行的 `$$` 块公式；同段出现多个美元金额时写成 `\$100 和 \$200`。

##### 支持的短代码一览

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

更多写法可参考示例文章：[项目里程碑](content/posts/project-roadmap-and-links.md) 与 [短代码示例](content/posts/argon-shortcodes-guide.md)。

### 2. 对接 WordPress

源站无需安装 Argon 主题。Astro 通过 WordPress REST API 读取 `content.rendered`，清洗 HTML 后还原已渲染的 Argon 区块、Gutenberg 区块与文本短代码；第三方插件脚本会被移除，部分内联对齐与列宽样式不保留。

- **首页与路由**：`wordpress.homepage` 默认为 `"source"`（跟随源站静态首页，文章列表在 `/page/1`；未找到静态首页或设为 `"posts"` 时，首页直接展示文章列表）。文章路径按最小分类 ID 确定，父分类归档自动汇总子分类文章，并兼容识别旧永久链接、日期归档与搜索跳转。
- **摘要与阅读信息**：优先使用 WordPress 手写摘要，缺失、仅含 `[…]` 占位符或存在剧透时自动从可见正文截取。若源站已将 `[hide_reading_time]` 展开为空，可在「逐篇设置」中按 `wp/<ID>` 关闭该篇的字数与阅读时长。
- **署名、日期与正文**：作者优先取 REST 公开返回的显示名，缺失时回退站长名称；日期与路径统一按 `site.timeZone` 格式化。支持识别带 TeX 源码的 `span.katex` / `span.katex-display`；原始 `<pre><code>` 对[预载语言](src/content-sources/pipeline/highlight.ts)启用 Shiki 高亮，带 `no-hljs` 或普通 `<pre>` 保留原样。支持的 YouTube、Vimeo 与哔哩哔哩嵌入转为观看链接，其他 `iframe` 与 `hidden` 元素会被过滤；`data-pagefind-ignore` 区域可见但不计入目录、统计与搜索。

Worker 仅读取**已公开且未加密**的内容。参考 [.env.example](.env.example) 在 `.env` 中配置（若希望在配置页切换内容源，请省略 `CONTENT_SOURCE`）：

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

---

## 构建与部署

运行 `npm run deploy:plan` 查看当前内容源对应的部署平台与检查命令。使用 Git 自动发布时，如需沿用本机站名、外观或目录设置，请在构建前生成 `src/config/site.settings.json`（缺失时使用仓库默认配置）。

### Markdown 静态站 → Cloudflare Pages

```bash
npm run format:posts -- --check
CONTENT_SOURCE=markdown npm run check
CONTENT_SOURCE=markdown npm run deploy:pages:check
npm run preview
```

- **Git 自动部署**：在 Cloudflare Pages 连接仓库，设置环境变量 `CONTENT_SOURCE=markdown`，构建命令为 `npm run build`，输出目录为 `dist`。
- **命令行直接上传**：确认 `npx wrangler whoami` 已登录并导出 32 位 `CLOUDFLARE_ACCOUNT_ID`（CI 中还需 `CLOUDFLARE_API_TOKEN`）：

```bash
# 创建或复用同名项目并发布预览
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name my-blog --branch preview \
  --create --production-branch main

# 已有项目发布预览
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name my-blog --branch preview

# 发布到生产环境
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name my-blog --branch main --production
```

### Markdown 静态站 → Vercel / GitHub Pages

在平台构建环境设置 `CONTENT_SOURCE=markdown`，构建命令为 `npm run build`，输出目录为 `dist`（Pagefind 索引已自动生成）：

- **Vercel**：框架选择 Astro，纯静态模式无需安装 Vercel 适配器。
- **GitHub Pages**：通过 GitHub Actions 发布 `dist/`。若部署在 `/仓库名/` 子路径下，目前导航、搜索与链接仍按根路径拼接，详见[静态托管说明](.agents/skills/deploy-cloudflare/references/static-hosts.md)。

### WordPress 动态站 → Cloudflare Workers

在 [wrangler.jsonc](wrangler.jsonc) 确认 Worker 名称，配置好 `WP_ORIGIN` 与所需凭据后先执行检查与试跑：

```bash
CONTENT_SOURCE=wordpress npm run check
CONTENT_SOURCE=wordpress npm run deploy:check
```

无凭据仅测试打包可运行 `CONTENT_SOURCE=wordpress WP_ORIGIN=https://example.invalid npm run deploy:check`（需要媒体签名时补充 `WP_MEDIA_SECRET=dry-run-only`）。确认真实源站、账号与 Worker 名称后执行正式发布：

```bash
CONTENT_SOURCE=wordpress npm run deploy
```

> 使用 Cloudflare Workers Builds 自动发布时，生产构建命令留空，部署命令填 `CONTENT_SOURCE=wordpress npm run deploy`。

#### 内网源站（VPC Service）

若源站通过 [Workers VPC Service](https://developers.cloudflare.com/workers-vpc/configuration/vpc-services/) 接入，在构建使用的 `wrangler.jsonc` 中添加 `vpc_services`（绑定名用 `VPC_SERVICE`，填入 `service_id`），保留 Astro 自动生成的入口（旧绑定 `WP_VPC` 仍支持 HTTPS，不能与 `VPC_SERVICE` 同时配置）。

- 若隧道连接的是 HTTP 源站，在 `WP_ORIGIN` 中填写 WordPress 虚拟主机名（如 `http://wordpress.example.com`），不要带非标准端口以免触发 WordPress 重定向。
- 建议使用独立的 `WP_MEDIA_SECRET` 对媒体代理签名，避免把公网入口的 Access 凭据传给内网服务。
- 本机调试真实 VPC 时，可在绑定上临时加上 `"remote": true`，构建后通过 `npx wrangler dev --config dist/server/wrangler.json --env-file /path/to/test.env --ip 127.0.0.1` 启动（`npm run preview` 默认使用 `--local`）。

---

## 目录结构与 Agent 支持

```text
├── .agents/skills/        # 内置 Agent Skills（配置、Cloudflare Pages/Workers 与静态托管）
├── content/               # 默认本地 Markdown 文章（posts/）与独立页面（pages/）
├── integrations/          # Astro 构建集成（永久 ID 补写、Pagefind 索引、构建产物校验）
├── public/                # 原样复制的静态资源与 Cloudflare _headers
├── scripts/               # 本机配置服务（config/）、Cloudflare 部署（cloudflare.mjs, pages.mjs）与文章格式化
├── src/
│   ├── components/        # 布局模块、导航、侧栏、文章卡片与详情组件
│   ├── config/            # 配置 Schema、默认值、环境变量与 Worker 校验
│   ├── content-sources/   # Markdown / WordPress 适配器与统一正文渲染管线（pipeline/）
│   ├── endpoints/         # RSS / Atom / Sitemap 端点与 WordPress 媒体代理
│   ├── icons/             # 构建期按需内联的 Font Awesome 与 Nucleo SVG 图标
│   ├── layouts/           # 基础布局、页面布局与归档/分类布局
│   ├── pages/             # 路由页面（首页、文章、独立页、归档、分类、标签、搜索、404 等）
│   ├── scripts/           # 客户端交互入口（main.ts）、核心工具（core/）与功能模块（features/）
│   ├── styles/            # Tailwind v4 样式、设计令牌与组件样式
│   └── utils/             # 日期、URL、Slug、分页、多语言与短代码语法工具
└── tests/                 # Node 原生单元测试与集成校验
```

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
- [Zod](https://zod.dev/) / [Iconify](https://iconify.design/) / [@simonwep/pickr](https://github.com/simonwep/pickr) — 配置校验、矢量图标与选色器组件
