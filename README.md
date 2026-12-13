# Astro Argon Modern

基于 [Astro](https://astro.build/) 和 [Tailwind CSS v4](https://tailwindcss.com/) 构建的博客主题，外观与交互参考自 [Argon](https://github.com/solstice23/argon-theme)。支持 **Markdown 静态构建**（可部署到 Cloudflare Pages、Vercel、GitHub Pages）和 **WordPress 动态渲染**（部署到 Cloudflare Workers）两种模式。

## 特性

- **多种布局与主题**：支持单栏、双栏、反向双栏和三栏布局，文章列表可选单列、双列或瀑布流。内置日间、夜间、AMOLED 纯黑、跟随系统与定时切换模式，支持自定义主题色、圆角（0–30px）、阴影、字体（Sans Serif / Serif）、毛玻璃、沉浸式主题色、日夜间背景图及访客滤镜（日落 / 暗化 / 灰度）。
- **双内容源**：默认读取本地 Markdown 生成静态站点并集成 Pagefind 全文搜索（含 JSON 降级索引）；也可接入 WordPress REST API 动态渲染。
- **[订阅与站点地图](#订阅与站点地图)**：两种模式都提供 RSS 2.0、Atom 1.0 和 XML 站点地图。
- **写作支持**：内置 KaTeX 数学公式、Shiki 亮暗双主题代码高亮（支持复制、行号、换行、折叠与全屏）、Argon 常用短代码，以及字数与阅读时长统计。
- **轻量交互**：站内跳转时顶部进度条和右上角加载圈提示加载状态，默认保留当前卡片位置；开启进入文章动画后，选中卡片上移并显示加载圆点。支持长目录跟随、脚注悬停/轻点预览、多图灯箱、代码块工具栏和横幅打字机动画，矢量图标在构建时按需内联。

### 与原版 Argon 的差异

两种内容源都由 Astro 负责阅读界面和本地设置。文章可以按永久 ID（`articleId`）单独覆盖展示选项，WordPress 源站保持只读。

- 友链支持手写短代码（`[friend]`、`[friendlinks]`、`[sfriendlinks]`）和源站已渲染的 Argon 卡片，未接入 WordPress 书签管理。
- 归档按年、月分组并支持日期筛选，搜索可分别筛选文章或独立页。暂未提供分类组合搜索、评论与留言板、说说、密码保护文章、阅读量统计。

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
| `npm run config` | 启动本机配置页（支持 `-- --no-open`、`-- --port <端口>`；macOS 也可双击 [配置博客.command](配置博客.command)） |
| `npm run format:posts` | 为待发布的 Markdown 文章补写永久 `articleId`，加 `-- --check` 只校验 |
| `npm run dev -- --background` | 后台启动开发服务器。用 `npm run astro -- dev status` 查看状态，将 `status` 换成 `logs` 或 `stop` 可查看日志或停止服务 |
| `npm run check` | 运行 Astro 与 TypeScript 类型检查 |
| `npm test` | 运行单元测试与构建产物检查 |
| `npm run build` | 按当前内容源构建到 `dist/`。本地 Markdown 构建会补写缺失的[文章永久 ID](#文章永久-id) |
| `npm run preview` | 本地预览最近一次构建产物（Markdown 走 Astro，WordPress 走本地 Wrangler） |
| `npm run deploy:plan` | 输出当前内容源对应的部署平台与检查命令 |

---

## 站点配置

### 本机配置页

运行 `npm run config` 会启动只监听 `127.0.0.1` 的本机配置页，包含六个分类：**站点信息**、**主题外观**、**布局与横幅**、**文章与阅读**、**导航菜单**、**侧栏与页脚**。

- 首次打开读取[仓库默认配置](src/config/site.defaults.json)，保存后生成被 Git 忽略的 `src/config/site.settings.json`（采用 ETag 并发校验，防止旧窗口覆盖新保存的配置）。
- 配置页内的「预览」仅用于示意布局与配色；实际页面效果请运行 `npm run dev` 或 `npm run preview` 查看。
- 开发模式下默认在左下角显示外观测试面板（可在「站点信息 → 内容源与开发」通过 `dev.enableTestSwitcher` 关闭），用于临时测试布局、颜色与主题模式。

### 订阅与站点地图

将「站点地址」设为读者访问的公开网址（`site.url`）。订阅和站点地图使用这个地址生成绝对链接。Markdown 构建时生成文件，WordPress 由 Worker 按请求生成。以下路径由项目提供，请勿在 `public/` 下放置同名文件。

| 地址 | 内容 |
| --- | --- |
| `/rss.xml`、`/atom.xml` | 按发布时间倒序提供最近 20 篇公开文章的标题、作者、分类、标签、摘要和原文链接。置顶不改变订阅顺序。读者可从页脚复制链接，阅读器也能从页面头部自动发现订阅。 |
| `/sitemap.xml` | 收录首页、公开文章、独立页、归档、分类、标签和分页。跳过搜索、404 和重定向别名。文章与独立页有时间信息时优先使用更新日期。 |
| `/robots.txt` | 声明站点地图的完整网址。 |

保留站点域名和文章的 `articleId`，更改短名、调整分类或从 WordPress 转入 Markdown 后，阅读器仍能按原标识识别文章。草稿和密码保护文章不会收录。WordPress 默认每次核对公开状态，主动开启 `WP_PUBLIC_WINDOW` 后，撤稿和设密会受已有缓存窗口影响。已被阅读器保存的内容无法远程撤回。

### 外观与浏览

站点语言 `site.lang` 控制主题界面。支持简体中文、繁体中文、英语和俄语，例如 `zh-CN`、`zh-TW`、`en-US`、`ru-RU`。其他语言回退至简体中文。文章、菜单和自定义文案保留原文。

| 想调整的体验 | 本机配置页中的操作 |
| --- | --- |
| 首次打开与站内切页 | 在「布局与横幅」选择常规、迷你、隐藏或首页全屏。打字速度按每字毫秒数设置，相同文案在站内导航时延续。隐藏横幅后，文章封面回到卡片顶部。 |
| 切页动画和滚动 | 在「主题外观」分别控制站内无刷新导航、页面动画和平滑滚动。选中卡片的入场动画需要同时开启前两项和「文章与阅读」的入场选项。系统减少动态效果的偏好优先。 |
| 顶栏与侧栏 | 「导航菜单」可选图标、品牌链接、渐变遮罩、搜索框失焦收起和分组点击方式。分组默认仅展开，选择打开父级链接后，箭头仍可展开子菜单。 |
| 公告与浮动按钮 | 公告默认优先显示在右栏，右栏不可见时移到左栏或抽屉，也能指定位置。窄屏下可选开启 `theme.collapseButtons`，长按设置齿轮或聚焦后按 Shift + Enter 即可收起或展开其他按钮。当前标签页记住选择。 |

- **主题与访客偏好**：在「主题外观」设置日间、夜间、AMOLED 纯黑、跟随系统或定时切换（默认夜间为 22:00 至次日 07:00，使用访客设备当地时间）。手动切换亮暗只影响当前标签页，刷新后仍生效；在访客设置中选择定时或跟随系统即可恢复自动切换，纯黑偏好可单独开关。访客设置面板还支持切换正文字体（Sans Serif / Serif）、卡片阴影、圆角大小（0–30px）、页面滤镜（日落 / 暗化 / 灰度）和自选主题色。
- **快捷按钮与顶栏**：「访客设置」可单独启用夜间快捷按钮和浮动按钮换边（桌面悬停或键盘聚焦显示换边入口，触屏可直接操作）。「导航菜单」可设置顶栏固定、自动收起或随页面滚动；自动模式下滚过左栏菜单后下滚收起，上滚即恢复。
- **站内搜索**从顶栏、移动导航或侧栏输入，按回车提交。静态站优先用 Pagefind 匹配连续的中日韩文字。英文、含符号或空格的查询、Pagefind 未命中或加载失败时，使用 `/search-index.json`。开发服务和 WordPress 直接使用 JSON 索引。结果沿用列表的卡片样式、信息顺序、封面、标签和每页篇数，在标题和摘要中高亮匹配词。网址保留 `q`、页码 `page` 和搜索范围，`post_type=post` 仅查文章，`post_type=page` 仅查独立页，`post_type=none` 表示全部取消勾选，也兼容旧版空值。
- **归档与阅读**：归档支持按年份、月份跳转，或通过日期选择器与文章日期只看当天（`/archives?date=2026`、`2026-04`、`2026-04-12`；静态站筛选需 JavaScript）。正文目录可显示层级编号并随滚动高亮。悬停脚注或在触屏轻点上标可预览格式与链接，「跳至脚注」查看完整内容，文末回链返回引用处；内容与格式相同的匿名 `[ref]` 会合并并保留每个引用点回链。
- **图片灯箱**默认将同篇正文图片组成图集，也可在「文章与阅读」切换为单图放大。带链接的图片保留原操作。图集可用滚轮、方向键或左右滑动切换。`G` 展开缩略图，`F` 切换全屏，`Esc` 退出。按住 `Ctrl` 或 `⌘` 滚动，或按 `+`、`-` 缩放，放大后可拖动，`0` 复位。触屏可轻点显隐工具栏、双击或双指缩放。将 `posts.imageWheel` 设为 `zoom` 可直接滚轮缩放，图集只有一张图片时滚轮始终缩放。未放大的图集可纵向滑动关闭。单图放大模式可设置比例、时长和缓动，点击或滚动退出。
- **夜间阅读**使用独立的背景、卡片和文字配色。正文插图亮度降至 90%，在灯箱中可查看原色。访客主动选择「暗化」滤镜后，插图不会再额外变暗。

### 文章与阅读

Markdown 和 WordPress 共用配置页的「文章与阅读」选项。置顶只影响博客文章列表，分类、标签、时间归档和上下篇都按发布时间排序。

- **分类和标签**在文章详情页会打开新标签页，方便回到原来的阅读位置。在列表、归档、搜索结果和侧栏中，点击分类或标签会在当前页继续浏览。
- **列表排版**在「文章与阅读」里设置。普通单列与双列的 `layout.postListColumns` 分别为 `1` 和 `2`，普通双列在窗口不足 768 px 时回到单列。瀑布流按[主栏可用宽度](src/scripts/features/masonry.ts)决定列数，每篇填入当前最短的一列。双列瀑布流（`masonry`）至少需要 650 px，三列瀑布流（`masonry-3`）至少需要 800 px，宽度不足时显示单列。自适应模式（`masonry-auto`）在 650 px 起排双列，超过 1000 px 排三列。
- **封面与卡片**：默认保留封面叠字（`overlay`），可选左图右文（`side`）或上图下标题（`stacked`）。`posts.entryAnimation` 默认关闭，开启后点击标题或封面可看到进入文章动画（系统开启减少动态效果时跳过）。详情页可在正文卡片内显示封面或用它替换顶部横幅。启用自动首图（`posts.autoCover`）后，手写封面或 WordPress 特色图仍优先，未指定时从正文提取首张可用图片（跳过遮罩与友链头像）。
- **自动摘要**默认截取 175 个字符，可调整长度、显示行数和短代码保留方式（`text` 或 `omit`）。省略短代码只影响摘要。自动摘要会跳过行内代码和代码块，搜索仍可匹配代码。如果版本号、地址等关键信息写在代码里，建议在 Markdown 的 `excerpt` 或 WordPress 摘要栏中另写完整简介。
- **文章信息**可分别开关发布时间、更新时间、作者、分类、字数和阅读时长，并调整顺序。简洁模式隐藏日期、分类和作者，可选择仅在详情页生效。独立页可单独启用封面、分享、作者、发布时间和阅读统计。
- **阅读统计**默认逐字统计汉字，再把每段连续汉字计为一个词。Markdown 列表按渲染结果计数，详情优先使用短代码展开前的统计，两处字数可能不同。含剧透的文章只统计可见内容。关闭 `posts.argonCounting` 可恢复逐字计数。`[hide_reading_time]` 默认同时隐藏字数与时长，将 `posts.hideReadingScope` 设为 `time` 可只隐藏时长。
- **归档与首页**支持按年月浏览。点击归档年份或月份默认打开分页文章卡片。将 `posts.archiveView` 设为 `timeline` 可在原时间线上按年月筛选。`posts.archiveMonths` 控制月份节点。`posts.authorArchive` 为可见作者名添加链接，按显示名归集文章。首页排除分类或标签可填写名称或别名，每行一个，文章仍保留在搜索、归档、订阅和站点地图中。
- **正文排版**可选标题侧边线或下划线、日期顺序、参考文献标题和中西文间距。日期顺序只改变显示。
- **代码块**提供 GitHub 与 Vitesse 配色，可设置行号和行号背景。默认仅在窗口不足 768 px 时自动换行（`posts.codeWrap` 为 `"mobile"`）。原有的 `true` 和 `false` 分别表示所有屏幕默认换行和默认不换行。读者可单独切换每个代码块，调整窗口大小时保留本页已手动切换的状态。复制始终使用原始代码。
- **图片加载**默认保留正文图片的尺寸，启用原生懒加载和异步解码。可另设预取距离、占位和淡入效果，浏览器也可能自行提前加载。首屏文章封面优先显示。
- **分享与赞赏**：分享默认开启，可勾选渠道（微信、豆瓣、QQ、QQ 空间、微博、Facebook、Twitter、Telegram、复制链接）并排序，微信二维码由浏览器本地生成。赞赏按钮位于正文之后、文末附言与标签之前，支持收款码图片（外链或 `public/` 下站内路径）或赞赏链接，两项留空即隐藏。
- **过时提醒、相关文章与附言**：过时提醒可按发布日或更新日计算（完整天数严格超过阈值才提示，`0` 或 `-1` 关闭），支持行内或右上角浮动提示（8 秒后自动关闭，悬停或聚焦暂停），支持 `%basis%`、`%days%`、`%date_delta%`、`%post_date_delta%`、`%modify_date_delta%`。相关文章可按共同标签、分类或两者匹配，按相关度、发布时间、更新时间、标题、作者、ID 或随机顺序排列。排序方向支持自动、升序和降序，随机排序忽略方向。篇数设为 `0` 关闭。文末附言支持 `%title%`、`%author%`、`%url%`、`%link%` 与 `%title_link%`（HTML 字符按纯文本展示）。

#### 逐篇设置

在「文章与阅读 → 逐篇设置」输入永久 ID，例如 `md/welcome` 或 `wp/42`。规则存入本机配置的 `articleOverrides`，不需要改动 WordPress。Markdown 还可在 Frontmatter 中添加以下字段。优先顺序为文章内的 `display`、逐篇设置、全站默认值，省略的字段自动继承：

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

逐篇设置中，`outdatedMode: always` 始终显示过时提醒，`outdatedMode: never` 始终隐藏，省略时使用天数阈值。`footerNote: ""` 可关闭单篇附言。Markdown 独立页也可填写 `cover`、`publishedAt` 和上述 `display` 中的展示字段（过时提醒、文末附言与赞赏仅适用于文章）。

### 配置文件

| 文件 | 说明 |
| --- | --- |
| [src/config/site.defaults.json](src/config/site.defaults.json) | 随仓库发布的默认配置 |
| `src/config/site.settings.json` | 本机个人配置，由配置页生成，已被 Git 忽略 |
| `.env`（参考 [.env.example](.env.example)） | 内容源覆盖、WordPress 源站地址与认证凭据 |
| [wrangler.jsonc](wrangler.jsonc) | Cloudflare Worker 名称与运行时配置 |

选择内容源时，进程中的 `CONTENT_SOURCE` 优先于 Vite 环境文件，其次才是站点配置，默认值为 `markdown`。要从配置页切换，请移除环境变量中对该项的设置，留空会导致校验失败。配置页和开发服务默认读取开发环境，构建和部署脚本默认读取生产环境。可用 `npm run deploy:plan` 核对生产构建的内容源。

WordPress 开发服务优先使用对应的 `.dev.vars.<环境名>` 或 `.dev.vars` 读取回源设置。存在该文件时，请将回源变量放在同一文件中。否则沿用 Vite 环境变量。`WP_CACHE_TTL` 会覆盖配置页的缓存时长。

---

## 内容管理

### 1. 本地 Markdown

- **文章**默认存放在 `content/posts/`，独立页面默认存放在 `content/pages/`。两者都只加载 `.md` 文件。目录可在「站点信息 → 内容源与开发」修改，Frontmatter 字段见 [src/content.config.ts](src/content.config.ts)。
- **独立页面**不计入文章统计与归档。默认情况下，`about.md` 映射为 `/about`，子目录页面和与[固定路由](src/utils/url.ts)重名的页面使用 `/pages/...`，例如 `archives.md` 映射为 `/pages/archives`。
- **搜索范围**：默认包含公开独立页面。在配置页「导航菜单 → 顶栏与搜索」关闭「搜索包含公开独立页面」（`search.includePages: false`）可将它们从 Pagefind 和 JSON 搜索索引中排除（Markdown 模式需重新构建）。
- **署名与草稿**：可在文章和独立页的 Frontmatter 中填写 `author`（留空使用站长名称）。设置 `draft: true` 仅在 `npm run dev` 时可见。构建时文章目录必须存在，可以为空。
- **相对链接**：可直接指向文章或独立页面的 `.md` 文件，如 `[关于](../pages/about.md#简介)`，构建时自动替换为对应的站内路径，保留查询参数和锚点。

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

默认以文件名作为文章 slug，也可通过 `slug` 字段手动指定。未注明时区的时间按 UTC 解析，显示日期和文章路径使用 `site.timeZone`。要指定本地时间，可写成 `publishedAt: "2026-12-12T00:00:00+08:00"`。

#### 文章永久 ID

新文章可省略 `articleId`。本地首次构建 Markdown 站点时，[文章 formatter](integrations/format-posts.ts) 会把 `articleId: md/<UUID>` 写回文章开头的 Frontmatter。它只补全缺失的字段，跳过 `draft: true` 的草稿和独立页面。开发预览和类型检查不会修改文章。

- **Git 自动发布**时，提交前运行 `npm run format:posts` 将生成的 ID 随文章一起提交。CI 环境只校验不写入，缺少 ID 会停止构建。
- **改名、移动文件、调整分类和日期**时保留原 ID。复制文章写新篇时删掉副本的 `articleId` 和 `wordpress_id`。重复或冲突的 ID 会触发报错。
- **从 WordPress 迁移**时保留原编号。例如 WordPress 文章 42 的永久 ID 为 `wp/42`，Markdown 可直接写 `articleId: wp/42`，也可保留 `wordpress_id: 42` 让 formatter 自动补写（以单个 WordPress 站点为范围）。

两种内容源都提供 `post.articleId`。本地菜单的 `post` 字段可填写永久 ID，文章改址后菜单会自动指向当前地址。文章详情的 `data-article-id` 和 `search-index.json` 也使用同一个值。

#### 短代码与友链

- **展示原文**时，用反引号包住 `[br]` 或 `arr[br]`。正文中的 `A[br]B` 会换行。在 Markdown 中也可写 `\[br\]`，同段有链接或裸网址时依然显示字面文本。整段示例可用代码块或 `[noshortcode]…[/noshortcode]`。
- **跨段折叠**时，将 `[collapse]` 和 `[/collapse]` 各写在同一层级的独立行。包住列表或引用时，把结束标记放在列表或引用外。时间轴、友链字段和进度条说明按纯文本处理，网址请直接填写。
- **公式和金额**可以混写。用 `$2x+1$` 写行内公式，块公式用前后各占一行的 `$$`。同段出现多个美元金额时，将金额写成 `\$100 和 \$200`，避免被当作公式。

##### 常用短代码一览

- **友链卡片**：`[friend]`（单张）、`[friendlinks]` / `[sfriendlinks]`（分组列表）。每行按 `link|网址|站名|简介|头像` 填写，可在头像后继续添加成对的图标和链接，例如 `|fa-github|https://github.com/withastro`；`style` 可选 `1`、`1-square`、`2`、`2-big`。
- **容器与排版**包括 `[collapse]`/`[fold]`（折叠面板）、`[alert]`/`[warning]`（图标提示框）、`[admonition]`（左边框强调框，可指定 `title`、`icon` 和 `color`）、`[tabs]`/`[tab]`（选项卡）、`[timeline]`/`[timeline_item]`（时间轴）、`[hidden]`/`[hide]`/`[spoiler]`（剧透遮罩）。
- `[progressbar]` 未填进度时按 100% 展示，接受 0 到 100 之间的小数。`[timeline]2025/11|第一站|渡轮|栈桥[/timeline]` 会将年月和两行正文分别换行。`[post_time format="Y D"][/post_time]` 按站点时区显示年份和英文星期缩写。
- **行内与元数据**：`[label]`（徽章）、`[checkbox]`/`[todo]`（任务框）、`[progressbar]`（进度条）、`[ref]`（脚注）、`[br]`、`[hr]`、`[post_time]`、`[post_modified_time]`、`[hide_reading_time]`。
- **媒体与仓库**：`[github]`（GitHub 仓库卡片）、`[video]`、`[audio]`。

```markdown
[friend name="Astro" url="https://astro.build" desc="网站开发框架" avatar="/favicon.svg" /]

[friendlinks style="1"]
category|开发工具
link|https://astro.build|Astro|网站开发框架|/favicon.svg|fa-github|https://github.com/withastro
link|https://pagefind.app|Pagefind|静态搜索
[/friendlinks]
```

可在[项目里程碑](content/posts/project-roadmap-and-links.md)查看时间轴和友链写法，在[短代码示例](content/posts/argon-shortcodes-guide.md)查看折叠面板、进度条和选项卡。示例文章用于演示排版，阅读信息的显示规则见[文章与阅读](#文章与阅读)。

### 2. 对接 WordPress

源站无需安装 Argon 主题。Astro 读取 REST 返回的 `content.rendered`，清洗 HTML 后识别已有的 Argon 区块、普通 Gutenberg 内容和文本短代码。第三方插件脚本会被移除，部分内联对齐和列宽样式不会保留。

列表、详情页描述与搜索索引优先使用 WordPress 手写摘要。未填写摘要、接口只返回 `[…]` 等占位符或摘要泄露剧透时，按[自动摘要设置](#文章与阅读)从可见正文截取，超长时追加 `…`。

- **首页**：默认跟随源站（`wordpress.homepage` 为 `"source"`）。公开独立页的源站链接指向根路径时，该页作为首页，文章列表从 `/page/1` 进入；未找到静态首页或设为 `"posts"` 时，首页直接展示文章列表。
- **分类和旧链接**：按最小分类 ID 确定文章路径。父分类归档包含子分类文章，同一篇只计一次。能识别的旧永久链接、搜索和日期归档会跳转到本地页面。
- **阅读信息**在列表、搜索和详情共用显示规则。如果 WordPress 已把 `[hide_reading_time]` 展开为空串，请在「逐篇设置」按 `wp/文章编号` 关闭该文的字数和预计阅读时长。
- **署名和日期**优先使用 REST 公开返回的作者名，缺失时使用站长名称。显示日期、归档和文章路径都采用 `site.timeZone`。迁移旧文时请核对 REST 返回的 `date_gmt` 和 `modified_gmt`。空值或零日期可能导致列表、正文或搜索加载失败。
- **公式和代码**按源站 HTML 处理。可识别带 TeX 源码的 `span.katex` 和 `span.katex-display`，纯文本 `$…$` 和 `$$…$$` 会原样显示。代码块建议使用 `<pre><code class="language-js">…</code></pre>`。原始 HTML 代码只对[预载语言](src/content-sources/pipeline/highlight.ts)启用高亮。旧式 `<pre class="code">` 和标准 `<pre><code>` 均可使用工具栏，普通 `<pre>` 或带 `no-hljs` 的代码保留原样。要原样展示短代码，可用 `<code>` 或 `[noshortcode]…[/noshortcode]`。
- **正文**：移除带 `hidden` 属性的内容；`data-pagefind-ignore` 区域可见，但不计入目录、正文统计或搜索文本。支持的 YouTube、Vimeo 和哔哩哔哩嵌入视频转为观看链接，其他 iframe 会被过滤。

动态短代码 `[friendlinks sort="rand"/]` 需要源站先展开输出；若源站未渲染，请改用上面的成对短代码写法。

Worker 只读取**已公开且未加密**的文章、独立页面、分类、标签、导航菜单和媒体文件。参考 [.env.example](.env.example) 在 `.env` 中配置源站地址即可（若希望在配置页切换内容源，可省略 `CONTENT_SOURCE`）：

```dotenv
CONTENT_SOURCE=wordpress
WP_ORIGIN=https://example.invalid
```

| 环境变量 | 必填 | 说明 |
| --- | --- | --- |
| `WP_ORIGIN` | 是 | 仅填协议、域名和可选端口，不带子目录或 `/wp-json`。公网使用 HTTPS，本机开发回环地址和绑定了 `VPC_SERVICE` 的私网源站可使用 HTTP |
| `WP_CACHE_TTL` | 否 | Worker 数据缓存上限，默认沿用 `wordpress.cacheTtl`（初始为 60 秒），`0` 关闭缓存 |
| `WP_PUBLIC_WINDOW` | 否 | 默认 `0`，每次请求正文或搜索时核对公开状态。两项均大于零时，最多在两者中较短的秒数内复用正文，撤稿或设密后可能短暂显示旧内容 |
| `CF_ACCESS_CLIENT_ID` / `CF_ACCESS_CLIENT_SECRET` | 否 | 源站启用 Cloudflare Access 时成对填写 |
| `WP_USER` / `WP_APP_PASSWORD` | 否 | 默认匿名读取公开内容。仅当 REST API 要求认证时填写用户名和应用密码。缺一项或仅含空白时跳过整组，不影响 Cloudflare Access |
| `WP_MEDIA_SECRET` | 视配置而定 | 未提供完整 Access 凭据时，`proxy` 模式或私网绑定下的 `auto` 模式需要此签名密钥 |

旧配置 `WP_USERNAME` 仍可用，显式设置的 `WP_USER` 优先。仅当 `WP_USER` 非空且未设置 `WP_APP_PASSWORD` 时，才会读取 `WP_PASSWORD` 作为应用密码。请勿填写 WordPress 后台登录密码。

> 菜单读取（`wordpress.navigation`）默认优先抓取原站首页导航并在缺失时回退到本地菜单；媒体加载（`wordpress.media`）默认自动决定直连或走 `/wp-media/` 签名代理，均可在配置页调整。

---

## 构建与部署

运行 `npm run deploy:plan` 可查看当前内容源对应的部署平台与检查命令。使用 Git 自动部署时，如需沿用本机的站名、外观与内容目录，请在构建前将个人配置写入 `src/config/site.settings.json`（缺少该文件时使用仓库默认配置）。

### Markdown 静态站 → Cloudflare Pages

先在本地检查并预览：

```bash
npm run format:posts -- --check
CONTENT_SOURCE=markdown npm run check
CONTENT_SOURCE=markdown npm run deploy:pages:check
npm run preview
```

- **Git 自动部署**：在 Cloudflare Pages 中连接仓库，设置环境变量 `CONTENT_SOURCE=markdown`，构建命令为 `npm run build`，输出目录为 `dist`。
- **命令行直接上传**：确认 `npx wrangler whoami` 已登录并导出 `CLOUDFLARE_ACCOUNT_ID`（CI 中还需提供 `CLOUDFLARE_API_TOKEN`）：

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

在构建环境设置 `CONTENT_SOURCE=markdown`，构建命令为 `npm run build`，输出目录为 `dist`（Pagefind 索引已集成在构建流程中）：

- **Vercel**：框架选择 Astro，纯静态模式无需安装 Vercel 适配器。
- **GitHub Pages**：通过 GitHub Actions 发布 `dist/`。若部署在 `/仓库名/` 子路径下，目前导航、搜索和媒体链接仍按根路径拼接，详见[子路径说明](.agents/skills/deploy-cloudflare/references/static-hosts.md)。

### WordPress 动态站 → Cloudflare Workers

在 [wrangler.jsonc](wrangler.jsonc) 中确认 Worker 名称，配置好 `WP_ORIGIN` 与所需凭据后先执行类型检查与试跑：

```bash
CONTENT_SOURCE=wordpress npm run check
CONTENT_SOURCE=wordpress npm run deploy:check
```

仅测试打包时可运行 `CONTENT_SOURCE=wordpress WP_ORIGIN=https://example.invalid npm run deploy:check`。需要媒体签名时参照[试跑说明](.agents/skills/deploy-cloudflare-workers/SKILL.md#2-本地试跑与预览)。

确认真实源站、目标账号和 Worker 名称后，执行以下命令正式发布。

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
- [Zod](https://zod.dev/) / [Iconify](https://iconify.design/) / [@simonwep/pickr](https://github.com/simonwep/pickr) — 配置校验、矢量图标与交互组件
