---
name: deploy-cloudflare-pages
description: "将本项目的 Markdown 静态博客部署到 Cloudflare Pages。用于 Pages 本地检查、分支预览、首次建站、Direct Upload 和 Git 自动发布。"
---

# Cloudflare Pages 静态发布

先在仓库根目录按[总入口](../deploy-cloudflare/SKILL.md)确认操作范围、版本与依赖。全新检出后在 Node.js ≥ 22.23.4 下运行 `npm ci`，再执行 `npm run --silent deploy:plan`。若用户指定了内容源，传入相应的 `CONTENT_SOURCE`；只指定平台时沿用当前配置。

**确认内容源为 Markdown 后再继续。** 如果实际计划使用 WordPress，中止 Pages 流程并说明动态渲染需改用 [Workers](../deploy-cloudflare-workers/SKILL.md)。静态站不要执行 `npm run deploy` 或 `wrangler deploy`；其他静态托管平台见[静态托管说明](../deploy-cloudflare/references/static-hosts.md)。

## 本地检查

两种模式共用 `dist/`，不要并行构建或覆盖正在预览的目录；需要保留旧产物时在干净的副本中操作。检查失败则停止，不要复用旧产物。

```sh
npm run format:posts -- --check &&
CONTENT_SOURCE=markdown npm run check &&
CONTENT_SOURCE=markdown npm run deploy:pages:check
```

`format:posts -- --check` 用于校验待发布文章均已分配永久 `articleId`（本地直接构建时会自动补全缺失的 `articleId`，CI 环境则仅校验不写入）。`deploy:pages:check` 只运行 Astro 构建和[产物检查](../../../integrations/build-output.ts)，不会联网访问 Cloudflare。之后可用 `npm run preview` 本地浏览；若需模拟 Pages 路由，可在没有 Worker 重定向干扰的独立目录运行 `npx wrangler pages dev dist --ip 127.0.0.1`。验收完成后停掉由 Agent 启动的进程（用户要求保留时再提供地址和停止方法）。

**避免发布空站**。若 `markdown.postsDir` 不存在，[构建会失败](../../../integrations/format-posts.ts)。已有的空文章目录可以通过检查，[独立页面目录](../../../src/content.config.ts) `markdown.pagesDir` 允许缺失。按[配置文件说明](../../../README.md#配置文件)核对目录和实际 `.md` 文件，抽查预期文章的标题、正文与搜索结果。缺失时先排查路径、大小写和 Git 跟踪状态。

如果只需本地检查或预览，到这里即可结束。注意 `wrangler pages deploy` 没有 `--dry-run` 选项，分支预览会实际上传且[默认公开](https://developers.cloudflare.com/pages/configuration/preview-deployments/)。

## 选择接入方式

- [Git 集成](https://developers.cloudflare.com/pages/configuration/git-integration/)：适合持续自动发布。连接 GitHub 或 GitLab 仓库后，核对目标提交、根目录、生产分支和重复触发器。生产和预览环境均设为 `CONTENT_SOURCE=markdown`，构建命令为 `npm run build`，输出目录为 `dist`，无需配置 WordPress 凭据。首次连接可能立即触发生产构建，仅做预览时不要接入 Git。
- [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)：适合本机或外部 CI 手动上传。用此方式新建的项目无法原地转为原生 Git 集成；已接入 Git 的项目也可直接上传，但上传前需先核对关联仓库与触发器。

## 上传前核对

1. 本机用 `npx wrangler whoami` 检查账号，未登录先运行 `npx wrangler login`。在当前 shell 导出 32 位十六进制的 `CLOUDFLARE_ACCOUNT_ID`（仅写在 `.env` 中对 Wrangler 不生效）。外部 CI 通过机密管理注入具备 Pages Write 权限的 `CLOUDFLARE_API_TOKEN`。不要将令牌或完整 API 响应输出到日志。
2. 用 `npx wrangler pages project list --json` 查看已有项目、域名和 Git 接入状态，再从控制台或[项目详情 API](https://developers.cloudflare.com/api/pages/methods/get/) 核对生产分支。不要借用 Worker 名称，也不要默认假设生产分支就是 `main`；权限不足、超时或列表为空都不能说明项目不存在。
3. 检查传给 `--branch` 和 `--production-branch` 的参数值：为空、以 `-` 开头、包含空白或控制字符时直接停止，不要自行裁剪或改名，以免 Wrangler 将异常参数误判为选项或误发到生产环境。`--branch` 仅决定 Pages 部署环境，不会切换本地 Git 分支。
4. **区分新建与复用**：若只获准新建项目，遇到同名项目即停止（即使生产分支一致也不复用）；若允许复用已有项目，确认归属后按已有项目流程执行，不要加 `--create`。归属未确认前不要上传。

### 首次建站

新建前先确定生产分支；如果预览分支与生产分支同名，停止并说明冲突。

- **仅允许新建项目时**：通过 [Pages 创建 API](https://developers.cloudflare.com/api/pages/methods/create/) 提交 `name` 和 `production_branch`，核对返回的项目 ID 与详情，名称冲突即停止。只建站时到此为止；若同时获准上传，再按已有项目执行对应命令。
- **允许「有则复用、无则新建」并上传时**：确认目标后在命令末尾加上 `--create --production-branch "${PRODUCTION_BRANCH:?}"`（会复用同名项目并直接上传）。注意 `--production-branch` 仅声明生产分支，`--production` 才表示发布到生产环境。不要直接调用 `wrangler pages project create`，锁定版 Wrangler 可能会把新项目转交给 Workers。

## 执行上传

以下变量由 shell 传入。脚本会重新构建当前工作区，核对远端项目后在独立临时目录调用 Wrangler，避免受 Worker 重定向、Functions 或本地缓存影响。

**线上预览**（预览分支必须与远端生产分支不同；失败时不要改为生产发布）：

```sh
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name "${PAGES_PROJECT:?}" --branch "${PREVIEW_BRANCH:?}"
```

**正式发布**（目标分支必须与远端生产分支一致）：

```sh
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name "${PAGES_PROJECT:?}" --branch "${PRODUCTION_BRANCH:?}" --production
```

## 验收与异常处理

- [发布脚本](../../../scripts/pages.mjs)成功时会在最后一行输出包含 `project`、`environment`、`branch`、`id` 和 `url` 的 JSON。逐项核对，正式发布还需核对当前生产部署 ID。
- 若建站超时或查询失败，项目可能已创建成功，先查项目详情。若上传结果不明或环境不匹配，保留已知 ID、环境和 URL，通过 `npx wrangler pages deployment list --project-name "${PAGES_PROJECT:?}"` 或控制台查询记录，确认前不要重复创建或上传。
- 访问部署地址（正式发布还需核对正式域名），检查首页、文章正文、归档、搜索和 404 路径。确认 `/search-index.json` 返回数组、`/pagefind/pagefind-entry.json` 包含语言索引、`/pagefind/pagefind.js` 返回脚本。没有顶层 `404.html` 时，[不存在的路径也可能返回首页](https://developers.cloudflare.com/pages/configuration/serving-pages/)，不能只看 HTTP 200。
