---
name: configure-blog
description: "使用本机配置页编辑 Astro 博客的 site.settings.json。用户要打开设置、修改站点资料、主题、布局、文章阅读、导航、侧栏、页脚或 Markdown 与 WordPress 内容来源，或排查选项隐藏、保存后没变化时使用。"
---

# 在本机配置 Astro 博客

配置页只编辑被 Git 忽略的 `src/config/site.settings.json`。文件不存在时先加载[仓库默认值](../../../src/config/site.defaults.json)，首次保存时才创建；WordPress 仅作为内容源，此处的首页、导航、媒体和缓存选项只控制 Astro 的读取与展示方式。

## 启动与访问

1. 确认仓库根目录及 [package.json](../../../package.json) 中的 `config` 脚本。全新检出后在 Node.js ≥ 22.23.4 下执行 `npm ci`，已有依赖则直接启动。
2. 个人使用直接运行 `npm run config` 自动打开浏览器（macOS 也可双击 [配置博客.command](../../../配置博客.command)）。自动化操作或需指定端口时运行 `npm run config -- --no-open`（支持 `-- --port <端口>`，默认动态分配端口），再访问终端输出的 `http://127.0.0.1:<端口>/`。若本仓库已有配置服务在运行，可直接复用。
3. 若用户仅要求打开配置页，确认地址可访问后保持服务运行并告知本机地址即可（无需启动 Astro 开发服务）。提醒用户可在终端按 `Ctrl+C` 停止，或由助手代为关闭。

## 配置分类与字段范围

配置服务仅监听 `127.0.0.1`，通过版本校验（ETag / `If-Match`）防止旧标签页覆盖新配置，并由[配置校验规则](../../../src/config/schema.ts)校验写入。横幅背景图、日夜背景图、顶栏标志、作者头像与赞赏收款码均支持通过「选择站内图片」从 `public/` 目录选取（自动排除 `public-loaders/`、隐藏文件与符号链接）；外部图片 URL 需点击「预览外链」后才会在配置页加载预览。

| [配置页](../../../scripts/config/index.html)分类 | 包含分组与常用选项 |
| --- | --- |
| 站点信息 | **基本信息**（标题、副标题、描述、公开站点地址 `site.url`、SEO 关键词 `site.keywords`）、**作者资料**（名称、头像、简介、所在地）、**语言与时区**（`site.lang`、`site.timeZone`）、**内容源与开发**（`contentSource`、Markdown 目录、WordPress 首页/菜单/媒体/缓存，以及开发测试面板开关 `dev.enableTestSwitcher`） |
| 主题外观 | **默认外观**（亮暗模式、`theme.defaultAmoled` 夜间默认纯黑、定时起止时间、主题色、圆角、字体、阴影、沉浸色、毛玻璃）、**页面切换与滚动**（无刷新导航、切页动画、`theme.scrollAfterNavigation` 切页后回顶、平滑滚动）、**访客设置**（设置按钮、移动端按钮折叠 `theme.collapseButtons`、浮动按钮换边、夜间快捷按钮、自选主题色）、**预设颜色**、**页面背景**（日夜背景图 `dayBgImage`/`nightBgImage`、背景不透明度 `backgroundOpacity`） |
| 布局与横幅 | **页面布局**（栏数、文章列表列数/瀑布流、瀑布流间距、宽屏最大宽度、横幅底部波浪）、**顶部横幅**（样式、日间渐变 `banner.gradient`、透明横幅 `banner.transparent`、标题阴影 `banner.textShadow`、背景几何装饰、标题、高度、背景图、副标题列表与打字机间隔） |
| 文章与阅读 | **文章列表**（每页篇数、自动摘要长度/行数/短代码处理、首页排除分类或标签）、**封面与卡片**（展示范围、自动首图、详情位置、卡片样式、入场动画）、**文章信息**（发布/更新时间、作者、分类、字数、阅读时长、顺序、简洁模式及生效范围、Argon 计数与阅读速度、`[hide_reading_time]` 范围）、**正文阅读**（目录层级/编号、标题样式、日期格式、参考文献标题、中西文间距、作者归档）、**正文图片**（灯箱模式、滚轮行为、空闲隐藏、单图缩放比例/倍率/时长与 `cubic-bezier` 缓动、懒加载预取/效果 `fade`/`slideDown`/`none` 与 14 种加载占位含 11 款 SVG 动画）、**代码块**（数学公式 `posts.math`、语法高亮 `posts.codeHighlight`、代码块工具栏 `posts.codeStyle`、亮/暗独立配色 `posts.codePalettes` 含原版 Argon 配色与 JetBrains 分组、Shiki 内置主题/VS Code JSON 导入与语法颜色微调、跟随模式 `posts.codeThemeMode`、透明背景 `posts.codeTransparent`、行号、透明行号、自动换行 `posts.codeWrap` 默认开启，可选关闭或仅窄屏 `"mobile"`）、**文章归档**（卡片/时间线视图与月份节点）、**文章推荐与分享**（含 `relatedOrder` 与 `shareChannels`）、**过时提醒与附言**（含 `posts.footerHtml` 文末附加 HTML）、**独立页面**、**文章赞赏**、**逐篇设置**（按永久 ID 配置 `articleOverrides`，优先级与规则见[逐篇设置](../../../content/posts/docs-appearance-and-reading.md#逐篇设置)） |
| 导航菜单 | **顶栏与搜索**（标志 `navbar.logo`、显示方式 `brandDisplay`、品牌文案与链接、毛玻璃 `blur`、渐变遮罩 `mask`、滚动模式、分组点击行为、失焦收起、搜索开关/提示词、搜索包含独立页（`search.includePages`）、显示筛选器（`search.showFilters`）、独立页优先（`search.pageFirst`）、默认筛选（`search.defaultType`）与 WordPress 菜单来源）、**顶栏菜单**、**左侧栏菜单**、**左侧栏作者链接**、**左侧栏友情链接** |
| 侧栏与页脚 | **个人侧栏**（署名 `leftbar.authorName`、标题、副标题、统计、文章数链接 `leftbar.archiveUrl`、搜索开关）、**左侧栏作者链接**（`leftbar.socialLinks`）、**左侧栏友情链接**（`leftbar.friendLinks`）、**左侧栏「功能」标签**（`leftbar.tools`，分类、标签、近期文章可排序）、**站点公告**（含 `rightbar.announcement.html`）、**右侧栏**（公告位置、近期文章条数、分类/标签云开关）、**页脚**（版权文案、自定义 HTML、隐藏主题作者）、**高级 · 全站 HTML 与脚本**（`site.headHtml`、`site.bodyEndHtml`） |

## 修改与保存规范

- 「高级 · 全站 HTML 与脚本」中的 `site.customHtmlArticleStyles` 默认关闭。仅在自定义 HTML 需要正文样式时开启，文章和独立页始终加载正文样式。
- 顶栏和侧栏的「文章」菜单项填写永久 ID，例如 `md/welcome` 或 `wp/42`。直接填写路径或网址时选择「链接」。
- [配置占位符](../../../content/posts/docs-appearance-and-reading.md#配置占位符)中，`--bing--` 只填在「顶部横幅 → 横幅背景图」的 `banner.coverImage`，可点「预览外链」确认必应每日一图。横幅隐藏、透明或被文章封面替换时不加载。左栏一言用 `leftbar.subtitle` 的 `--hitokoto--`。两者都要保留占位符原文。
- 修改前先核对现有配置与未提交改动。若浏览器已有未保存草稿，另开标签页操作；仅做功能验证时使用独立测试配置，避免覆盖用户个人设置。
- 严格按用户要求修改对应字段。博客标题、作者、导航文字、横幅标题、描述与公告彼此独立，不要擅自联动改写，也不要删除被收起的备用菜单或轮播副标题。
- 点击「保存配置」或按 `⌘/Ctrl + S` 保存。遇校验报错按字段提示修正；遇 ETag 冲突（412）先记录当前改动，刷新加载最新版本后再合并保存。
- 配置器读取时会补上可省略字段的默认值，保存时写入完整配置。若 `site.settings.json` 因 JSON 语法损坏无法加载，先定位并修复原文件，不要直接覆盖。

## 效果验证

配置页顶栏「预览」用于查看布局、横幅、渐变、背景图与配色；验证真实文章、菜单与自定义脚本需在仓库根目录启动 `npm run dev -- --background` 并访问输出地址（修改 `contentSource`、`posts.math`、`posts.codeHighlight`、`posts.codeStyle`、`posts.codePalettes`、`posts.codeThemeMode`、`posts.codeWrap` 等构建期/启动期选项后需重启开发服务），或在干净副本中执行 `npm run build` 后运行 `npm run preview`。

- **外观与响应式**：建议使用隐私窗口检查，避免访客本地缓存干扰。三栏布局需 ≥ 1101 px，普通双列列表需 ≥ 768 px；[瀑布流](../../../src/utils/layout.js)按主栏可用宽度自适应列数。若左下角开发测试面板覆盖了设置，点击「清除预览覆盖」恢复。
- **环境变量覆盖**：配置页读取 `development` 模式环境。若 `.env*` 或 `.dev.vars*` 设置了 `CONTENT_SOURCE` 或 `WP_CACHE_TTL`，对应控件在界面中会被标记覆盖并隐藏/锁定。生产构建实际使用的内容源可通过 `npm run --silent deploy:plan` 核对。
- **Markdown**　`markdown.postsDir` 必须存在（空目录可通过检查），`markdown.pagesDir` 允许缺失。核对目录内的 `.md` 文件及菜单链接。检查与构建遇到缺少[文章永久 ID](../../../content/posts/docs-content-and-wordpress.md#文章永久-id) 的非草稿会失败，只能显式执行 `npm run format:posts` 补写。
- **WordPress**：配置页「站点地址」填博客对外访问的网址；源站地址与凭据按 [WordPress 说明](../../../content/posts/docs-content-and-wordpress.md#2-对接-wordpress)写在环境变量中，切勿写入配置页或日志。`wordpress.navigation` 默认优先读取源站菜单并在缺失时各自回退到本地菜单，设为「只使用本地菜单」则同时切换顶栏与侧栏。动态预览会请求源站，隔离测试请使用模拟数据并注明验证范围。

交付时说明实际修改并保存的字段、验证结果及仍受环境变量覆盖的选项，停掉本次启动且无需保留的后台进程。如需部署，按[部署入口](../deploy-cloudflare/SKILL.md)继续。
