---
articleId: md/e42bea73-0f01-4133-b7aa-722c09c79ab9
title: "项目里程碑与常用开源链接：时间轴、GitHub 卡片与友链展示"
publishedAt: 2026-04-11
updatedAt: 2026-04-12
excerpt: "演示时间轴（timeline）、GitHub 仓库信息卡片（full 与 mini 尺寸）、静态友链网格（sfriendlinks）以及动态文章时间戳短代码。"
categories:
  - "Astro 实践"
tags:
  - "Argon"
  - "时间轴"
  - "GitHub"
---

在技术博客中整理版本演进路线图或推荐开源项目时，结构化的时间轴、仓库卡片与分组友链能够让信息层次更加清晰。本文发布于 [post_time format="Y-m-d H:i"]，最近更新于 [post_modified_time format="Y-m-d H:i"]。

## 项目演进时间轴（`[timeline]`）

[timeline]
2026-03 | 初始化 Astro 7 工程 | 完成基础目录拆分、Tailwind CSS v4 与双栏/三栏响应式网格布局。
2026-04-06 | 完善主题系统与代码高亮 | 接入 Shiki 双主题切换、macOS 风格代码块顶栏与 KaTeX 数学公式渲染。
2026-04-11 | 全站搜索与短代码管线 | 集成 Pagefind 静态全文索引，并完成全部 Argon 官方短代码的构建期解析。
[/timeline]

## GitHub 仓库卡片（`[github]`）

完整尺寸（`size="full"`）适合在正文独立推荐核心项目，客户端会在进入视口后自动拉取仓库 Star、Fork 与主要语言信息：

[github author="solstice23" project="argon-theme" size="full" getdata="frontend"]

当需要在文内紧凑列举多个辅助工具仓库时，可以使用迷你尺寸（`size="mini"`）：

[github author="withastro" project="astro" size="mini" getdata="frontend"]

## 友情链接网格（`[sfriendlinks]`）

`[sfriendlinks]` 支持通过纯文本管道语法按分组声明站点卡片；未提供头像地址时会自动降级为首字母圆形徽章：

[sfriendlinks]
category|核心技术栈
link|https://astro.build|Astro 官方文档|面向内容驱动型网站的现代静态站点生成器|/favicon.svg
link|https://tailwindcss.com|Tailwind CSS|实用优先的现代原子化 CSS 框架
category|灵感来源与生态
link|https://github.com/solstice23/argon-theme|Argon Theme|轻盈、优雅的经典 WordPress 博客主题|/avatar.svg
link|https://pagefind.app|Pagefind|专为静态站点设计的零服务端全文搜索工具
[/sfriendlinks]

## 带头像和附加链接的友链卡片

单独推荐一个站点时可以直接使用 `[friend]`。头像可省略，卡片会把空间留给文字。

[friend name="Astro 文档" url="https://docs.astro.build/" desc="查阅组件、路由和内容集合的用法。" avatar="/favicon.svg" /]

分组时可以在头像后追加图标名和地址。下面使用侧边方图，换成 `style="1"`、`style="2"` 或 `style="2-big"` 则依次显示侧边圆弧头像、顶部封面或大封面。

[friendlinks style="1-square"]
category|文档与源码
link|https://astro.build|Astro|网站开发框架|/favicon.svg|fa-github|https://github.com/withastro/astro
link|https://pagefind.app|Pagefind|静态网站搜索||fa-github|https://github.com/CloudCannon/pagefind
[/friendlinks]
