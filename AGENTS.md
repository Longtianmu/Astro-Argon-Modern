# Astro Argon Modern 开发指南

## 本机配置

用户需要打开设置、修改博客外观或排查保存效果时，使用 [`$configure-blog`](.agents/skills/configure-blog/SKILL.md)，在仓库根目录运行 `npm run config`。如果只是要求打开，保持服务运行并提供本机地址即可。配置页只编辑 Git 忽略的 `src/config/site.settings.json`，不存在时读取[仓库默认值](src/config/site.defaults.json)，不要把个人配置加入 Git。WordPress 是只读内容源，配置页仅调整 Astro 侧的读取与展示方式。

## 发布 Skills

处理部署检查、线上预览、正式发布或 Git 自动发布时，先在仓库根目录运行 `npm run deploy:plan`，再按内容源和目标平台读取对应的 `SKILL.md`：

| 仓库 Skill | 适用场景 | 发布方式 |
| --- | --- | --- |
| [`$deploy-cloudflare`](.agents/skills/deploy-cloudflare/SKILL.md) | 未指定平台、需自动选择或对比静态托管 | 根据构建配置分流，也可参考 [GitHub Pages 和 Vercel 说明](.agents/skills/deploy-cloudflare/references/static-hosts.md) |
| [`$deploy-cloudflare-pages`](.agents/skills/deploy-cloudflare-pages/SKILL.md) | Markdown 静态站 | Cloudflare Pages（Git 集成或直接上传 `dist/`） |
| [`$deploy-cloudflare-workers`](.agents/skills/deploy-cloudflare-workers/SKILL.md) | WordPress 动态站 | Cloudflare Workers（使用 `dist/server/wrangler.json`，仅公开 `dist/client/`） |

**在 Cloudflare 上，静态站只走 Pages**，不要为静态站创建 Worker 或配置 Workers Builds；只有 WordPress 动态渲染和媒体代理才使用 Workers。[当前 Astro Cloudflare 适配器已移除 Pages 支持](https://docs.astro.build/en/guides/integrations-guide/cloudflare/#removed-cloudflare-pages-support)，不要为了部署到 Pages 而擅自切换内容源。如果用户明确指定其他静态托管平台，沿用 Markdown 构建并确认站点根路径。

## 开始工作

- 先用 `git rev-parse --show-toplevel` 和 `git status -sb` 确认仓库、分支和现有改动；存在多个副本时核对 `origin` 和 [package.json](package.json)。保留用户改动，不要手动修改 `dist/`、`.astro/`、`.wrangler/` 和 `node_modules/`。
- Node.js 需 ≥ 22.23.4（以 `engines` 为准）。全新检出后运行 `npm ci` 按锁文件安装依赖。下文命令均在仓库根目录的 macOS / Linux shell 中执行。
- 开发服务使用 `npm run dev -- --background` 后台启动，配合 `npm run astro -- dev status`、`logs` 和 `stop` 管理。
- `CONTENT_SOURCE` 按进程环境变量 → Vite 环境文件 → 站点配置的顺序读取，默认 `markdown`。切换后需重启开发服务或重新构建。两种模式共用 `dist/`，请依次构建，预览期间不要覆盖产物。

## 代码结构速查

| 模块 | 入口与验证重点 |
| --- | --- |
| 站点与主题 | [本机配置页](README.md#本机配置页)读写 `src/config/site.settings.json`，博客通过 `src/config/index.ts` 加载。表单与服务在 `scripts/config/`，与博客共用 `src/config/schema.ts` 校验。主题选项见 `src/config/preferences.ts`，样式从 `src/styles/base/tokens.css` 和 `src/styles/global.css` 查起 |
| 文章与路由 | `src/content.config.ts` 定义 Markdown 字段。页面通过 `src/content-sources/index.ts` 读取内容，路由在 `src/pages/`。修改 `src/content-sources/pipeline/` 时需同时覆盖 Markdown 与 WordPress 两种输入 |
| 客户端交互 | `src/scripts/main.ts` 管理页面切换和事件，具体功能在 `src/scripts/features/`。需验证直接进入、站内跳转、浏览器后退、移动端布局、亮暗主题以及事件是否重复绑定 |
| 构建与预览 | [Astro 配置](astro.config.mjs) 选择适配器，[产物检查](integrations/build-output.ts) 校验公开目录与入口，[部署脚本](scripts/cloudflare.mjs) 处理预览与发布，[Pages 客户端](scripts/pages.mjs) 核对项目、分支和部署状态 |

## 本地验证

只改动静态站时，运行 `CONTENT_SOURCE=markdown npm run check` 和 `CONTENT_SOURCE=markdown npm run build`。需要时用 `npm run preview` 核对首页、Pagefind、备用搜索索引及[订阅与站点地图](README.md#订阅与站点地图)。本地静态验证无需 Cloudflare 登录或 WordPress 凭据。

本地 Markdown 构建（包括 `deploy:pages:check`）会给缺少[永久 ID](README.md#文章永久-id) 的非草稿文章补写 `articleId`。只校验文章 ID 时用 `npm run format:posts -- --check`。需要构建且保持原文不变时可在副本中验证。CI 构建遇到缺失 ID 会报错。

修改共享逻辑时，在不含真实凭据、`.env` 和 `.dev.vars` 的干净副本中运行[测试](tests/)并依次验证两种模式：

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

`npm run build` 和两种部署检查均不会上传。Markdown 的 `deploy:pages:check` 在本地构建并检查静态产物。WordPress 的 `deploy:check` 还会执行 Wrangler `--dry-run`。示例源站仅用于检查打包，真实请求行为请用模拟源站测试，覆盖撤稿、密码保护、搜索和媒体访问等场景。

`npm run preview` 用于本地预览最近一次构建：Markdown 模式走 Astro，WordPress 模式通过本地 Wrangler 读取根目录环境文件，访问动态页面时会请求配置的源站。

## 发布前核对

- 先确认用户指定的平台、账号、项目名、内容源、分支和环境。检查、试跑或本地预览止步于本地；线上预览会实际上传，仅在明确授权范围内创建项目、上传文件、推送自动部署分支或修改绑定。
- 本机用 `npx wrangler whoami` 检查登录账号，未登录先运行 `npx wrangler login`。外部 CI 通过机密管理提供 `CLOUDFLARE_ACCOUNT_ID` 和对应权限的 `CLOUDFLARE_API_TOKEN`。不要把令牌、源站凭据或环境文件写入日志、提交或公开目录。
- Git 自动发布前，确认目标提交包含所需脚本、配置和锁文件，并核对平台上的仓库连接、分支与触发规则。如果多个平台绑定了同一仓库，先确认推送会触发哪些部署。

## Astro 参考

修改相关代码前可查阅 [Astro 文档](https://docs.astro.build)：[路由](https://docs.astro.build/en/guides/routing/)、[Astro 组件](https://docs.astro.build/en/basics/astro-components/)、[框架组件](https://docs.astro.build/en/guides/framework-components/)、[内容集合](https://docs.astro.build/en/guides/content-collections/)、[样式](https://docs.astro.build/en/guides/styling/)、[国际化](https://docs.astro.build/en/guides/internationalization/)。
