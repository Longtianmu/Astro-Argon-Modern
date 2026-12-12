# Astro Argon Modern

这是一个参考 [Argon](https://github.com/solstice23/argon-theme) 设计的博客主题，用 Astro 和 Tailwind CSS 写成，整体干净轻巧。你可以直接在本地用 Markdown 写文章并打包成静态网页，也可以连上现有的 WordPress 博客来动态展示内容。

## 它能做什么

- **随心打扮你的博客**：你可以挑自己喜欢的排法（单栏、双栏、反向双栏或三栏），文章列表也能排成一列或两列。支持随时切换白天、夜间或纯黑模式，打开网页时不会闪一下。主题颜色、卡片圆角、毛玻璃效果、白天晚上的背景图，以及护眼滤镜（日落、变暗、黑白）都能自己调。
- **两种写文章的方式**：默认直接在本地写 Markdown，写完就能打包成纯静态网页；写文章时支持排版数学公式、使用 Argon 常用的排版小组件，代码块也能跟着亮暗模式自动换配色。如果你本来就在用 WordPress，也可以直接对接过来，放到 Cloudflare Workers 上实时读取并展示。
- **顺手的阅读体验**：点开新页面时有平滑的过渡动画和顶部进度条；全站都能直接搜索，也能按分类、标签或年份时间线翻旧文章；看长文章时旁边会跟着高亮当前读到的目录，还会算出字数和大概需要读几分钟，也能把重要文章置顶，或者在顶部横幅加上打字机动画。
- **打开更轻快**：用到的图标会在打包时直接嵌进网页里，不用再额外加载一整套图标字体。

## 上手跑起来

先确认电脑上装了 Node.js（版本需要 `22.23.4` 或更高）。

```bash
# 安装需要的依赖
npm install

# 在后台启动本地预览
npm run dev -- --background

# 检查代码有没有写错
npm run check

# 打包成正式网页并本地看效果
npm run build
npm run preview
```

## 怎么配置

### 改网站的基本信息

平时要改的设置都放在 [src/config/site.config.ts](src/config/site.config.ts) 里。不管你用本地文档还是连 WordPress，站名、作者介绍、时区、配色、横幅、页面排法、菜单、页脚和每页显示几篇文章都在这里改。

搬家或换域名时，记得把 `site.url` 和作者信息改成你自己的。这个网址会用来告诉搜索引擎哪个是你的正式地址；如果你连的是 WordPress，原网站的地址则要去环境变量 `WP_ORIGIN` 里填。

- 默认从本地读文章（`contentSource` 为 `markdown`）。如果在启动或打包命令前面加上 `CONTENT_SOURCE`，会优先听命令行的。改完设置后记得重启预览或重新打包。
- 用本地文档时，在 `markdown` 下面指定文章和独立页面放在哪个文件夹；连 WordPress 时，在 `wordpress` 下面决定菜单从哪来、图片怎么发给访客、数据缓存多久。需要保密的账号密码放在本地的 `.dev.vars` 里，线上部署时填到后台的机密设置里。
- 左边和顶部的导航默认只放了“首页”和“归档”。想加别的链接，可以用 `href` 指向自己建的页面，也可以用 `post`、`category`、`tag` 直接指向某篇文章、某个分类或标签。

### 在本地写文章

文章默认放在 `content/posts/` 文件夹里（想换地方可以改 `siteConfig.markdown.postsDir`）。每篇 `.md` 文件开头要写几行说明信息（具体格式规定在 [src/content.config.ts](src/content.config.ts) 里）：

```markdown
---
title: 文章标题
publishedAt: 2026-12-12 00:00:00
updatedAt: 2026-12-12 12:00:00 # 不写也行
excerpt: 自己写的简介             # 不写的话会自动从正文开头摘一段
cover: /covers/argon-gradient.svg # 不写也行
categories:
  - Astro 实践
tags:
  - Astro
pinned: false                     # 不写也行，填 true 会把文章置顶
---
```

封面图如果写 `./cover.jpg` 或 `../images/cover.jpg` 这种相对路径，打包时会自动帮你把本地图片压好并生成不同大小的版本；如果写 `/covers/example.jpg` 或网络图片网址，可以用 `coverSrcset` 自己提供几种尺寸。正文里的配图按平时的 Markdown 写法插进去就行。

像“关于我”这样的独立页面放在 `content/pages/` 下面，开头只要写 `title` 就够了，想改网址或简介可以再补上 `slug` 和 `excerpt`。比如 `about.md` 打开就是 `/about`，放进子文件夹的 `notes/intro.md` 会变成 `/pages/notes/intro`。因为“归档”和“搜索”已经占用了固定网址，如果你建了同名的页面，它们会自动挪到 `/pages/archives` 和 `/pages/search`。独立页面不算在文章总数里，也不会出现在归档中。第一次新建这些文件夹时，记得重启一下本地预览。

### 连上已有的 WordPress 博客

如果你想直接读取现有的 WordPress 网站，启动或打包时加上 `CONTENT_SOURCE=wordpress`。它会通过 Cloudflare Workers 去读取已经公开、且没有设密码的文章、页面、分类、标签、导航菜单和图片附件。首页、分类和标签页会按 `pagination.pageSize` 设定的数量来分页。

1. 在项目根目录新建一个 `.dev.vars` 文件（它已经被忽略了，不用担心传到网上），写上原网站的地址和需要的钥匙；真正部署到线上时，在 Cloudflare Workers 后台填上同名的变量或机密信息：

```dotenv
WP_ORIGIN=https://your-wordpress-site.example
# 不填也行，用来覆盖配置文件里的 wordpress.cacheTtl
# WP_CACHE_TTL=60

# 不填也行，给中转图片链接加密用的随机字符串；如果原网站只能通过内网通道访问，请务必填上
WP_MEDIA_SECRET=

# 如果原网站前面挡了一层 Cloudflare Access，把服务令牌填在这里
CF_ACCESS_CLIENT_ID=
CF_ACCESS_CLIENT_SECRET=

# 如果读取 WordPress 接口需要登录，可以填上应用密码
WP_USERNAME=
WP_APP_PASSWORD=
```

> `WP_ORIGIN` 必须填，用 `https://` 开头的网址（后面可以带端口号；只有在本机调试时才允许用 `http://`）。如果你在 Cloudflare 里配了 `WP_VPC` 通道，程序会优先走那条通道去连原网站。

`wordpress.navigation` 默认是 `source`，意思是直接去抓你原网站首页上访客看得到的菜单（不管是 Argon 主题自带的、旧版还是新版区块菜单都能认）。如果原网站没抓到，顶部菜单和左侧菜单会各自退回使用本地配置。不想让它每次去抓首页，可以改成 `local`。菜单旁边显示的标题优先用 `navbar.brandText`，没填就用原网站菜单上的名字，再没有就用本地设置的站名。

`wordpress.cacheTtl` 决定把文章信息、页面网址、导航和搜索用的文字记住多少秒，默认是 60 秒，填 `0` 就不记。点进文章或翻到那一页时才会按需去取正文内容；搜索时每次都会确认文章是不是依然公开，没改过的文章就直接复用之前记下的文字。

文章、页面和菜单里原本指向原网站的链接，会自动换成新博客里的地址。图片和附件怎么发给访客，通过 `wordpress.media` 来选：

- `auto`（默认）：公开图片让访客直接去原网站拿；只要你填了 `WP_MEDIA_SECRET` 或完整的 Cloudflare Access 凭证，就会自动改成由你的服务器中转。如果原网站只走内网通道，记得一定要填 `WP_MEDIA_SECRET`。
- `direct`：所有图片都让访客的浏览器直接向原网站请求。
- `proxy`：通过带签名的 `/wp-media/` 地址来中转图片和附件，保留原来的网址参数，也支持视频或大文件拖进度条加载。这个签名在当天和第二天有效（按世界协调时算），加密时优先用 `WP_MEDIA_SECRET`，没填的话会借用 Access 的密钥来生成。

你的 WordPress 应用密码只会在请求后台接口时带上，不会泄露出去；引用了第三方网站的图片也会保持原样。

2. 用 WordPress 模式做本地预览、检查和打包：

```bash
CONTENT_SOURCE=wordpress npm run dev -- --background
npx astro dev stop
CONTENT_SOURCE=wordpress npm run check
CONTENT_SOURCE=wordpress npm run build

# 用 Wrangler 在本地试跑打包好的 Worker
npx wrangler dev --config dist/server/wrangler.json --local --env-file "$PWD/.dev.vars"
```

## 开源协议

- 这个项目按 **GPL-3.0** 协议开源，具体条款看 [LICENSE](./LICENSE)。
- 界面样子和交互手感参考了 Argon 主题，默认页脚保留了 Argon 的名字和链接。

## 感谢这些项目

- [solstice23/argon-theme](https://github.com/solstice23/argon-theme) — 给了这个主题最初的配色、排版和交互灵感（GPL-3.0）。
- [Astro](https://astro.build/) — 用来搭建整个网站，帮我们把本地文章和页面顺畅地组织起来。
- [Tailwind CSS](https://tailwindcss.com/) 与 `@tailwindcss/vite` — 用来快速写出干净的页面样式。
- [Open Sans (`@fontsource/open-sans`)](https://fontsource.org/fonts/open-sans) — 网站正文用的字体。
- [KaTeX](https://katex.org/)（`katex`、`remark-math`、`rehype-katex`）— 把文章里的数学公式漂亮地画出来。
- [Shiki](https://shiki.style/) 与 `@astrojs/markdown-remark` — 负责把 Markdown 变成网页，并给代码块加上亮暗两套高亮配色。
- [Zod](https://zod.dev/)（通过 `astro/zod`）— 帮着检查配置和文章开头的信息有没有写错格式。
- [Iconify](https://iconify.design/)（`@iconify/utils`、`@iconify-json/fa`）— 把 FontAwesome 图标直接变成网页可用的矢量图。
- [Nucleo Icons](https://nucleoapp.com/) — 提供了 `ni ni-*` 这套简洁图标的参考。
- [Typed.js](https://github.com/mattboldt/typed.js) — 做出顶部横幅那行副标题的打字机效果。
