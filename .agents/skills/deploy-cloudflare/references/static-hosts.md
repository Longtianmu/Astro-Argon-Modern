# Markdown 静态托管

仅适用于本地 Markdown。WordPress 模式依赖 Worker 运行时和按请求回源，不能把 `dist/client` 单独作为静态站发布。如果用户只是比较托管方案，给出结论即可，无需改动平台配置。

## 共用构建配置

`deploy:plan` 中的 `platform=pages` 只代表 Cloudflare 推荐路径。若用户选择 GitHub Pages 或 Vercel，确认内容源为 Markdown 后按目标平台操作即可；如果当前内容源为 WordPress，先说明动态渲染的运行时要求，不要为了走静态构建而擅自换源。

- 根路径站点可先在本地运行 `CONTENT_SOURCE=markdown npm run build` 和 `npm run preview` 查看。参照[配置文件说明](../../../../README.md#配置文件)核对 Markdown 目录与实际文章，避免内容未提交导致发布空站。
- 全新检出后在 Node.js ≥ 22.23.4 下运行 `npm ci`。在平台构建环境中设置 `CONTENT_SOURCE=markdown`，构建命令为 `npm run build`（即 `astro build`），输出目录为 `dist/`，无需运行 Cloudflare 脚本或单独生成 Pagefind 索引。
- 在构建使用的站点配置中将 `site.url` 设为正式网址。仅用 `-- --site https://example.com` 覆盖 canonical 时，[订阅和站点地图](../../../../src/endpoints/xml.ts)及[分享链接](../../../../src/components/post/detail/PostShare.astro)仍读取 `site.url`。同时核对输出中的绝对地址和[文章永久 ID](../../../../README.md#文章永久-id)。
- [Vercel](https://vercel.com/docs/frameworks/frontend/astro)：框架选择 Astro，核对根目录、构建命令和输出目录；纯静态模式无需适配器。注意 Cloudflare 的 `_headers` 在 Vercel 上不一定生效，需单独核对响应头配置。
- [GitHub Pages](https://docs.astro.build/en/guides/deploy/github/)：在 Settings → Pages → GitHub Actions 中配置。用户根站或独立域名可直接发布 `dist/`，使用 Astro 官方工作流或自行构建后通过 [Pages Actions](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) 上传。注意不要将凭据提交到公开仓库，新建自动工作流前先核对其他平台的分支触发规则。

## GitHub Pages 的项目子路径

以 `https://alice.github.io/blog/` 为例，站点配置对应 `site: 'https://alice.github.io'` 和 `base: '/blog'`。目前主题的菜单、搜索表单、Pagefind、备用索引和文章链接都按根路径拼接；仅设置 Astro `base` 虽然能为构建资源加上前缀，页面内仍会出现断链，因此优先推荐根域名。

如果确实需要部署在子路径下，需按 [Astro 子路径指南](https://docs.astro.build/en/guides/deploy/github/)配置 `site` 和 `base`，让站内链接、表单、分页、正文和图片统一使用 `import.meta.env.BASE_URL`，并同步调整搜索请求、索引结果和 [Pagefind 的 baseUrl](https://pagefind.app/docs/search-config/)（注意避免对外链、锚点或已带前缀的资源重复拼接）。同时检查[独立页面路由](../../../../src/pages/[...page].astro)：匹配路径前需去掉部署前缀，否则 `/blog/about` 这类路径可能误判为多级路径而返回 404。

验收时请使用实际前缀直接访问并刷新独立页面，再从首页点击进入，依次检查文章、归档、导航、图片、搜索页、Pagefind、备用索引和 canonical，不能只看 HTTP 200。如果子路径尚未完成适配，如实说明限制即可。
