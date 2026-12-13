---
articleId: md/e8b7c597-7545-43df-abe5-b84dac1161b0
title: "构建与部署指南：Cloudflare、Vercel 与 GitHub Pages"
publishedAt: 2026-12-14 00:30:00
updatedAt: 2026-12-14 00:30:00
excerpt: "介绍如何使用 GitHub Pages 自动部署文档站点，以及将 Markdown 静态站发布到 Cloudflare Pages / Vercel、将 WordPress 动态站发布到 Cloudflare Workers（含 VPC Service 内网回源）。"
categories:
  - "主题文档"
tags:
  - "部署"
  - "GitHub Pages"
  - "Cloudflare"
---

运行 `npm run deploy:plan` 查看当前内容源对应的部署平台与检查命令。使用 Git 自动发布时，如需沿用本机站名、外观或目录设置，请在构建前生成 `src/config/site.settings.json`（缺失时使用仓库默认配置 `src/config/site.defaults.json`）。

---

## Markdown 静态站 → GitHub Pages

仓库内的 `.github/workflows/pages.yml` 会用本主题渲染项目文档。个人主页和每个仓库的项目站可以同时使用。

1. 在 GitHub 仓库进入 **Settings → Pages**，将 **Source** 设置为 **GitHub Actions**。
2. 推送到 `main` 分支，或在 **Actions → Deploy Docs to GitHub Pages → Run workflow** 手动触发。工作流会执行以下步骤。
   - 读取 GitHub Pages 的公开地址，在全新检出中运行 `scripts/prepare-docs.mjs`，从 `content/posts/` 复制五篇指南和一篇关联示例，生成文档专用的站名与导航。
   - `npm run format:posts -- --check`（校验文章 `articleId`）
   - `CONTENT_SOURCE=markdown npm run check`
   - `CONTENT_SOURCE=markdown npm run build`（生成 `dist/` 与 Pagefind 索引）
   - 上传 `dist/` 并部署到 GitHub Pages。

3. 打开部署任务显示的网址。项目站默认路径为 `https://<用户名>.github.io/<仓库名>/`。若绑定或更换自定义域名，请重新运行工作流以更新绝对链接。

新增文档时，在 `scripts/prepare-docs.mjs` 的 `guides` 中登记菜单标题和文件名（不含 `.md`）。若要用此工作流发布自己的 Markdown 博客，可移除准备文档的步骤，改为给构建步骤传入 `SITE_URL: ${{ steps.pages.outputs.base_url }}`，并保留 `CONTENT_SOURCE: markdown`。

### 其他子目录部署与本地验证

「站点地址」填写完整的公开网址，例如 `https://example.com/blog/`。构建环境变量 `SITE_URL` 优先于配置文件的 `site.url`。主题自动解析域名和部署目录，站内菜单与正文可继续写 `/archives`、`/avatar.svg`。相对 Markdown 链接、外链、锚点和查询参数保留原有语义。自定义脚本或内联 CSS 中手写的地址需自行适配。

在终端中用同一地址构建和预览普通博客，打开预览服务的 `/blog/` 路径。以下命令只影响子进程，不修改本机站点配置。

```bash
(
  export CONTENT_SOURCE=markdown SITE_URL=https://example.com/blog/
  npm run build && npm run preview
)
```

静态托管时，将 `dist/` 的内容挂载到对应目录。WordPress 模式下，Worker 应收到包含部署目录的请求，`WP_ORIGIN` 仍只填写源站协议、域名和可选端口。

---

## Markdown 静态站 → Cloudflare Pages

```bash
npm run format:posts -- --check
CONTENT_SOURCE=markdown npm run check
CONTENT_SOURCE=markdown npm run deploy:pages:check
npm run preview
```

- **Git 自动部署**：在 Cloudflare Pages 连接仓库，设置环境变量 `CONTENT_SOURCE=markdown`，构建命令为 `npm run build`，输出目录为 `dist`。
- **命令行直接上传**：确认 `npx wrangler whoami` 已登录并导出 32 位 `CLOUDFLARE_ACCOUNT_ID`（CI 中还需 `CLOUDFLARE_API_TOKEN`）：

```bash
# 创建或复用同名项目并发布预览
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name my-blog --branch preview \
  --create --production-branch main

# 已有项目发布预览
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name my-blog --branch preview

# 发布到生产环境
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name my-blog --branch main --production
```

---

## Markdown 静态站 → Vercel

在平台构建环境设置 `CONTENT_SOURCE=markdown`，构建命令为 `npm run build`，输出目录为 `dist`（Pagefind 索引已自动生成）：

- 框架选择 **Astro**，纯静态模式无需安装 `@astrojs/vercel` 适配器。
- 注意 `public/_headers` 为 Cloudflare Pages 格式，Vercel 上需按需在 `vercel.json` 单独配置响应头。

---

## WordPress 动态站 → Cloudflare Workers

在 `wrangler.jsonc` 确认 Worker 名称，配置好 `WP_ORIGIN` 与所需凭据后先执行检查与试跑：

```bash
CONTENT_SOURCE=wordpress npm run check
CONTENT_SOURCE=wordpress npm run deploy:check
```

无凭据仅测试打包可运行 `CONTENT_SOURCE=wordpress WP_ORIGIN=https://example.invalid npm run deploy:check`（需要媒体签名时补充 `WP_MEDIA_SECRET=dry-run-only`）。确认真实源站、账号与 Worker 名称后执行正式发布：

```bash
CONTENT_SOURCE=wordpress npm run deploy
```

> 使用 Cloudflare Workers Builds 自动发布时，生产构建命令留空，部署命令填 `CONTENT_SOURCE=wordpress npm run deploy`。

### 内网源站（VPC Service）

若源站通过 [Workers VPC Service](https://developers.cloudflare.com/workers-vpc/configuration/vpc-services/) 接入，在构建使用的 `wrangler.jsonc` 中添加 `vpc_services`（绑定名用 `VPC_SERVICE`，填入 `service_id`），保留 Astro 自动生成的入口（旧绑定 `WP_VPC` 仍支持 HTTPS，不能与 `VPC_SERVICE` 同时配置）。

- 若隧道连接的是 HTTP 源站，在 `WP_ORIGIN` 中填写 WordPress 虚拟主机名（如 `http://wordpress.example.com`），不要带非标准端口以免触发 WordPress 重定向。
- 建议使用独立的 `WP_MEDIA_SECRET` 对媒体代理签名，避免把公网入口的 Access 凭据传给内网服务。
- 本机调试真实 VPC 时，可在绑定上临时加上 `"remote": true`，构建后通过 `npx wrangler dev --config dist/server/wrangler.json --env-file /path/to/test.env --ip 127.0.0.1` 启动（`npm run preview` 默认使用 `--local`）。
