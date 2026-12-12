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

# 检查类型和回归测试
npm run check
npm test

# 打包成正式网页并本地看效果
npm run build
npm run preview
```

## 怎么配置

### 改网站的基本信息

站点设置集中在 [src/config/](src/config/)。按用途选择入口。

| 要改的内容 | 入口 |
| --- | --- |
| 站名、域名、作者、时区、主题、布局、菜单、分页、文章目录和 WordPress 行为 | [src/config/site.config.ts](src/config/site.config.ts) |
| 运行环境、内容源覆盖、CMS 地址、认证和可选缓存时间 | 根目录 `.env`，参考 [.env.example](.env.example) |
| Worker 名称、兼容日期和平台绑定 | [wrangler.jsonc](wrangler.jsonc) |

`src/config/schema.ts` 校验站点设置，`preferences.ts` 定义访客选项，`wordpress-env.ts` 由部署脚本和 Worker 共用。Astro、内容集合和 TypeScript 的框架入口沿用各自的默认位置。

搬家或换域名时，记得把 `site.url` 和作者信息改成你自己的。这个网址会用来告诉搜索引擎哪个是你的正式地址；如果你连的是 WordPress，原网站的地址则要去环境变量 `WP_ORIGIN` 里填。

- 新项目默认读本地 Markdown。想固定使用 WordPress，在项目根目录的 `.env` 里写 `CONTENT_SOURCE=wordpress`。命令行的 `CONTENT_SOURCE` 优先级最高，接着是 `.env`，最后才是配置里的 `contentSource`。改完内容源后重启开发服务或重新构建。
- `markdown` 指定文章和独立页面的目录。`wordpress` 决定菜单来源、媒体访问方式和缓存时间。连接地址与凭据放在本地 `.env`，可填写的变量见 [.env.example](.env.example)。
- 顶栏和侧栏共用菜单格式。用 `children` 嵌套分组，分组可带 `href`。每个末级菜单选 `href`、`post`、`category` 或 `tag` 之一。文章可填短名或 ID，重名时用 Markdown 相对路径（省略 .md）或 WordPress 数字 ID 字符串。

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

文章网址默认使用文件名。文件名含 `#`、`?` 或 `%` 时会生成适合网址的短名，例如 `C# 笔记.md` 对应 `c-sharp-笔记`。你也可以在文章开头用 `slug` 指定短名。

封面图如果写 `./cover.jpg` 或 `../images/cover.jpg` 这种相对路径，打包时会自动帮你把本地图片压好并生成不同大小的版本；如果写 `/covers/example.jpg` 或网络图片网址，可以用 `coverSrcset` 自己提供几种尺寸。正文里的配图按平时的 Markdown 写法插进去就行。

像“关于我”这样的独立页面放在 `content/pages/` 下面，开头只要写 `title` 就够了，想改网址或简介可以再补上 `slug` 和 `excerpt`。比如 `about.md` 打开就是 `/about`，放进子文件夹的 `notes/intro.md` 会变成 `/pages/notes/intro`。因为“归档”和“搜索”已经占用了固定网址，如果你建了同名的页面，它们会自动挪到 `/pages/archives` 和 `/pages/search`。独立页面不算在文章总数里，也不会出现在归档中。第一次新建这些文件夹时，记得重启一下本地预览。

### 连上已有的 WordPress 博客

Cloudflare Workers 会读取已公开且没有设密码的文章、页面、分类、标签、导航菜单和图片附件。首页、分类和标签页会按 `pagination.pageSize` 分页。

首次配置时把 `.env.example` 复制为 `.env`，至少填写下面两项。旧项目可以把原来的 `.dev.vars` 改名为 `.env`，再加上内容源设置。Wrangler 会优先读取 `.dev.vars`，请只保留一份。

```dotenv
CONTENT_SOURCE=wordpress
WP_ORIGIN=https://example.invalid
```

源站地址使用 HTTPS，只填域名和可选的端口号。本机开发允许用 HTTP 访问 localhost。已绑定 `WP_VPC` 时，Worker 优先通过该通道连接源站。

如果源站启用了 Cloudflare Access，填入 `CF_ACCESS_CLIENT_ID` 和 `CF_ACCESS_CLIENT_SECRET`。如果 REST 接口另外要求 WordPress 登录，再成对填写 `WP_USERNAME` 和 `WP_APP_PASSWORD`。两组认证独立生效。每组只在两个值都齐全时启用，部署时会提示跳过的组。

`wordpress.navigation` 默认是 `source`，意思是直接去抓你原网站首页上访客看得到的菜单（不管是 Argon 主题自带的、旧版还是新版区块菜单都能认）。如果原网站没抓到，顶部菜单和左侧菜单会各自退回使用本地配置。不想让它每次去抓首页，可以改成 `local`。菜单旁边显示的标题优先用 `navbar.brandText`，没填就用原网站菜单上的名字，再没有就用本地设置的站名。

`wordpress.cacheTtl` 决定文章信息、页面网址、导航和搜索文字缓存多少秒，默认是 60 秒。可用 `WP_CACHE_TTL` 覆盖，填 `0` 关闭缓存。菜单或独立页接口短暂故障时，已取得的文章列表仍可使用。开启缓存时，失败的接口会在 5 秒或缓存到期后重试，以较早者为准。

打开列表或详情才会读取对应正文，鼠标悬停不会预取动态页面。默认情况下（`WP_PUBLIC_WINDOW=0`），每次请求正文或搜索索引都会重新核对公开状态。Worker 发现文章撤下或加密后，会让当前缓存中的归档和导航失效。在发现变化之前，标题可能保留到缓存到期。

在本机 `.env.local` 或部署环境中设置 `WP_PUBLIC_WINDOW=30` 可启用正文缓存。各数据中心独立刷新。列表、详情、独立页面和搜索共用目录的截止时间，以 `WP_PUBLIC_WINDOW` 和 `WP_CACHE_TTL` 中较短者为准，命中不会续期。**撤稿或设密后，窗口内的新请求仍可能读到旧正文和检索文字**。需要逐次核验时设为 `0`。搜索接口对浏览器返回 `no-store`，已打开的搜索页会复用下载到内存中的索引，刷新后重新获取。此设置不缓存整页 HTML。

文章、页面和菜单里原本指向原网站的链接，会自动换成新博客里的地址。图片和附件怎么发给访客，通过 `wordpress.media` 来选：

- `auto`（默认）：公开图片让访客直接去原网站拿；只要你填了 `WP_MEDIA_SECRET` 或完整的 Cloudflare Access 凭证，就会自动改成由你的服务器中转。如果原网站只走内网通道，记得一定要填 `WP_MEDIA_SECRET`。
- `direct`：所有图片都让访客的浏览器直接向原网站请求。
- `proxy`：通过带签名的 `/wp-media/` 地址来中转图片和附件，保留原来的网址参数，也支持视频或大文件拖进度条加载。这个签名在当天和第二天有效（按世界协调时算），加密时优先用 `WP_MEDIA_SECRET`，没填的话会借用 Access 的密钥来生成。

你的 WordPress 应用密码只会在请求后台接口时带上，不会泄露出去；引用了第三方网站的图片也会保持原样。

构建后，`npm run preview` 预览最近一次构建。Markdown 使用 Astro 静态预览。WordPress 通过本地 Wrangler 依次读取根目录的 `.env`、`.env.local`、`.env.production` 和 `.env.production.local`，后面的文件覆盖前面的同名变量。普通部署仅需 `.env`。

```bash
npm run dev -- --background
npx astro dev stop
npm run check
npm run build
npm run preview
```

## 部署到 Cloudflare

两种模式共用 `dist/`，请分别构建和预览。`site.url` 用于生成网页的规范网址。

### Markdown 静态站使用 Pages

在 Pages 项目中设置环境变量 `CONTENT_SOURCE=markdown`、构建命令 `npm run build` 和输出目录 `dist`。本地验证时执行以下命令，检查首页、文章和 Pagefind 搜索。

```bash
CONTENT_SOURCE=markdown npm run check
CONTENT_SOURCE=markdown npm run build
npm run preview
```

### WordPress 动态站使用 Workers

在 [wrangler.jsonc](wrangler.jsonc) 里确认 Worker 的 `name`。首次部署可以用 `npx wrangler login` 登录，自动化部署可通过 CI 的机密设置提供 `CLOUDFLARE_ACCOUNT_ID` 和 `CLOUDFLARE_API_TOKEN`。访问 CMS 的 Access 服务令牌只用于读取源站。

```bash
# 重新构建并在本地试跑
CONTENT_SOURCE=wordpress npm run deploy:check

# 登录后重新构建并正式发布
CONTENT_SOURCE=wordpress npm run deploy
```

[部署脚本](scripts/cloudflare.mjs) 使用 Astro 生成的 `dist/server/wrangler.json` 发布 Worker，公开目录为 `dist/client/`。脚本传递 `WP_ORIGIN`、`WP_CACHE_TTL` 和 `WP_PUBLIC_WINDOW`，并将启用的 Access 凭据、WordPress 登录凭据和媒体签名密钥写入 Workers Secrets。脚本自动生成 `WP_ACTIVE_SECRETS`，Worker 只启用本次发布的机密。Cloudflare 会保留省略的旧机密，彻底停用时可以在后台删除。

切换 `WP_ORIGIN` 时，请同步更新本地或 CI 中的源站凭据。预览状态默认保存在项目根目录的 `.wrangler/state`。请勿把整个 WordPress 构建目录作为公开资源上传。

正式域名在 Cloudflare 的 Worker 域名设置中绑定。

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
