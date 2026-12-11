# Astro Argon Modern

基于 Astro 7 与 Tailwind CSS v4 的 Argon 风格静态博客主题。

## 特性

- **布局与外观**：支持 `single`、`double`、`double-reverse`、`triple` 四种栏位布局及单/双列文章列表；支持亮色、暗色与 AMOLED 纯黑模式（通过内联首屏脚本 `ThemeInitScript` 避免闪烁）；支持自定义主色调、预设色板、卡片圆角、毛玻璃效果、日/夜间背景图以及全屏护眼滤镜（暗淡、护眼暖色、黑白灰度）。
- **内容管线**：默认使用基于 Astro Content Layer + Zod 校验的本地 Markdown 内容源（默认目录 `content/posts/`，可在 `siteConfig.markdown.postsDir` 配置），支持 `remark-math` + `rehype-katex` 数学公式渲染、14 个 Argon 短代码与 Shiki 双主题代码块高亮，并通过 `src/content-sources/index.ts` 为后续接入 Headless WordPress 等远程数据源预留接口。
- **浏览与阅读**：集成 Astro `ClientRouter` 视图过渡与顶部加载进度条；支持基于 Pagefind 的全站静态全文搜索及独立分类/标签归档页；提供文章目录（TOC）滚动高亮、阅读进度、字数与阅读时间统计、置顶标识、按年归档时间线与 Banner 打字机动画。
- **图标系统**：在构建期解析 Argon Nucleo（`ni ni-*`）与 FontAwesome（`fa fa-*`）图标并输出内联 SVG，无运行时图标字体加载开销。

## 使用方法

环境要求：Node.js `>= 22.23.4`。

```bash
npm install
npm run dev      # 启动开发服务器
npm run check    # 运行 Astro 与 TypeScript 类型检查
npm run build    # 构建静态产物
npm run preview  # 预览构建产物
```

### 站点配置

站点配置位于 `src/config/site.config.ts`，导出前会经过 `src/config/schema.ts` 校验与默认值填充，涵盖 `site`、`theme`、`layout`、`banner`、`navbar`、`leftbar`、`rightbar`、`footer` 与 `dev` 等字段。

### 编写文章

在 `content/posts/`（或 `siteConfig.markdown.postsDir` 指定目录）下创建 `.md` 文件，Frontmatter 结构由 `src/content.config.ts` 定义：

```markdown
---
title: 文章标题
publishedAt: 2026-12-12 00:00:00
updatedAt: 2026-12-12 12:00:00 # 可选
excerpt: 自定义摘要             # 可选，缺省时从正文提取
cover: /covers/argon-gradient.svg # 可选
categories:
  - Astro 实践
tags:
  - Astro
pinned: false                     # 可选
---
```

## 注意事项

- 本项目遵循 **GPL-3.0** 开源协议，详见 [LICENSE](./LICENSE)。
- 主题视觉与交互参考自 Argon Theme，默认页脚保留 Argon 主题名称与仓库链接。

## Credits

- [solstice23/argon-theme](https://github.com/solstice23/argon-theme) — 主题设计语言、色彩体系、布局结构与交互细节的参考来源（GPL-3.0）。
- [Astro](https://astro.build/) — 静态站点生成框架，提供 Content Layer 与 `ClientRouter`。
- [Tailwind CSS](https://tailwindcss.com/) & `@tailwindcss/vite` — 样式框架（v4）。
- [Open Sans (`@fontsource/open-sans`)](https://fontsource.org/fonts/open-sans) — 站点正文字体。
- [KaTeX](https://katex.org/)（`katex`、`remark-math`、`rehype-katex`）— Markdown 数学公式渲染。
- [Shiki (`@shikijs/transformers`)](https://shiki.style/) & `@astrojs/markdown-remark` — Markdown 代码块双主题语法高亮与自定义转换管线。
- [Zod](https://zod.dev/)（via `astro/zod`）— 配置与 Frontmatter 类型校验。
- [Iconify](https://iconify.design/)（`@iconify/utils`、`@iconify-json/fa`）— FontAwesome 图标数据解析与 SVG 输出。
- [Nucleo Icons](https://nucleoapp.com/) — `ni ni-*` 内联 SVG 图标集参考。
- [Typed.js](https://github.com/mattboldt/typed.js) — Banner 副标题打字机动画。
- [reading-time](https://github.com/ngryman/reading-time) — 文章字数与预计阅读时间计算。
