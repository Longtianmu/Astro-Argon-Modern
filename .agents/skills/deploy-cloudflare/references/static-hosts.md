# Markdown 静态托管（Vercel / GitHub Pages 等）

仅适用于 `CONTENT_SOURCE=markdown`。WordPress 模式依赖 Worker 运行时与按请求回源，不能把 `dist/client/` 单独作为静态站发布。若用户只是对比托管方案，直接给出结论即可，无需改动平台配置。

## 共用构建配置

`deploy:plan` 输出的 `platform: "pages"` 仅表示 Cloudflare 推荐路径。若用户选择 Vercel、GitHub Pages 等静态平台，确认内容源为 Markdown 后按目标平台配置即可；若当前内容源为 WordPress，先说明动态渲染的运行时限制，不要为迁就静态托管而擅自切换内容源。

- 根路径站点可先在本地运行 `CONTENT_SOURCE=markdown npm run build` 与 `npm run preview` 核对效果。按[配置文件说明](../../../../content/posts/docs-getting-started-and-config.md#配置文件与环境变量)确认 `markdown.postsDir` 路径与已提交的 `.md` 文件，避免发布空站；CI 构建前需先通过 `npm run format:posts` 为公开文章写入永久 `articleId`。
- 全新检出后在 Node.js ≥ 22.23.4 下执行 `npm ci`。平台构建环境设置 `CONTENT_SOURCE=markdown`，构建命令填 `npm run build`（即 `astro build`，已内置 Pagefind 索引生成与[产物检查](../../../../integrations/build-output.ts)），输出目录填 `dist`。
- 将构建所用的站点配置 `site.url` 设为正式公开网址。仅靠 `-- --site https://example.com` 覆盖 canonical 时，[订阅与站点地图](../../../../src/endpoints/xml.ts)及[分享链接](../../../../src/components/post/detail/PostShare.astro)仍读取 `site.url`。
- **[Vercel](https://vercel.com/docs/frameworks/frontend/astro)**：框架选择 Astro，核对根目录、构建命令与输出目录；纯静态模式无需安装 `@astrojs/vercel` 适配器。注意 `public/_headers` 为 Cloudflare Pages 格式，Vercel 上需按需在 `vercel.json` 单独配置响应头。
- **[GitHub Pages](https://docs.astro.build/en/guides/deploy/github/)**：在 Settings → Pages → GitHub Actions 中配置，使用 Astro 官方工作流或自定义 [Pages Actions](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) 上传 `dist/`。切勿将私密凭据提交至公开仓库，新增工作流前先核对其他平台的分支触发规则。

## GitHub Pages 项目子路径限制

以 `https://alice.github.io/blog/` 为例，Astro 配置对应 `site: 'https://alice.github.io'` 与 `base: '/blog'`。当前主题的菜单、搜索表单、Pagefind、JSON 索引与文章链接均按根路径拼接；仅设置 `base` 只能为构建资源加前缀，站内链接仍会失效，因此优先推荐根域名或独立域名。

若确需部署在子路径下，需按 [Astro 子路径指南](https://docs.astro.build/en/guides/deploy/github/)配置 `site` 与 `base`，并将站内链接、搜索表单、分页、正文与静态资源统一基于 `import.meta.env.BASE_URL` 拼接，同时更新搜索请求与 [Pagefind 的 baseUrl](https://pagefind.app/docs/search-config/)（避免对外链、锚点或已带前缀的地址重复拼接），并在[独立页面路由](../../../../src/pages/[...page].astro)匹配前剥离部署前缀。验收时需直接刷新子路径下的独立页并从首页跳转测试文章、归档、导航、图片、Pagefind、`/search-index.json` 与 canonical。若尚未完成子路径适配，如实说明限制即可。
