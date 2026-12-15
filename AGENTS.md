# Astro Argon Modern 开发指南

## 本机配置

用户需要打开配置页、调整博客外观或排查保存效果时，使用 [`configure-blog`](.agents/skills/configure-blog/SKILL.md)，在仓库根目录运行 `npm run config`（自动化场景可加 `-- --no-open`）。若仅要求打开配置页，保持服务运行并提供本机地址即可。配置页只编辑被 Git 忽略的 `src/config/site.settings.json`，可保存差异或完整配置。个人设置按字段继承[仓库默认值](src/config/site.defaults.json)，数组整体替换，合并规则见 [site-settings.ts](src/config/site-settings.ts)。切勿将个人配置提交到 Git。WordPress 仅作为内容源，配置页只调整 Astro 侧的读取与展示方式。

## 发布技能

处理部署检查、本地或线上预览、正式发布或 Git 自动发布时，先在仓库根目录运行 `npm run --silent deploy:plan`，再按内容源和目标平台读取对应的 `SKILL.md`：

| 仓库技能 | 适用场景 | 发布方式 |
| --- | --- | --- |
| [`deploy-cloudflare`](.agents/skills/deploy-cloudflare/SKILL.md) | 未指定平台、需自动分流或对比静态托管 | 根据构建配置分流，可参考 [Vercel 与 GitHub Pages 说明](.agents/skills/deploy-cloudflare/references/static-hosts.md) |
| [`deploy-cloudflare-pages`](.agents/skills/deploy-cloudflare-pages/SKILL.md) | Markdown 静态站 | Cloudflare Pages（Git 集成或直接上传 `dist/`） |
| [`deploy-cloudflare-workers`](.agents/skills/deploy-cloudflare-workers/SKILL.md) | WordPress 动态站 | Cloudflare Workers（使用 `dist/server/wrangler.json`，仅公开 `dist/client/`） |

**在 Cloudflare 上，静态站只走 Pages**，不要为静态站创建 Worker 或配置 Workers Builds；只有 WordPress 动态渲染和媒体代理才使用 Workers。[当前 Astro Cloudflare 适配器已移除 Pages 支持](https://docs.astro.build/en/guides/integrations-guide/cloudflare/#removed-cloudflare-pages-support)，不要为迁就平台而擅自切换内容源。若用户指定其他静态托管平台，沿用 Markdown 构建并核对站点根路径。

## 开始工作

- 先用 `git rev-parse --show-toplevel` 与 `git status -sb` 确认仓库根目录、分支与现有改动；存在多个副本时核对 `origin` 与 [package.json](package.json)。保留用户改动，不要手动修改 `dist/`、`.astro/`、`.wrangler/` 与 `node_modules/`。
- Node.js 需 ≥ 22.23.4（以 `engines` 为准）。全新检出后运行 `npm ci` 按锁文件安装依赖。
- 开发服务使用 `npm run dev -- --background` 后台启动，配合 `npm run astro -- dev status`、`logs` 与 `stop` 管理。
- `CONTENT_SOURCE` 按「进程环境变量 → Vite 环境文件 → 站点配置」顺序读取，默认 `markdown`。切换内容源后需重启开发服务或重新构建。两种模式共用 `dist/`，请依次构建，预览期间不要覆盖产物。

## 代码结构速查

| 模块 | 入口与验证重点 |
| --- | --- |
| 站点与主题 | [本机配置页](content/posts/docs-getting-started-and-config.md#本机配置页)读写 `src/config/site.settings.json`，博客通过 `src/config/index.ts` 加载。表单与服务在 `scripts/config/`，与博客共用 `src/config/schema.ts` 进行字段校验。主题选项见 `src/config/preferences.ts`，样式从 `src/styles/base/tokens.css` 与 `src/styles/global.css` 查起 |
| 文章与路由 | `src/content.config.ts` 定义 Markdown 字段。页面通过 `src/content-sources/index.ts` 读取内容，路由在 `src/pages/` 与 `src/endpoints/`。修改 `src/content-sources/pipeline/` 时需同时覆盖 Markdown 与 WordPress 两种输入 |
| 客户端交互 | `src/scripts/main.ts` 管理页面切换与事件委派，具体功能在 `src/scripts/features/`。需验证直接进入、站内无刷新跳转、浏览器后退、移动端布局、亮暗主题与事件防重复绑定 |
| 构建与预览 | [Astro 配置](astro.config.mjs) 选择适配器，[产物检查](integrations/build-output.ts) 校验公开目录与入口，[部署脚本](scripts/cloudflare.mjs) 处理预览与发布，[Pages 客户端](scripts/pages.mjs) 核对项目、分支与部署状态 |

## 本地验证

只改动静态站时，运行 `CONTENT_SOURCE=markdown npm run check` 与 `CONTENT_SOURCE=markdown npm run build`。需要时用 `npm run preview` 核对首页、搜索页、`/search-index.json` 及[订阅与站点地图](content/posts/docs-getting-started-and-config.md#订阅与站点地图)。本地静态验证无需 Cloudflare 登录或 WordPress 凭据。

两种模式的构建都在内容同步后执行 Astro 和 TypeScript 诊断，发现错误即停止打包。Markdown 的 `check` 和 `build`（含 `deploy:pages:check`）只读校验[永久 ID](content/posts/docs-content-and-wordpress.md#文章永久-id)，非草稿文章缺少 ID、格式错误或冲突时直接失败，不改写原文。仅校验 ID 可运行 `npm run format:posts -- --check`。仅运行 `npm run format` 或 `npm run format:posts` 才会补写缺失的 ID。

修改共享逻辑时，在不含真实凭据、`.env` 与 `.dev.vars` 的干净副本中运行[测试](tests/)并依次验证两种模式：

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

`npm run build`、`deploy:pages:check` 与 `deploy:check` 均只在本地执行，不会上传产物。示例源站仅用于打包校验，真实请求行为请用模拟源站测试，覆盖撤稿、设密、搜索与媒体代理等场景。

`npm run preview` 用于本地预览最近一次构建：Markdown 模式使用 Astro 预览，WordPress 模式通过本地 Wrangler 读取根目录环境文件，访问动态页面时会请求配置的源站。

## 发布前核对

- 先确认用户指定的平台、账号、项目/Worker 名称、内容源、分支与环境。本地检查、试跑与本地预览止步于本地；线上预览会实际上传，仅在明确授权范围内建站、上传、推送自动部署分支或修改绑定。
- 本机用 `npx wrangler whoami` 检查登录状态，未登录先运行 `npx wrangler login`。外部 CI 通过机密管理提供 `CLOUDFLARE_ACCOUNT_ID` 与对应权限的 `CLOUDFLARE_API_TOKEN`。切勿将令牌、源站凭据或环境文件写入日志、提交或公开目录。
- Git 自动发布前，确认目标提交包含所需脚本、配置与锁文件，并核对所有已绑定平台的仓库连接、分支与触发规则。

## Astro 参考

修改相关代码前可查阅 [Astro 文档](https://docs.astro.build)：[路由](https://docs.astro.build/en/guides/routing/)、[Astro 组件](https://docs.astro.build/en/basics/astro-components/)、[框架组件](https://docs.astro.build/en/guides/framework-components/)、[内容集合](https://docs.astro.build/en/guides/content-collections/)、[样式](https://docs.astro.build/en/guides/styling/)、[国际化](https://docs.astro.build/en/guides/internationalization/)。
