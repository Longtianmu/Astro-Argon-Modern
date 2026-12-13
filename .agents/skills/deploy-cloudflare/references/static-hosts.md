# Markdown 静态托管（Vercel / GitHub Pages 等）

仅适用于 `CONTENT_SOURCE=markdown`。WordPress 模式依赖 Worker 运行时与按请求回源，不能把 `dist/client/` 单独作为静态站发布。若用户只是对比托管方案，直接给出结论即可，无需改动平台配置。

## 共用构建配置

`deploy:plan` 输出的 `platform: "pages"` 仅表示 Cloudflare 推荐路径。若用户选择 Vercel、GitHub Pages 等静态平台，确认内容源为 Markdown 后按目标平台配置即可；若当前内容源为 WordPress，先说明动态渲染的运行时限制，不要为迁就静态托管而擅自切换内容源。

- 根路径站点可先在本地运行 `CONTENT_SOURCE=markdown npm run build` 与 `npm run preview` 核对效果。按[配置文件说明](../../../../content/posts/docs-getting-started-and-config.md#配置文件与环境变量)确认 `markdown.postsDir` 路径与已提交的 `.md` 文件，避免发布空站；CI 构建前需先通过 `npm run format:posts` 为公开文章写入永久 `articleId`。
- 全新检出后在 Node.js ≥ 22.23.4 下执行 `npm ci`。平台构建环境设置 `CONTENT_SOURCE=markdown`，构建命令填 `npm run build`（即 `astro build`，已内置 Pagefind 索引生成与[产物检查](../../../../integrations/build-output.ts)），输出目录填 `dist`。
- 将 `site.url` 或优先级更高的环境变量 `SITE_URL` 设为完整公开网址，包含部署目录。构建和预览使用同一地址。主题从中解析 Astro 的 `site` 与 `base`，并为[订阅、站点地图与分享](../../../../src/utils/site-url.ts)生成绝对地址。
- **[Vercel](https://vercel.com/docs/frameworks/frontend/astro)**：框架选择 Astro，核对根目录、构建命令与输出目录；纯静态模式无需安装 `@astrojs/vercel` 适配器。注意 `public/_headers` 为 Cloudflare Pages 格式，Vercel 上需按需在 `vercel.json` 单独配置响应头。
- **[GitHub Pages](https://docs.astro.build/en/guides/deploy/github/)**：在 Settings → Pages → GitHub Actions 中配置，使用 Astro 官方工作流或自定义 [Pages Actions](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) 上传 `dist/`。切勿将私密凭据提交至公开仓库，新增工作流前先核对其他平台的分支触发规则。

## GitHub Pages 项目子路径

内置[文档工作流](../../../../.github/workflows/pages.yml)从 GitHub Pages 的 `base_url` 获取地址，在干净检出中准备项目指南与关联示例。个人博客使用自己的目录，参见[部署说明](../../../../content/posts/docs-build-and-deploy.md)。以 `https://alice.github.io/blog/` 为例，构建和预览时设置 `SITE_URL=https://alice.github.io/blog/` 并访问本机的 `/blog/`。

内部路由与静态生成参数保持相对于站点根目录，输出链接时使用[地址工具](../../../../src/utils/url.ts)。验收时直接刷新子路径下的独立页，再从首页跳转测试文章、归档、导航、图片、Pagefind、`/blog/search-index.json` 与 canonical。自定义脚本和内联 CSS 里的路径需单独核对。
