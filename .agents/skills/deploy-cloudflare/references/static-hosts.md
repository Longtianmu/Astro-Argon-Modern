# Markdown 静态托管

只适用于本地 Markdown。当前 WordPress 模式依赖 Worker 运行时和按请求回源，不能把 `dist/client` 单独当作博客发布。如果用户只是比较托管方案，给出结论即可，不用修改平台连接。

## 共用同一套构建配置

`deploy:plan` 里的 `platform=pages` 只代表 Cloudflare 推荐路径。如果用户指定 GitHub Pages 或 Vercel，确认内容源是 Markdown 后按该目标操作即可；如果当前是 WordPress 内容源，先说明动态渲染的运行时要求，不要为了走静态构建私自换源。

- 根路径站点可先在本地跑 `CONTENT_SOURCE=markdown npm run build`，再用 `npm run preview` 查看。根据[配置文件说明](../../../../README.md#配置文件)核对当前 Markdown 目录和预期文章，避免内容没提交到 Git 导致发出空站。这两条命令都不会上传。
- 全新检出后使用 Node ≥ 22.23.4 运行 `npm ci`。在平台构建环境设置 `CONTENT_SOURCE=markdown`，构建命令为 `npm run build`（即 `astro build`），输出目录为 `dist/`。不用运行 Cloudflare 脚本、配令牌或单独生成 Pagefind 索引。
- 在站点配置里填好正式域名，或者给构建命令传 `-- --site https://example.com` 覆盖 canonical，不要把临时预览域名写成正式域名。
- [Vercel](https://vercel.com/docs/frameworks/frontend/astro) 框架选 Astro，核对根目录、构建命令和输出目录。纯静态模式不需要适配器。平台自身的缓存或响应头规则需单独核对，Cloudflare 的 `_headers` 在 Vercel 上不一定生效。
- [GitHub Pages](https://docs.astro.build/en/guides/deploy/github/) 在 Settings → Pages → GitHub Actions 中配置。用户根站或独立域名直接发布 `dist/`，可以用 Astro 官方工作流，或自行安装依赖、构建后通过 [Pages Actions](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) 上传部署。不要把凭据推到公开仓库；创建自动触发器前先核对其他平台的分支规则。

## GitHub Pages 的项目子路径

以 `https://alice.github.io/blog/` 为例，站点配置对应 `site: 'https://alice.github.io'` 和 `base: '/blog'`。目前主题的菜单、搜索表单、Pagefind、备用索引和文章链接都按根路径拼接，只设 Astro `base` 虽然能给构建资源加上前缀，但页面里仍会有断链，所以优先推荐根域名。如果明确需要项目子路径，按 [Astro 子路径指南](https://docs.astro.build/en/guides/deploy/github/)配置 `site` 和 `base`，让站内链接、表单、分页、正文和图片统一使用 `import.meta.env.BASE_URL`，并同步调整搜索请求、索引结果和 [Pagefind 的 baseUrl](https://pagefind.app/docs/search-config/)（注意避免对外链、锚点或已带前缀的资源重复拼接），无需为 GitHub 另写打包脚本。

同时检查[独立页面路由](../../../../src/pages/[...page].astro)：匹配路径前要先去掉部署前缀，否则 `/blog/about` 这类路径可能触发多级路径的 404 判断。用实际前缀直接访问并刷新一个已有独立页面，再从首页点击进入，顺便验收文章、归档、导航、图片、搜索页、Pagefind、备用索引和 canonical。要核对实际页面内容，不能只看 HTTP 200；如果子路径尚未适配，请明确指出限制，不要直接宣称可上线。
