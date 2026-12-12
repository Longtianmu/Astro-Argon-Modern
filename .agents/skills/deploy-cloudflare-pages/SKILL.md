---
name: deploy-cloudflare-pages
description: "将本项目的 Markdown 静态博客部署到 Cloudflare Pages。用于 Pages 本地检查、分支预览、首次建站、Direct Upload 和 Git 自动发布。"
---

# Cloudflare Pages 静态发布

在仓库根目录按[总入口](../deploy-cloudflare/SKILL.md)确认操作范围、版本和依赖。全新检出后先用 Node ≥ 22.23.4 运行 `npm ci`，再执行 `npm run --silent deploy:plan`。如果用户明确指定了内容源，传入相应的 `CONTENT_SOURCE=markdown` 或 `CONTENT_SOURCE=wordpress`；只指定平台时沿用当前内容源。

**确认内容源是 Markdown 后再执行下列命令。** 如果计划返回 WordPress，先停掉 Pages 流程，并说明动态渲染需要改用 [Workers](../deploy-cloudflare-workers/SKILL.md)，不要用示例里的环境变量强行换源。静态站不要运行 `npm run deploy` 或 `wrangler deploy`；其他静态平台参考[静态托管](../deploy-cloudflare/references/static-hosts.md)。

## 本地检查

两种模式共用 `dist/`，不要并行构建或覆盖正在预览的目录；需要保留旧产物时在独立副本里操作。检查失败就停下，不要复用旧产物。

```sh
CONTENT_SOURCE=markdown npm run check &&
CONTENT_SOURCE=markdown npm run deploy:pages:check
```

第二条命令只运行 Astro 构建和[产物检查](../../../integrations/build-output.ts)，不会访问 Cloudflare。可用 `npm run preview` 本地浏览；如果要模拟 Pages 路由，在没有 Worker 配置重定向的独立副本里运行 `npx wrangler pages dev dist --ip 127.0.0.1`。验收完成后停掉自己启动的进程，用户要求保留时再提供地址和停止方式。

**避免误发空站**：[Markdown 加载器](../../../src/content.config.ts)在目录不存在时会返回空集合，空搜索索引也能通过检查。按照[配置文件说明](../../../README.md#配置文件)，核对本次构建实际使用的 `markdown.postsDir`、`markdown.pagesDir` 和实际文件（要改目录请通过[本机配置页](../configure-blog/SKILL.md)的「站点信息 → 内容源与开发」）。如果博客里应该有文章，抽查几篇的标题、正文和搜索结果；缺失时先查路径、大小写和 Git 跟踪状态。用户有意发布空站时除外。

如果只是检查或本地预览，到这里就可以结束了。注意 `wrangler pages deploy` 没有试跑选项，分支预览会实际上传且[默认公开](https://developers.cloudflare.com/pages/configuration/preview-deployments/)。

## 选择接入方式

- [Git 集成](https://developers.cloudflare.com/pages/configuration/git-integration/)适合持续发布。连接已授权的 GitHub 或 GitLab 仓库，核对目标提交、根目录、生产分支和重复触发器。生产和预览环境都设 `CONTENT_SOURCE=markdown`，构建命令为 `npm run build`，输出目录 `dist`，不要传 WordPress 凭据。首次连接可能会立刻触发生产构建，只做预览时不要接入 Git。
- [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)适合本机或外部 CI 上传。用这种方式新建的项目无法原地转为原生 Git 集成。已连接 Git 的项目也可以直接上传，上传前先核对关联仓库和触发器。

## 直接上传前核对

1. 本机用 `npx wrangler whoami` 核对账号，未登录先运行 `npx wrangler login`。给上传进程显式设置 32 位十六进制的 `CLOUDFLARE_ACCOUNT_ID`（只写进 Vite 的 `.env` 不生效）。外部 CI 通过机密管理注入具备 Pages Write 权限的 `CLOUDFLARE_API_TOKEN`。不要把令牌或完整 API 响应输出到日志里。
2. 用 `npx wrangler pages project list --json` 查看项目名、域名和 Git 接入情况，再从控制台或[项目详情](https://developers.cloudflare.com/api/pages/methods/get/)核对生产分支。不要借用 Worker 名称，也不要默认假设生产分支就是 `main`；权限不足、请求超时或列表没返回项目，都不能说明项目不存在。
3. 建站或上传前先检查传给 `--branch` 和 `--production-branch` 的原始值：空值、以 `-` 开头、含空白或控制字符时直接停止，不要自行修剪或改名，避免 Wrangler 把异常分支当成参数选项或丢失分支后误发到生产环境。`--branch` 只决定 Pages 部署环境，不会切换本地 Git 分支。
4. **区分新建和复用**：如果只获准新建项目，遇到同名项目就停下，即使生产分支一致也不复用；如果找到已有项目且允许复用，确认项目归属后按已有项目流程走，不要加 `--create`。项目归属未确认前不要上传。

### 首次建站

新建前先定好生产分支；如果请求的预览分支和生产分支同名，停止并说明冲突。

- **只允许用新项目时**：通过 [Pages 创建 API](https://developers.cloudflare.com/api/pages/methods/create/) 单独提交 `name` 和 `production_branch`，核对返回的项目 ID 与远端详情，名称冲突就停下。只建站时到此为止；如果同时获准预览或发布，再按已有项目执行对应命令。
- **允许「有则复用、无则新建」并上传时**：确认目标后才在命令末尾加 `--create --production-branch "${PRODUCTION_BRANCH:?}"`（它会复用同名项目并直接上传）。注意 `--production-branch` 只是声明生产分支，`--production` 才代表本次上线。不要直接用 `pages project create` 猜测目标，锁定版 Wrangler 可能会把新静态项目转交 Workers。

## 按授权只执行一条上传命令

以下变量由 shell 传入。脚本会重新构建当前工作区，核对远端项目后在独立目录调用 Wrangler，避免受 Worker 重定向、Functions 或项目缓存影响。

**仅线上预览**（确认预览分支与远端生产分支不同；执行后直接验收，失败也不要转生产）：

```sh
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name "${PAGES_PROJECT:?}" --branch "${PREVIEW_BRANCH:?}"
```

**正式发布**（目标分支必须与远端生产分支一致）：

```sh
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name "${PAGES_PROJECT:?}" --branch "${PRODUCTION_BRANCH:?}" --production
```

## 验收与异常处理

- [发布脚本](../../../scripts/pages.mjs)成功时最后一行 JSON 会输出 `project`、`environment`、`branch`、`id` 和 `url`。逐项核对，正式发布还要核对当前生产部署 ID。
- 建站超时或回查失败时，项目可能已经建好了，先查项目详情。上传结果不明或环境对不上时，保留已知 ID、环境和 URL，用 `npx wrangler pages deployment list --project-name "${PAGES_PROJECT:?}"` 或控制台查记录，确认前不要重复创建或上传。
- 访问部署地址（正式发布还要核对实际站点域名），检查首页、文章正文、归档、搜索和不存在的路径。确认 `/search-index.json` 返回数组，`/pagefind/pagefind-entry.json` 有语言索引，`/pagefind/pagefind.js` 返回脚本。没有顶层 `404.html` 时，[不存在的路径也可能返回首页](https://developers.cloudflare.com/pages/configuration/serving-pages/)，不能只看 HTTP 200。
