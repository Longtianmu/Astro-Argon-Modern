# Astro Argon Modern 开发指南

## 本机配置

用户需要打开设置、调整博客外观或排查保存效果时，使用 [`$configure-blog`](.agents/skills/configure-blog/SKILL.md)，在仓库根目录运行 `npm run config`。如果只是要求打开，保持服务运行并提供本机地址即可。配置页只编辑 Git 忽略的 `src/config/site.settings.json`，缺失时读取[仓库默认值](src/config/site.defaults.json)。个人设置不要强制加入 Git。WordPress 是只读内容源，配置任务不会回写源站、修改文章或环境文件，也不会触发发布。

## 发布 Skills

处理部署检查、线上预览、正式发布或 Git 自动发布时，在仓库根目录运行 `npm run deploy:plan`，按内容源和用户指定的平台读取对应的 `SKILL.md`。

| 仓库 Skill | 适用场景 | 发布内容 |
| --- | --- | --- |
| [`$deploy-cloudflare`](.agents/skills/deploy-cloudflare/SKILL.md) | 用户未指定平台、需要自动选择或比较静态托管 | 根据生产构建配置分流，也可查阅 [GitHub Pages 和 Vercel 说明](.agents/skills/deploy-cloudflare/references/static-hosts.md) |
| [`$deploy-cloudflare-pages`](.agents/skills/deploy-cloudflare-pages/SKILL.md) | Markdown 静态站 | Cloudflare Pages 通过 Git 集成或直接上传发布 `dist/` |
| [`$deploy-cloudflare-workers`](.agents/skills/deploy-cloudflare-workers/SKILL.md) | WordPress 动态站 | Cloudflare Workers 使用 `dist/server/wrangler.json`，仅公开 `dist/client/` |

**在 Cloudflare 上，静态站只走 Pages**，不要为静态站创建 Worker、配置 Workers Builds 或运行 Workers 部署命令；WordPress 动态渲染和媒体代理才使用 Workers。[当前 Astro Cloudflare 适配器已移除 Pages 支持](https://docs.astro.build/en/guides/integrations-guide/cloudflare/#removed-cloudflare-pages-support)，不要为了发布到 Pages 擅自切换内容源。如果用户明确指定其他静态托管平台，沿用 Markdown 构建，并先确认站点根路径。

## 开始工作

- 先用 `git rev-parse --show-toplevel` 和 `git status -sb` 确认仓库、分支和已有改动；有多个副本时核对 `origin` 和 [package.json](package.json) 脚本。保留用户改动，不要手改 `dist/`、`.astro/`、`.wrangler/` 和 `node_modules/`。
- Node.js 需 ≥ 22.23.4（以 `engines` 为准）。全新检出后用 `npm ci` 按锁文件安装依赖，直接使用项目内的 Astro 和 Wrangler。下文命令均在仓库根目录通过 macOS 或 Linux shell 执行。
- 开发服务用 `npm run dev -- --background` 后台启动，配合 `npm run astro -- dev status`、`npm run astro -- dev logs` 和 `npm run astro -- dev stop` 管理。
- `CONTENT_SOURCE` 按进程环境变量、Vite 环境文件、站点配置的顺序读取，默认 `markdown`。切换后需要重启开发服务或重新构建。两种模式共用 `dist/`，请依次构建，预览期间不要覆盖构建产物。

## 按任务定位代码

| 任务 | 入口和验证重点 |
| --- | --- |
| 站点与主题 | [本机配置页](README.md#本机配置页)读写 `src/config/site.settings.json`，博客通过 `src/config/index.ts` 加载。表单与服务在 `scripts/config/`，与博客共用 `src/config/schema.ts` 校验。主题选项见 `src/config/preferences.ts`，样式从 `src/styles/base/tokens.css` 和 `src/styles/global.css` 查起 |
| 文章与路由 | `src/content.config.ts` 定义 Markdown 字段。共享页面通过 `src/content-sources/index.ts` 读取内容，路由在 `src/pages/`。修改 `src/content-sources/pipeline/` 时覆盖两种输入 |
| 客户端交互 | `src/scripts/main.ts` 管理页面切换和事件，功能在 `src/scripts/features/`。验证直接进入、站内跳转和后退，检查移动布局、亮暗主题及重复监听 |
| 构建与预览 | [Astro 配置](astro.config.mjs) 选择适配器，[产物检查](integrations/build-output.ts) 校验公开目录与入口，[部署脚本](scripts/cloudflare.mjs) 处理预览与发布，[Pages 客户端](scripts/pages.mjs) 核对项目、分支和部署结果 |

## 本地验证

只改静态站时，运行 `CONTENT_SOURCE=markdown npm run check` 和 `CONTENT_SOURCE=markdown npm run build`，需要时再用 `npm run preview` 预览，核对首页、Pagefind 和备用搜索索引（无需 Cloudflare 登录或 WordPress 凭据）。

修改共享逻辑时，在不含真实凭据、`.env` 和 `.dev.vars` 的独立副本中运行[测试](tests/)并依次验证两种模式：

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

`npm run build` 只构建并校验产物。Markdown 的 `deploy:pages:check` 会做静态构建，不调用远端接口；WordPress 的 `deploy:check` 会构建并执行 Wrangler 的 `--dry-run`。占位源站仅用于打包检查，无法验证真实回源；请求行为请用模拟源站测试，覆盖撤稿、密码保护、搜索和媒体访问等场景。

`npm run preview` 用于本地预览最近一次构建：Markdown 模式走 Astro，WordPress 模式通过本地 Wrangler 读取根目录环境文件，打开动态页时可能会请求配置的源站。

## 发布前核对

- 先确认用户指定的平台、账号、项目名、内容源、分支和环境。检查、试跑或本地预览做到本地验证为止；线上预览会实际上传，只在已授权范围内创建项目、上传、推送自动部署分支或修改绑定。
- 本机用 `npx wrangler whoami` 检查账号，未登录时运行 `npx wrangler login`。外部 CI 通过机密管理提供 `CLOUDFLARE_ACCOUNT_ID` 和具备相应权限的 `CLOUDFLARE_API_TOKEN`。不要把令牌、源站凭据或环境文件写进日志、提交或公开目录。
- Git 自动发布前，确认目标提交包含所需脚本、配置和锁文件，并核对平台上的仓库连接、分支和触发条件。如果两个平台都连了同一个仓库，先确认推送会触发哪些部署。

## Astro 参考

处理相关任务前查阅 [Astro 文档](https://docs.astro.build) 中的[路由](https://docs.astro.build/en/guides/routing/)、[Astro 组件](https://docs.astro.build/en/basics/astro-components/)、[框架组件](https://docs.astro.build/en/guides/framework-components/)、[内容集合](https://docs.astro.build/en/guides/content-collections/)、[样式](https://docs.astro.build/en/guides/styling/)或[国际化](https://docs.astro.build/en/guides/internationalization/)指南。
