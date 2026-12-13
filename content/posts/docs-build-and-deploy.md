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

仓库已内置 `.github/workflows/pages.yml` 工作流，可直接将 `content/` 下的文档与文章构建为静态站点并发布到 GitHub Pages：

1. 在 GitHub 仓库进入 **Settings → Pages**，将 **Source** 设置为 **GitHub Actions**。
2. 推送到 `main` 分支（或手动触发 `Deploy Docs to GitHub Pages` 工作流），Actions 会自动执行：
   - `npm run format:posts -- --check`（校验文章 `articleId`）
   - `CONTENT_SOURCE=markdown npm run check`
   - `CONTENT_SOURCE=markdown npm run build`（生成 `dist/` 与 Pagefind 索引）
   - 上传 `dist/` 并部署到 GitHub Pages。

> 注意：当前主题的菜单、搜索表单、Pagefind、JSON 索引与文章链接均按根路径拼接，推荐为 GitHub Pages 绑定自定义域名或使用 `<username>.github.io` 根路径仓库。若需更换公开域名，请在构建配置中同步更新 `site.url`。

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
