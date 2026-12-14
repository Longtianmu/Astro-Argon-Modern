---
articleId: md/43c6ccf5-29c8-4cc3-ae46-c790fd4082cc
title: "Argon 短代码完整排版指南：全部组件与交互演示"
publishedAt: 2026-04-12
updatedAt: 2026-12-15
excerpt: "完整展示 Astro Argon Modern 支持的全部短代码语法与交互效果：提示框、折叠面板、选项卡、时间轴、友链卡片、脚注引用、剧透遮罩、GitHub 卡片、音视频播放器及文章时间戳。"
categories:
  - "主题文档"
tags:
  - "Argon"
  - "短代码"
  - "排版"
pinned: false
---

Markdown 和 WordPress 正文中的文本短代码共用一套写法。WordPress 已经生成的 Argon 和 Gutenberg 区块由 WordPress 适配器处理。Markdown 中可以直接插入 HTML，旧主题类名不会触发组件转换。

如果从旧站复制带有 `argon-hidden-text` 类名的 HTML 到 Markdown，请把需要遮罩的正文改写为 `[hidden]内容[/hidden]`，避免它直接出现在文章、摘要和搜索结果中。

新文章建议用 `[collapse]`、`[hidden]` 和 `[checkbox]`。Argon 原版也提供 `[fold]` 和 `[spoiler]`，本站另支持 `[hide]` 和 `[todo]`。成对标签的名称须一致，例如 `[fold]正文[/fold]`。

写 Markdown 时，可用原生任务列表、脚注和分隔线。需要选项卡、音频、单张友链或分条编写时间轴时，可用本站扩展 `[tabs]` / `[tab]`、`[audio]`、`[friend]` 和 `[timeline_item]`。`[warning]` 是带警告标题和图标的提示框预设。

> **通用书写规则**：
> - 所有短代码均支持标准双引号、单引号，也兼容中文弯引号、无引号值及布尔简写（如 `active`；布尔值支持 `true`/`1`/`yes`/`on` 与 `false`/`0`/`no`/`off`）。
> - `[collapse]`、`[alert]`、`[tabs]`、`[timeline]`、`[friendlinks]`、`[noshortcode]` 等跨段落短代码，建议各自独占一行并保持同级配对。
> - 在 Markdown 正文中书写短代码，代码块、链接文字和手写 HTML 内的标记会原样显示。标题中使用行内短代码即可。
> - 颜色参数通用语义值：`indigo`（`primary`/`purple`）、`green`（`success`）、`blue`（`info`）、`orange`（`warning`）、`red`（`danger`）、`black`（`dark`）。

### 短代码速查表

| 类别 | 标签与别名 | 主要用途 |
| --- | --- | --- |
| 提示区块 | `[alert]`、`[warning]`、`[admonition]` | 提示框、警告框与带左侧色条的强调框 |
| 交互容器 | `[collapse]`/`[fold]`、`[tabs]`/`[tab]` | 可折叠面板（支持锚点自动展开）与键盘可切换选项卡 |
| 状态与进度 | `[label]`、`[checkbox]`/`[todo]`、`[progressbar]` | 行内徽章、待办任务框与自定义配色进度条 |
| 结构化内容 | `[timeline]`/`[timeline_item]`、`[friend]`/`[friendlinks]`/`[sfriendlinks]` | 时间轴与单张/分组友情链接卡片（4 种卡片样式） |
| 引用与遮罩 | `[ref]`、`[hidden]`/`[hide]`/`[spoiler]` | 文末参考文献与悬停预览、模糊/色块剧透遮罩 |
| 媒体与外链 | `[github]`、`[video]`、`[audio]` | GitHub 仓库信息卡片与原生 HTML5 音视频播放器 |
| 文章信息与排版 | `[post_time]`、`[post_modified_time]`、`[hide_reading_time]`、`[br]`、`[hr]`、`[noshortcode]` | 动态文章时间、隐藏阅读统计、换行/分割线与原样保留块 |

---

## 1. 提示框、警告框与强调框

### `[alert]` 与 `[warning]`

`[alert]` 默认使用 `indigo` 配色，`[warning]` 默认使用 `orange` 配色、感叹号图标和「警告」标题。两者都支持 `title`、`color`（或 `type`）和 `icon` 属性，内部可嵌套列表、链接或代码块。

[alert title="构建期渲染" color="indigo" icon="fa fa-rocket"]
所有提示框都在构建阶段直接转为语义化 HTML，加载页面时即可呈现完整排版。
[/alert]

[alert title="部署前检查" color="green" icon="fa fa-check-circle"]
在推送到静态托管平台前，建议执行 `npm run build` 验证全部短代码与数学公式渲染。
[/alert]

[warning title="注意事项"]
当在短代码内部书写代码或公式时，请确保成对标签完整闭合，避免跨段落截断。
[/warning]

### `[admonition]`

需要浅色标题栏和左侧色条时使用 `[admonition]`。默认使用 `indigo`，中性灰使用 `grey`（或 `default`）；`title` 与 `icon` 均可选，省略时不显示标题栏。

[admonition title="补充说明" color="grey" icon="fa fa-info-circle"]
提示内容可以分段，也可以包含列表、加粗文本和站内链接。
[/admonition]

---

## 2. 折叠面板（`[collapse]` / `[fold]`）

折叠面板默认收起，标题默认显示「点击展开」，标题栏使用 `indigo` 配色。可用 `title`、`icon`、`color` 自定义样式。设置 `color="grey"` 使用灰色，`color="none"` 使用透明背景，`showleftborder="true"` 显示左侧色条。用 `collapsed="false"` 或简写 `open` 让面板默认展开。嵌套使用时各层独立控制展开状态。

如果正文目录或脚注链接指向折叠面板内部的内容，点击跳转时面板会自动展开。

[collapse title="默认展开的架构说明（含公式与代码块）" color="blue" collapsed="false" icon="fa fa-list-ol"]

### 渲染流程顺序

1. Markdown 预处理阶段先保护转义括号并处理跨段落短代码的结束边界；
2. `remark-math` 与 `rehype-katex` 完成数学公式编译；
3. HTML 转换阶段配对并展开短代码、生成文末参考文献与代码高亮。

在混合计算场景中，任务总耗时 $T_{\text{total}}$ 可近似表示为：

$$
T_{\text{total}} = T_{\text{parse}} + \sum_{i=1}^{k} T_{\text{plugin}, i}
$$

```ts
export function getPipelineOrder(): string[] {
  return ['remarkShortcodes', 'remarkMath', 'rehypeKatex', 'rehypeShortcodes'];
}
```

[/collapse]

[fold title="默认折叠的更新记录" color="orange" collapsed="true"]
这里存放次要的补充说明与历史兼容细节，点击标题栏即可平滑展开查看。
[/fold]

---

## 3. 选项卡（`[tabs]` / `[tab]`）

用 `[tabs]` 包裹多个 `[tab title="标题"]`，在默认激活的标签上添加 `active`。支持使用键盘左右方向键切换、`Home` 和 `End` 跳到首尾；在禁用脚本的环境下，所有标签内容仍可按顺序完整阅读。

[tabs]
[tab title="Markdown 模式" active]
在 `content/posts/` 或 `content/pages/` 的 `.md` 文件中直接书写短代码即可，构建时自动编译为静态 HTML。
[/tab]
[tab title="WordPress 模式"]
既支持还原 Argon 主题的 Gutenberg 选项卡区块，也能在普通 WordPress 站点中直接识别文本短代码。
[/tab]
[tab title="嵌套支持"]
选项卡内部同样支持列表、代码块，以及通过正文目录锚点自动切换定位。
[/tab]
[/tabs]

---

## 4. 标签徽章、任务清单与进度条

### 行内徽章（`[label]`）

支持六种语义配色，设置 `shape="round"`（或 `pill`）可切换为胶囊圆角：

当前状态：[label color="green" shape="round"]已发布[/label] [label color="blue"]Astro 7[/label] [label color="orange"]Beta[/label] [label color="red"]Breaking[/label] [label color="black"]v2.0[/label]

### 任务清单（`[checkbox]` / `[todo]`）

支持独立成行与行内混排（`inline="true"`），通过 `checked="true"` 标记已完成状态：

[checkbox checked="true"]完成 Markdown 内容目录迁移[/checkbox]
[checkbox checked="true"]实现 Argon 全部常用短代码解析[/checkbox]
[checkbox checked="false"]接入自定义评论或统计脚本（可选）[/checkbox]

行内混排示例：当前进度包含 [todo checked="true" inline="true"]样式令牌[/todo] 与 [todo checked="false" inline="true"]暗黑模式微调[/todo]。

### 进度条（`[progressbar]`）

支持 `progress`（或 `value`）设置 0–100 的百分比（默认 `100`），`color` 除了语义色外还支持直接填写 `#RRGGBB` 十六进制色值；可通过 `text` 属性或标签内文本设置标题（`text` 优先，两者均省略时默认显示「进度」），`shape="round"`（或 `pill`）启用胶囊圆角：

[progressbar progress="100" color="green" shape="round"]静态构建完成度[/progressbar]
[progressbar value="72" color="indigo"]主题细节打磨[/progressbar]
[progressbar value="45" color="#ec4899" text="自定义十六进制配色示例"]自定义颜色[/progressbar]

---

## 5. 时间轴（`[timeline]` / `[timeline_item]`）

`[timeline]` 支持两种书写方式：简洁的 `时间 | 标题 | 内容` 管道符行格式（时间里的 `/` 会自动换行），或显式的 `[timeline_item time="..." title="..."]...[/timeline_item]` 标签格式：

[timeline]
2026-03 | 初始化 Astro 7 工程 | 完成基础目录拆分、Tailwind CSS v4 与多栏响应式网格。
2026-04 / 第 2 周 | 主题系统与代码高亮 | 接入 Shiki 亮暗双主题切换、代码块工具栏与 KaTeX 公式渲染。
2026-12 | 本机配置与双内容源 | 新增本机可视化配置页与 WordPress REST API 动态回源支持。
[/timeline]

若时间节点正文较长，也可以改用 `[timeline_item]` 标签逐条编写：

[timeline]
[timeline_item time="阶段一" title="本地写作与静态构建"]使用 Markdown 配合全套 Argon 短代码撰写文章，构建时自动生成 Pagefind 搜索索引与 RSS 订阅。[/timeline_item]
[timeline_item time="阶段二" title="动态接入与边缘部署"]按需切换至 WordPress REST API，通过 Cloudflare Workers 实时渲染并代理媒体资源。[/timeline_item]
[/timeline]

---

## 6. 友链卡片（`[friend]` / `[friendlinks]` / `[sfriendlinks]`）

### 单张友链卡片（`[friend]`）

推荐单个站点时使用自闭合的 `[friend]`，支持 `url`（必填）、`name`（省略时默认显示网址）、`desc`、`avatar` 与 `style`（默认 `1`，可选 `1-square`、`2`、`2-big`）：

[friend name="Astro 官方文档" url="https://docs.astro.build/" desc="查阅组件、路由与内容集合的完整用法。" avatar="/favicon.svg" /]

### 分组友链列表（`[friendlinks]` / `[sfriendlinks]`）

WordPress 原版的 `[friendlinks/]` 由源站读取书签并生成卡片。Markdown 不读取源站书签，请使用下方的成对标签并直接填写站点信息。

在标签内按行使用 `category|分组名称` 和 `link|网址|站名|简介|头像地址` 声明分组与站点，头像后还可成对追加 `|fa-图标名|附加链接`：

- 不指定 `style` 时使用紧凑自适应网格，缺少头像的站点会自动生成首字母圆形徽章；
- 指定 `style="1"`、`1-square`、`2` 或 `2-big` 时切换为对应卡片样式。

[sfriendlinks]
category|核心技术栈
link|https://astro.build|Astro|现代静态网站生成框架|/favicon.svg
link|https://tailwindcss.com|Tailwind CSS|现代 CSS 工具库
[/sfriendlinks]

[friendlinks style="1-square"]
category|源码与生态
link|https://github.com/withastro/astro|Astro 仓库|核心框架源码|/favicon.svg|fa-github|https://github.com/withastro/astro
link|https://pagefind.app|Pagefind|静态网站全文搜索工具||fa-github|https://github.com/CloudCannon/pagefind
[/friendlinks]

切换为 `style="2"`（顶部横幅图卡片）或 `style="2-big"`（大图卡片）时，适合展示带有封面图的精选站点：

[friendlinks style="2"]
category|精选推荐
link|https://astro.build|Astro|现代静态网站生成框架|/covers/argon-gradient.svg
link|https://tailwindcss.com|Tailwind CSS|现代 CSS 工具库|/covers/argon-gradient.svg
[/friendlinks]

---

## 7. 脚注引用（`[ref]`）

使用 `[ref]注释内容[/ref]` 插入行内上标，构建时会自动编号并在文末汇总生成「参考文献」列表。如果多处引用同一份资料，可以指定相同的 `id`（多次引用会生成 `a`、`b`、`c` 等独立回跳锚点）；内容与格式完全一致的匿名 `[ref]` 也会自动合并。桌面端悬停或触屏轻点上标可弹出预览。

例如：Astro 内容集合提供了类型安全的数据校验[ref id="astro-content"]Astro 官方文档：Content Collections 指南[/ref]，同时保持极轻的前端交互开销[ref]仅按需加载轻量原生脚本[/ref]。在同一篇文章后续段落再次引用该文档时，只需写 `[ref id="astro-content"][/ref]` 即可复用编号[ref id="astro-content"][/ref]。

---

## 8. 剧透与隐藏内容（`[hidden]` / `[hide]` / `[spoiler]`）

隐藏文本支持模糊（`type="blur"`，默认）与色块遮罩（`type="background"`）两种样式，可通过 `tip` 自定义提示文字。隐藏区域会自动从正文目录、字数/阅读时长统计及 Pagefind 搜索索引中排除，点击或按回车/空格键即可切换显示：

- 模糊模式：[hidden type="blur" tip="点击查看提示"]默认的 Argon 品牌主色调为 #5e72e4[/hidden]
- 遮罩模式：[spoiler type="background" tip="点击显示快捷键"]按 Escape 键可快速退出代码块全屏模式[/spoiler]

---

## 9. GitHub 仓库卡片（`[github]`）

通过 `[github author="用户名" project="仓库名"]`（`project` 也可写作 `repo`，缺少必填参数时保留原文）插入仓库卡片，支持 `size="full"`（默认完整卡片）与 `size="mini"`（紧凑卡片）。页面加载后会在浏览器端拉取仓库简介、主页链接、Star 与 Fork 数并缓存在当前会话中：

[github author="solstice23" project="argon-theme" size="full"]

[github author="withastro" project="astro" size="mini"]

---

## 10. 视频与音频播放器（`[video]` / `[audio]`）

输出原生 HTML5 媒体播放器卡片：

- `[video]` 支持 `url`（别名 `mp4`、`src`）、`poster`、`width`、`height`（设为 `"auto"` 时按原始比例自适应）与 `autoplay`（设为 `true` 时自动静音播放）；
- `[audio]` 支持 `url`（别名 `src`、`mp3`）与 `title`（别名 `name`）。

[video url="/media/sample-clip.mp4" poster="/media/video-poster.svg"]

[audio url="/media/sample-tone.wav" title="440Hz 标准测试音频（1 秒 WAV）"]

---

## 11. 文章时间戳与阅读统计控制

- `[post_time format="..."]` 与 `[post_modified_time format="..."]`：按站点时区 `site.timeZone` 输出当前文章的发布或更新时间，兼容 PHP 日期格式符（如 `Y-m-d H:i:s`、`Y 年 n 月 j 日`、`D`、`l`、`F`、`W` 等）与反斜杠转义，默认格式为 `Y-n-d G:i:s`。
  - 本文发布于：[post_time format="Y-m-d H:i"]，最近更新于：[post_modified_time format="Y-m-d H:i"]。
- `[hide_reading_time]`：在正文中插入该标签即可隐藏本文的阅读时长（默认隐藏整行阅读统计；若在配置中将 `posts.hideReadingScope` 设为 `"time"`，则保留字数、仅隐藏预计阅读时间）。注意若 WordPress 源站已将该标签展开为空，可在配置页「逐篇设置」中按 `wp/<ID>` 关闭。

---

## 12. 换行、分割线与原样保留（`[br]` / `[hr]` / `[noshortcode]`）

使用 `[br]` 可以插入显式换行，[br]而 `[hr]` 则用于插入短代码分割线：

[hr]

如果需要在文章中按原样展示短代码写法，有三种方式：
1. 行内用反引号包裹（如 `` `[alert]` ``）；
2. 使用反斜杠转义括号（如 `\[br\]`）；
3. 用 `[noshortcode]...[/noshortcode]` 包裹整段文本：

[noshortcode][alert title="示例"]这段文本中的短代码不会被解析[/alert][/noshortcode]
