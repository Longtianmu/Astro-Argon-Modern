# Astro Argon Modern 开发指南

## 发布 Skills

处理部署检查、线上预览、正式发布或 Git 自动发布时，先按内容源读取对应的 `SKILL.md`，在仓库根目录执行其中的命令。

| 仓库 Skill | 适用场景 | 发布内容 |
| --- | --- | --- |
| [`$deploy-cloudflare-pages`](.agents/skills/deploy-cloudflare-pages/SKILL.md) | Markdown 静态站 | Cloudflare Pages 通过 Git 集成或直接上传发布 `dist/` |
| [`$deploy-cloudflare-workers`](.agents/skills/deploy-cloudflare-workers/SKILL.md) | WordPress 动态站 | Cloudflare Workers 使用 `dist/server/wrangler.json`，仅公开 `dist/client/` |

**静态站只走 Pages。** 不为静态站创建 Worker、配置 Workers Builds 或运行 Workers 部署命令。WordPress 实时渲染和媒体代理使用 Workers。[当前 Astro Cloudflare 适配器已移除 Pages 支持](https://docs.astro.build/en/guides/integrations-guide/cloudflare/#removed-cloudflare-pages-support)，不要为了发布到 Pages 擅自切换内容源。

## 开始工作

- 用 `git rev-parse --show-toplevel` 和 `git status -sb` 确认仓库、分支与已有改动。有多个副本时核对 `origin` 和 [package.json](package.json) 的脚本。保留用户改动，避免手改 `dist/`、`.astro/`、`.wrangler/` 和 `node_modules/`。
- 使用 Node.js ≥ 22.23.4（以 `engines` 为准）。干净检出后用 `npm ci` 按锁文件安装，使用项目内的 Astro 和 Wrangler。下文命令在仓库根目录用 macOS 或 Linux shell 执行。
- 开发服务用 `npm run dev -- --background` 后台启动。用 `npm run astro -- dev status`、`npm run astro -- dev logs` 和 `npm run astro -- dev stop` 管理本次启动的服务。
- `CONTENT_SOURCE` 依次取进程环境、Vite 环境文件和站点配置，默认 `markdown`。切换后重启开发服务或重新构建。两种模式共用 `dist/`，在同一目录中串行构建，预览期间不要覆盖产物。

## 按任务定位代码

| 任务 | 入口和验证重点 |
| --- | --- |
| 站点与主题 | `src/config/site.config.ts`、`schema.ts` 和 `preferences.ts` 管理默认值、校验和用户偏好。主题样式从 `src/styles/base/tokens.css` 和 `src/styles/global.css` 查起 |
| 文章与路由 | `src/content.config.ts` 定义 Markdown 字段。共享页面通过 `src/content-sources/index.ts` 读取内容，路由在 `src/pages/`。修改 `src/content-sources/pipeline/` 时覆盖两种输入 |
| 客户端交互 | `src/scripts/main.ts` 管理页面切换和事件，功能在 `src/scripts/features/`。验证直接进入、站内跳转和后退，检查移动布局、亮暗主题及重复监听 |
| 构建与预览 | [Astro 配置](astro.config.mjs) 选择适配器，[产物检查](integrations/build-output.ts) 校验公开目录与入口，[部署脚本](scripts/cloudflare.mjs) 选择本地预览和 Workers 发布方式 |

## 本地验证

只改静态站时，运行 `CONTENT_SOURCE=markdown npm run check` 和 `CONTENT_SOURCE=markdown npm run build`，按需用 `npm run preview` 预览。核对首页、Pagefind 和备用搜索索引，无需 Cloudflare 登录或 WordPress 凭据。

改共享逻辑时，在不含真实凭据、`.env` 和 `.dev.vars` 的独立副本中运行[测试](tests/)并依次验证两种模式。

```sh
(
  set -e
  npm test
  CONTENT_SOURCE=markdown npm run check
  CONTENT_SOURCE=markdown npm run build
  CONTENT_SOURCE=wordpress WP_ORIGIN=https://example.invalid npm run check
  CONTENT_SOURCE=wordpress WP_ORIGIN=https://example.invalid npm run deploy:check
)
```

`npm run build` 只构建。WordPress 的 `deploy:check` 自带构建并运行 Wrangler 的 `--dry-run`。占位源站仅用于检查，无法验证真实回源。请求行为用模拟源站验证，覆盖撤稿、密码保护、搜索和媒体访问。

`npm run preview` 本地预览最近一次构建。Markdown 用 Astro，WordPress 用本地 Wrangler 读取根目录的环境文件，打开动态页可能访问配置的源站。

## 发布前核对

- 先确认用户指定的平台、账号、项目名、内容源、分支和环境。检查、试跑或本地预览任务到本地验证为止。线上预览也会上传。只在已授权范围内创建项目、上传、推送自动部署分支或修改绑定。
- 本机用 `npx wrangler whoami` 核对账号，未登录时用 `npx wrangler login`。外部 CI 用机密管理提供 `CLOUDFLARE_ACCOUNT_ID` 和目标所需权限的 `CLOUDFLARE_API_TOKEN`。不要把令牌、源站凭据或环境文件写进日志、提交或公开目录。
- Git 自动发布前，核对目标提交包含所需脚本、配置和锁文件。检查平台上的仓库连接、分支和触发条件。若两个平台都连接同一仓库，先确认推送会触发哪些部署。

## Astro 参考

处理相关任务前查阅 [Astro 文档](https://docs.astro.build) 中的[路由](https://docs.astro.build/en/guides/routing/)、[Astro 组件](https://docs.astro.build/en/basics/astro-components/)、[框架组件](https://docs.astro.build/en/guides/framework-components/)、[内容集合](https://docs.astro.build/en/guides/content-collections/)、[样式](https://docs.astro.build/en/guides/styling/)或[国际化](https://docs.astro.build/en/guides/internationalization/)指南。
