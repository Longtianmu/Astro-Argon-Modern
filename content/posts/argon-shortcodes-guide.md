---
articleId: md/43c6ccf5-29c8-4cc3-ae46-c790fd4082cc
title: "Argon 短代码完整排版指南：提示框、折叠面板与交互组件"
publishedAt: 2026-04-12
updatedAt: 2026-04-12
excerpt: "全面演示 Astro Argon 主题支持的提示框、警告框、折叠面板、标签徽章、任务清单、进度条与隐藏文本等短代码语法。"
categories:
  - "主题文档"
tags:
  - "Argon"
  - "短代码"
  - "排版"
---

为了延续经典 Argon 主题的写作习惯，我们在构建期 Markdown 管线中完整支持了全部常用短代码语法。无论是在提示框中嵌入复杂列表，还是在折叠面板里展示公式与代码块，都能以纯静态 HTML 输出并保持良好的交互体验。

## 提示框与警告框（`[alert]` / `[warning]`）

通过 `[alert]` 可以快速强调补充说明，支持 `indigo`、`green`、`blue`、`orange`、`red`、`black` 六种语义配色及自定义图标：

[alert title="构建期渲染" color="indigo" icon="fa fa-rocket"]
所有提示框都在 Astro 构建阶段解析为语义化 HTML，不依赖前端模板引擎。
[/alert]

[alert title="部署前检查" color="green" icon="fa fa-check-circle"]
在推送到静态托管平台前，建议执行 `npm run build` 验证全部短代码与数学公式渲染。
[/alert]

[warning title="注意事项"]
当在短代码内部书写代码或公式时，请确保成对标签完整闭合，避免跨文件截断。
[/warning]

需要浅色标题栏和左侧色条时，可用 `[admonition]`。默认使用 `indigo`，中性灰可写作 `grey` 或 `gray`。

[admonition title="补充说明" color="grey" icon="fa fa-info-circle"]
提示内容可以分段，也可以包含列表和链接。
[/admonition]

## 折叠面板与嵌套内容（`[collapse]` / `[fold]`）

面板默认折叠，标题栏透明（`color="none"`），左侧无色条。指定颜色后，加上 `showleftborder="true"` 可显示 3px 色条。设置 `collapsed="false"` 可让读者打开页面时就看到内容。

[collapse title="默认展开的架构说明（含公式与代码块）" color="blue" showleftborder="true" collapsed="false" icon="fa fa-list-ol"]

### 管线执行顺序

1. Remark 阶段先保护 `[noshortcode]` 并折叠跨段落容器；
2. `remark-math` 与 `rehype-katex` 完成数学公式编译；
3. Rehype 阶段展开行内短代码并收集文末参考文献。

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

## 标签、任务清单与进度条

行内徽章 `[label]` 支持不同配色与胶囊圆角（`shape="round"`）：

当前状态：[label color="green" shape="round"]已发布[/label] [label color="blue"]Astro 7[/label] [label color="red"]Breaking[/label] [label color="black"]v2.0[/label]

任务勾选框支持独立成行与行内混排（`inline="true"`）：

[checkbox checked="true"]完成 Markdown 内容目录迁移[/checkbox]
[checkbox checked="true"]实现 14 个 Argon 官方短代码解析[/checkbox]
[checkbox checked="false"]接入第三方评论系统（可选）[/checkbox]

行内示例：构建进度 [todo checked="true" inline="true"]样式令牌[/todo] 与 [todo checked="false" inline="true"]暗黑模式微调[/todo]。

进度条 `[progressbar]` 支持百分比与多种颜色：

[progressbar progress="100" color="green" shape="round"]静态管线完成度[/progressbar]
[progressbar value="72" color="indigo"]主题细节打磨[/progressbar]
[progressbar value="35" color="orange"]文档补充[/progressbar]

## 选项卡与阅读时间

用 `[tabs]` 包住多个 `[tab title="标题"]`，在默认打开的选项上添加 `active`。可用左右方向键切换，Home 和 End 跳到首尾。禁用脚本时，全部内容仍可顺序阅读。

[tabs]
[tab title="Markdown" active]
在文章或独立页面里直接写短代码。
[/tab]
[tab title="WordPress"]
可以使用 Argon 的 Gutenberg 选项卡区块，也可以在没有安装 Argon 的站点中直接写短代码。
[/tab]
[/tabs]

如果一篇文章不需要显示预计阅读时间，可在正文中单独写 `[hide_reading_time]`。字数仍按站点设置显示。若源站已经从 REST 正文中移除了这条标记，Astro 无法获知该设置。

## 隐藏内容、分割线与原义转义

剧透或答案隐藏支持模糊（`blur`）与色块遮罩（`background`）两种模式：

- 模糊模式：[hidden type="blur" tip="点击查看提示"]默认的 Argon 主题主色调为 #5e72e4[/hidden]
- 遮罩模式：[spoiler type="background" tip="点击显示内容"]按 Escape 键可快速退出代码块全屏模式[/spoiler]

使用 `[br]` 可以插入显式换行，[br]而 `[hr]` 则用于插入短代码分割线：

[hr]

如果需要在文章中展示短代码的原始写法而不被解析，只需用 `[noshortcode]` 包裹即可：

[noshortcode][alert title="示例"]这段文本中的短代码不会被解析[/alert][/noshortcode]
