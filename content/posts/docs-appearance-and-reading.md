---
articleId: md/c2e0b89b-6fd3-46c1-b34f-2d5e22c59c45
title: "外观主题、布局与阅读体验配置"
publishedAt: 2026-12-14 00:10:00
updatedAt: 2026-12-14 00:10:00
excerpt: "详解 Astro Argon Modern 的多栏布局、横幅、亮暗与 AMOLED 模式、站内搜索、图片灯箱、代码块、阅读统计以及逐篇独立设置规则。"
categories:
  - "主题文档"
tags:
  - "外观配置"
  - "多栏布局"
  - "阅读体验"
---

本文汇总主题外观、布局横幅、文章列表与正文阅读的详细配置说明，所有选项均可通过 `npm run config` 启动的本机配置页调整。必应每日一图、一言和文章文案的写法见[配置占位符](#配置占位符)。

## 外观与浏览

站点语言 `site.lang` 控制主题界面文案，支持简体中文（`zh-CN`）、繁体中文（`zh-TW`）、英语（`en-US`）与俄语（`ru-RU`），其他语言回退至简体中文；文章、菜单与站长自定义文案保持原文。

| 体验项 | 本机配置页中的对应设置 |
| --- | --- |
| 页面布局 | 在「布局与横幅」切换单栏（`single`）、双栏（`double`）、双栏反转（`double-reverse`）与三栏（`triple`，宽度 `≥ 1101 px` 时展开右栏；窄屏自动收起侧栏为抽屉），并可调整宽屏最大宽度（`layout.wideWidth`）与瀑布流间距（`layout.masonryGap`）。 |
| 顶部横幅 | 在「布局与横幅」选择常规、迷你、隐藏或首页全屏，可开关背景几何装饰（`banner.showShapes`）、底部波浪（`layout.showBannerWave`）、自定义高度与背景图。打字机速度按每字毫秒数（`banner.typingInterval`）设置，相同文案在站内导航时延续。隐藏横幅后，详情页封面回到卡片顶部。 |
| 切页动画和滚动 | 在「主题外观」分别控制站内无刷新导航、切页动画与平滑滚动（`native` / `instant` / `ease` / `pulse`）。选中卡片的入场动画需同时开启无刷新导航、切页动画与「文章与阅读」的入场选项，系统「减少动态效果」偏好优先。 |
| 顶栏与侧栏 | 「导航菜单」可配置图标、品牌链接、渐变遮罩、滚动模式（固定 / 自动收起 / 随页面滚动）、搜索框失焦收起与分组点击行为（默认仅展开，选择打开父级链接后箭头仍可展开子菜单）。 |
| 公告与浮动按钮 | 公告默认优先显示在右栏，右栏不可见时移至左栏或抽屉，也可手动指定位置。开启 `theme.collapseButtons` 后，窄屏下长按设置齿轮或聚焦后按 `Shift + Enter` 可收起或展开其他浮动按钮，当前标签页记住状态。 |

- **主题色** 在「主题外观 → 默认外观 → 预置颜色」点击任一色块即可套用原版主题色，选中项会显示勾号。也可用取色器或输入十六进制色值。点击「保存配置」后生效。「访客预设颜色」单独管理读者可选的色板。
- **主题与访客偏好**：在「主题外观」设置日间、夜间、AMOLED 纯黑、跟随系统或定时切换（默认夜间为 22:00 至次日 07:00，按访客本地时间判断），可单独开启「夜间默认纯黑」（`theme.defaultAmoled`）搭配跟随系统或定时切换；「切页后平滑回顶」（`theme.scrollAfterNavigation`）可独立开关，返回历史页或跳到锚点时保留原定位。手动切换亮暗仅影响当前标签页且刷新保留；在访客面板选择定时或跟随系统可恢复自动切换，AMOLED 纯黑可单独开关。访客设置面板还支持切换字体（Sans Serif / Serif）、卡片阴影、圆角大小（0–30 px）、页面滤镜（日落 / 暗化 /灰度）和自选主题色。设置面板允许用 Tab 移到外部，点击外部或按 Esc 即可关闭。取色器打开时，第一次按 Esc 只关闭取色器。
- **快捷按钮**：「访客设置」可单独启用夜间快捷按钮（`theme.showNightButton`）和浮动按钮换边（`theme.showSideButton`，桌面悬停或键盘聚焦显示换边入口，触屏可直接操作）。
- **站内搜索**：可从顶栏、移动导航或侧栏输入并回车提交。静态站、开发服务与 WordPress 共用 `/search-index.json`，按标题、摘要、正文、分类和标签匹配。多个关键词用空格分隔，可分散在不同字段中，但必须全部出现。单个或两个英文字母按完整单词匹配，其他词按字面子串匹配。静态站在首次检索时下载索引，站内无刷新切页时复用。WordPress 每次搜索都重新请求索引。静态构建仍提供 Pagefind 文件供其他工具使用。结果页沿用列表卡片样式，支持按 `q`、`page` 与 `post_type`（`post` 仅文章、`page` 仅独立页、`none` 全部取消）保留状态并在标题与摘要中高亮匹配词。
- **归档与阅读**：归档支持按年份、月份跳转，或通过日期选择器与文章日期筛选当天（`/archives?date=2026`、`2026-04`、`2026-04-12`；静态站筛选依赖 JavaScript）。正文目录支持层级编号（`posts.tocNumbered`）与最大层级（`posts.tocDepth`），并随滚动高亮。悬停脚注或在触屏轻点上标可预览格式与链接，「跳至脚注」查看完整内容，文末回链返回引用处；内容与格式相同的匿名 `[ref]` 会自动合并并保留各引用点回链。
- **图片灯箱**：默认将同篇正文图片组成图集（`posts.imageMode: "gallery"`），也可切换为单图放大（`zoom`），带链接的图片保留原操作。图集支持滚轮、方向键或左右滑动切换，`G` 展开缩略图，`F` 切换全屏，`Esc` 退出；按住 `Ctrl`/`⌘` 滚动或按 `+`/`-` 缩放（可在 `posts.imageZoom` 设为按原图 `natural` 或双倍 `double` 放大），放大后可拖动，`0` 复位；无操作超过 `posts.imageIdle`（默认 3 秒）自动隐藏工具栏；触屏可轻点显隐工具栏、双击或双指缩放；未放大时可纵向滑动关闭。将 `posts.imageWheel` 设为 `zoom` 可直接滚轮缩放（单图图集始终滚轮缩放）。单图放大模式可设置比例（`zoomScale`）、时长（`zoomDuration`）与缓动（`zoomEasing`），点击或滚动退出。
- **夜间阅读**：夜间与纯黑模式使用独立配色；正文插图亮度默认降至 90%，在灯箱中可查看原色；开启「暗化」滤镜时保持单次降亮，避免重复变暗。

---

## 图片与横幅怎么搭配

将图片放进 `public/`，点击配置项下方的「选择站内图片」，按目录或文件名搜索。横幅、日夜背景、顶栏标志、头像和收款码都可以使用这个选择器。选择图片只会填入地址，清除地址也会保留原文件。外部图片需要点击「预览外链」才会在配置页加载。

- 在「布局与横幅 → 顶部横幅」关闭透明横幅并清空横幅背景图，即可选择「样式 1」至「样式 7」。`banner.gradient` 的值依次为 `primary`、`default`、`dark`、`success`、`info`、`warning`、`danger`。标题留空会沿用站点名称。浅色图片可以搭配标题阴影（`banner.textShadow`）与顶栏渐变遮罩（`navbar.mask`）。
- 要让页面背景延伸到横幅，先在「主题外观 → 页面背景」设置背景图与不透明度（`theme.backgroundOpacity`），再开启「透明横幅」（`banner.transparent`）。夜间背景图留空时沿用日间图。详情页用文章封面替换横幅时，封面优先。
- 「主题外观」里的夜间默认纯黑（`theme.defaultAmoled`）可搭配跟随系统或定时切换。访客已保存的偏好优先。切页后平滑回顶（`theme.scrollAfterNavigation`）可独立开启，返回历史页或跳到锚点时保留原定位。
- 「导航菜单 → 顶栏与搜索」可设置标志显示方式（`navbar.brandDisplay`：`auto` / `both` / `text` / `logo` / `none`）。品牌链接（`navbar.brandLink`）留空即可关闭跳转。顶栏毛玻璃（`navbar.blur`）可单独控制。个人侧栏署名（`leftbar.authorName`）留空沿用站点作者。
- 在「导航菜单」下可编辑顶栏菜单、侧栏菜单、左侧栏作者链接、左侧栏友情链接。后两项也可以在「侧栏与页脚」里编辑，两处共用同一份草稿。作者链接（`leftbar.socialLinks`）每行两个，友情链接（`leftbar.friendLinks`）每行一个，均可省略图标或留空整组。
- 「侧栏与页脚 → 左侧栏『功能』标签」可勾选分类目录、标签云和近期文章，并调整顺序（`leftbar.tools`）。没有内容时自动隐藏。近期文章数量沿用右侧栏设置。
- 收录独立页面后可以关闭显示搜索筛选器（`search.showFilters`），搜索范围仍包括文章和独立页面。显示筛选器时可按需开启「独立页面优先」（`search.pageFirst`）和设置默认筛选（`search.defaultType`：`all` / `post` / `page`），网址中的筛选条件优先。

## 配置占位符

### 必应每日一图与一言

下表中的占位符要单独填入对应输入框，保留两端的双连字符。清空或换成普通内容即可停用。

| 功能 | 配置页位置 | 配置字段 | 填写内容 |
| --- | --- | --- | --- |
| 必应每日一图 | 布局与横幅 → 顶部横幅 → 横幅背景图 | `banner.coverImage` | `--bing--` |
| 一言 | 侧栏与页脚 → 个人侧栏 → 左栏副标题或格言 | `leftbar.subtitle` | `--hitokoto--` |

**必应每日一图仅用于顶部横幅。** 选择「常规」「迷你」或「首页全屏」，关闭「透明横幅」，填入 `--bing--`。点击「预览外链」可查看当天图片。保存后保留占位符，日间和夜间页面背景图不支持此写法。隐藏横幅、启用透明横幅或文章封面替换横幅时，该页不会请求每日一图。

**换图时间取决于必应发布新图的时间。** WordPress 动态站由 Worker 按「站点信息 → 语言与时区」中的站点语言读取[必应主页图片](https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=zh-CN)。Markdown 静态站由浏览器读取[微软壁纸目录](https://bingwallpaper.microsoft.com/api/BWC/getHPImages)，可能与中文区的选图和更新时间不同，无需每天构建。

整页刷新会重新核对图片，必应尚未换图时会继续显示同一张。站内切页复用当前小时的结果。页面保持打开时，按站点时区每逢整点检查一次，后台标签页在恢复可见时补查。配置页可再次点击「预览外链」手动核对。

同一标签页会记住上次成功显示的图片编号。刷新时先用这张图，新图加载成功后再替换。首次等待时沿用顶栏底色。取图失败时保留旧图，没有可用图片或禁用 JavaScript 时使用原有横幅底色或渐变。

**一言只替换左栏副标题。** 访客浏览器向[一言接口](https://v1.hitokoto.cn)请求一句格言，站内无刷新切页时复用。请求失败时隐藏副标题。若想固定显示一句话，直接填写文字即可。

### 过时提醒与文末附言

在「文章与阅读 → 过时提醒与附言」中，以下占位符可以和普通文字组合使用。

| 输入框 | 占位符 | 显示内容 |
| --- | --- | --- |
| 过时提醒文案 | `%basis%` | 按设置显示「发布」或「上次更新」，没有更新日期时使用「发布」 |
| 过时提醒文案 | `%days%`、`%date_delta%` | 按提醒起算时间计算的完整天数 |
| 过时提醒文案 | `%post_date_delta%`、`%modify_date_delta%` | 分别为距发布、距上次更新的天数，缺少更新时间时两者相同 |
| 文末附言、文末附加 HTML | `%title%`、`%author%` | 文章标题、作者名称 |
| 文末附言、文末附加 HTML | `%url%`、`%link%`、`%title_link%` | 纯文本地址、可点击的网址、链接到原文的标题 |

例如，过时提醒可填写 `本文距%basis%已有 %days% 天。`，文末附言可填写 `作者 %author% · 原文 %title_link%`。逐篇附言也支持这些文末占位符。使用「文末附加 HTML」时，将占位符放在标签之间的正文里。

## 自定义内容

「站点信息 → 基本信息」可填写 SEO 关键词（`site.keywords`）。「侧栏与页脚 → 站点公告」可启用公告 HTML（`rightbar.announcement.html`），在「侧栏与页脚 → 高级 · 全站 HTML 与脚本」中将代码放入页头（`site.headHtml`）或页面末尾（`site.bodyEndHtml`）。这些代码会随页面公开，务必只填写可信内容，不要放入密钥，且只在正式页面中生效。

「为自定义 HTML 加载正文样式」（`site.customHtmlArticleStyles`）默认关闭。使用统计脚本或普通链接时无需开启。页头、页尾、页脚或 HTML 公告需要代码块等正文样式时再开启。文章和独立页始终加载这些样式。

「文章与阅读 → 过时提醒与附言」的文末附加 HTML（`posts.footerHtml`）显示在文本附言之后。可在段落内使用 `%title_link%` 生成指向原文的标题链接，或使用 `%title%`、`%author%`、`%url%`、`%link%`。文章里单独设置的附言仍按纯文本展示。

## 文章与阅读

Markdown 和 WordPress 共用「文章与阅读」设置。置顶仅影响首页文章列表，分类、标签、时间归档与上下篇均按发布时间排序。

- **分类和标签链接**：在文章详情页点击分类或标签会在新标签页打开，便于回到当前阅读位置；在列表、归档、搜索结果与侧栏中则在当前页浏览。
- **列表排版**：普通单列与双列对应 `layout.postListColumns` 的 `1` 和 `2`（普通双列在窗口不足 768 px 时回落为单列）。瀑布流按主栏可用宽度（见 `src/utils/layout.js`）决定列数并依次填入最短一列：双列瀑布流（`masonry`）≥ 650 px、三列瀑布流（`masonry-3`）≥ 800 px，自适应瀑布流（`masonry-auto`）在 650 px 起排双列、超过 1000 px 排三列；宽屏最大宽度与瀑布流间距分别由 `layout.wideWidth` 与 `layout.masonryGap` 控制。
- **封面与卡片**：默认保留封面叠字（`overlay`），可选左图右文（`side`）或上图下标题（`stacked`）。`posts.entryAnimation` 默认关闭，开启后点击标题或封面触发入场动效。详情页可在正文卡片内显示封面或替换顶部横幅。启用自动首图（`posts.autoCover`）后，手写封面或 WordPress 特色图仍优先，未指定时提取正文首张可用图片（跳过遮罩与友链头像）。
- **自动摘要**：默认截取 175 个字符，设为 0 时仅保留手写摘要。可调整长度（`excerptLength`）、显示行数（`excerptLines`）和短代码保留方式（`text` 或 `omit`）。自动摘要会跳过行内代码与代码块（搜索索引仍可匹配代码）；若版本号、地址等关键信息写在代码里，建议在 `excerpt` 中手写简介。
- **文章信息**：可分别开关发布时间、更新时间、作者、分类、字数与阅读时长并调整显示顺序（`metaOrder`）；简洁模式（`simpleMeta`）隐藏日期、分类与作者，支持仅在详情页生效（`simpleMetaScope: "detail"`）。独立页面可在「独立页面」分组单独开关封面、分享、作者、发布时间与阅读统计（`pages.*`）。
- **阅读统计**：`posts.argonCounting` 默认开启，逐字统计汉字并按连续片段统计词数（Markdown 列表按渲染结果计数，详情优先使用短代码展开前的统计；含剧透的文章只统计可见内容）；关闭后恢复逐字计数。`posts.readingSpeed` 可分别配置汉字/分钟、英文词/分钟与代码行/分钟速率。`[hide_reading_time]` 默认隐藏整行（`hideReadingScope: "row"`），设为 `"time"` 可保留字数、只隐藏时长。
- **归档与首页排除**：点击归档年份或月份默认打开分页文章卡片（`archiveView: "cards"`），设为 `"timeline"` 可在原时间线上按年月筛选；`archiveMonths` 控制是否显示月份节点；`authorArchive` 为作者名添加链接并按显示名归集文章。首页排除分类或标签填写名称或别名（每行一个），被排除的文章仍保留在搜索、归档、订阅与站点地图中。
- **正文排版与代码块**：支持标题样式（`plain` / `underline` / `bar`）、日期格式（`YMD` / `DMY` / `MDY`）、参考文献标题（`referenceTitle`）、中西文间距（`pangu`，由 CSS 排版，复制时保留原文，不支持的浏览器保持原排版）、阅读进度条（`readingProgress`）与文末上下篇导航（`showAdjacent`）。公式渲染（`posts.math`）、语法高亮（`posts.codeHighlight`）与代码块工具栏（`posts.codeStyle`）可独立开关。代码配色（`posts.codePalettes`）支持为亮色与暗色模式分别选用 Argon 原版配色、Shiki 内置主题，或导入 VS Code JSON 主题，并支持微调前景、背景、关键字、字符串、变量、函数与注释颜色；`posts.codeThemeMode` 可设为随页面亮暗自动切换（`auto`）、固定亮色或固定暗色，`posts.codeTransparent` 控制透明背景。工具栏启用时可设置行号、透明行号与折叠/全屏/复制；`posts.codeWrap` 默认为 `true`（始终换行），也可设为 `false`（不换行）或 `"mobile"`（仅窄屏 < 768 px 自动换行），读者可单独切换单个代码块，复制始终使用原始代码。
- **正文图片**默认保留图片尺寸，启用原生懒加载与异步解码，可配置预取距离（`lazyThreshold`）、过渡效果（`lazyEffect`：`fade` 淡入 / `slideDown` 向下展开 / `none` 无过渡）与占位（`lazyPlaceholder`：`none` / `color` / `pulse` / `loader1`–`loader11`）。11 款 SVG 加载动画位于 `public/public-loaders/`，支持在配置页就地预览。单图放大支持自定义 `cubic-bezier(.4,0,0,1)` 等曲线。
- **横幅与封面**单独加载。横幅有图时优先加载横幅图。详情页卡片封面和文章列表第一张卡片的封面会立即加载，横幅无图时获得高优先级。首页使用全屏横幅时，列表封面均延迟加载。
- **分享与赞赏**：分享支持微信（浏览器本地生成二维码）、豆瓣、QQ、QQ 空间、微博、Facebook、Twitter、Telegram 与复制链接，可自定义启用渠道与顺序。赞赏按钮位于正文之后、附言与标签之前，支持收款码图片（外链或 `public/` 路径）或赞赏链接，两项均空时隐藏。
- **过时提醒、相关文章与附言**：过时提醒支持按发布日或更新日计算（满整天且超过设定天数后才提示，设为 `0` 关闭），支持行内或右上角浮动提示（8 秒后自动关闭，悬停或聚焦暂停），支持 `%basis%`、`%days%`、`%date_delta%`、`%post_date_delta%`、`%modify_date_delta%`。相关文章可按共同标签、分类或两者匹配，支持相关度、发布/更新时间、标题、作者、ID 或随机排序及方向控制，最多推荐 100 篇，篇数设为 `0` 关闭。文末附言支持 `%title%`、`%author%`、`%url%`、`%link%` 与 `%title_link%`。

### 自定义 Shiki 配色

在「文章与阅读 → 代码块」里，浅色和深色可以分别选主题，默认使用 GitHub Light 和 GitHub Dark。展开主题下拉框，最上方的 **JetBrains** 分组里，浅色可选 `idea`、`intellij-light`，深色可选 `darcula`、`base16/darcula`。希望全天使用 Darcula 时，把代码配色模式设为「固定深色」，再选 `darcula`。名称相近的 `dracula` 有独立配色。

下拉框保留了 Argon 原表的 285 个条目，包括 176 个 base16 条目。`darkula` 是 `darcula` 的旧拼写，`pojoaque.jpg` 使用 `pojoaque` 的配色和原版背景纹理。遇到原版与 Shiki 同名的方案，可按分组区分。旧设置中的 Shiki 主题继续沿用。配色按原版色值映射到 Shiki 语法规则，不同分词器对同一段代码的着色范围可能略有差异。

展开「自定义浅色配色」或「自定义深色配色」即可选色、填写六位十六进制色值或调整注释斜体。清空单个色值即可恢复主题色。切换主题会保留微调值，点击「恢复主题原色和字形」可一起重置。

导入 VS Code 主题时请选择独立的 JSON 文件。文件须包含 `tokenColors` 数组，支持 `colors` 中的 `editor.foreground` 和 `editor.background`。请先合并 `include` 引用并移除注释。导入后可在示例中核对颜色，保存配置并重新构建后，Markdown 和 WordPress 文章会共用这套设置。未标注语言的代码使用主题的普通文本色和背景色，按语法着色需要在代码围栏或 HTML 的 `language-*` 类中指定受支持的语言。

### 逐篇设置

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
