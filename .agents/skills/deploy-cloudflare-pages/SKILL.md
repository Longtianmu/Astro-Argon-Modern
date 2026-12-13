---
name: deploy-cloudflare-pages
description: "将本项目的 Markdown 静态博客部署到 Cloudflare Pages。用于 Pages 本地检查、分支预览、首次建站、Direct Upload 和 Git 自动发布。"
---

# Cloudflare Pages 静态发布

先按[部署总入口](../deploy-cloudflare/SKILL.md)确认操作范围、仓库版本与依赖。全新检出后在 Node.js ≥ 22.23.4 下执行 `npm ci`，再运行 `npm run --silent deploy:plan`。若用户指定了内容源，传入对应的 `CONTENT_SOURCE`；仅指定平台时沿用当前配置。

**确认内容源为 `markdown` 后再继续。** 若实际使用 WordPress，中止 Pages 流程并改用 [Workers Skill](../deploy-cloudflare-workers/SKILL.md)。静态站不要执行 `npm run deploy` 或 `wrangler deploy`；其他静态托管平台见[静态托管说明](../deploy-cloudflare/references/static-hosts.md)。

## 1. 本地检查

两种模式共用 `dist/`，不要并行构建或覆盖正在预览的目录；需要保留旧产物时在干净副本中操作。任一步检查失败即停止，不要复用旧产物。

```sh
npm run format:posts -- --check &&
CONTENT_SOURCE=markdown npm run check &&
CONTENT_SOURCE=markdown npm run deploy:pages:check
```

- `format:posts -- --check` 校验非草稿文章均已分配永久 `articleId`（本地直接执行 `npm run build` 会自动补写缺失 ID，CI 环境仅校验不写入）。
- `deploy:pages:check` 执行静态构建与[产物检查](../../../integrations/build-output.ts)（校验 `index.html`、`rss.xml`、`atom.xml`、`sitemap.xml`、`robots.txt`、`search-index.json`、`pagefind/pagefind.js`、`pagefind/pagefind-entry.json`，并拒绝服务端文件、本地配置、密钥与符号链接），不会联网访问 Cloudflare。
- 本地验收可运行 `npm run preview`；若需模拟 Pages 路由行为，可在不含 Worker 配置干扰的独立目录运行 `npx wrangler pages dev dist --ip 127.0.0.1`。验收后停掉由 Agent 启动的后台进程（用户要求保留时再提供地址与停止方式）。

**避免发布空站**：`markdown.postsDir` 必须存在（空目录可通过检查），`markdown.pagesDir` 允许缺失。按[配置文件说明](../../../content/posts/docs-getting-started-and-config.md#配置文件与环境变量)核对目录与 `.md` 文件，并抽查文章标题、正文与搜索结果。

若只需本地检查或预览，至此即可结束。注意 `wrangler pages deploy` 没有 `--dry-run` 选项，分支预览会实际上传且[默认公开](https://developers.cloudflare.com/pages/configuration/preview-deployments/)。

## 2. 选择接入方式

- **[Git 集成](https://developers.cloudflare.com/pages/configuration/git-integration/)**：适合持续自动发布。连接 GitHub/GitLab 仓库后，核对目标提交、根目录、生产分支与重复触发器；生产和预览环境均配置 `CONTENT_SOURCE=markdown`，构建命令为 `npm run build`，输出目录为 `dist`（无需 WordPress 凭据）。首次连接可能立即触发生产构建，仅做预览时不要接入 Git。
- **[Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/)**：适合本机或外部 CI 直接上传。通过此方式新建的项目无法原地转为原生 Git 集成；已接入 Git 的项目也可直接上传，但上传前需先核对关联仓库与触发器。

## 3. 上传前核对

1. 本机运行 `npx wrangler whoami` 检查登录状态，未登录先执行 `npx wrangler login`。在当前 shell 导出 32 位十六进制的 `CLOUDFLARE_ACCOUNT_ID`（仅写在 `.env` 中对 Wrangler 不生效）。外部 CI 通过机密管理注入具备 Pages Write 权限的 `CLOUDFLARE_API_TOKEN`。切勿把令牌或完整 API 响应打印到日志。
2. 运行 `npx wrangler pages project list --json` 查看已有项目、域名与 Git 状态，再通过控制台或[项目详情 API](https://developers.cloudflare.com/api/pages/methods/get/) 核对生产分支。不要借用 Worker 名称，也不要默认假设生产分支就是 `main`；列表为空、超时或权限不足均不能说明项目不存在。
3. 检查传入 `--branch` 与 `--production-branch` 的值：为空、以 `-` 开头、含空白或控制字符时立即停止，不要自行裁剪或改名。`--branch` 仅指定 Pages 部署环境，不会切换本地 Git 分支。
4. **区分新建与复用**：仅获准新建时，遇到同名项目即停止（即使生产分支一致也不复用）；允许复用时，确认归属后按已有项目上传，不要加 `--create`。归属未确认前禁止上传。

### 首次建站

新建前先确认生产分支；若预览分支与生产分支同名，停止并说明冲突。

- **仅允许新建项目时**：通过 [Pages 创建 API](https://developers.cloudflare.com/api/pages/methods/create/) 提交 `name` 与 `production_branch`，核对返回的项目 ID 与详情，名称冲突即停止。只建站时到此为止；若同时获准上传，再按已有项目执行上传命令。
- **允许「有则复用、无则新建」并上传时**：确认目标后在命令末尾加 `--create --production-branch "${PRODUCTION_BRANCH:?}"`。注意 `--production-branch` 仅声明生产分支，`--production` 才表示发布到生产环境。不要直接调用 `wrangler pages project create`，当前锁定的 Wrangler 版本可能会把新项目创建到 Workers。

## 4. 执行上传

以下变量由当前 shell 传入。[部署脚本](../../../scripts/cloudflare.mjs)会重新构建当前工作区，核对远端项目后在独立临时目录调用 Wrangler，避免受当前仓库 `wrangler.jsonc` 或本地缓存干扰。

**线上预览**（预览分支必须与远端生产分支不同；失败时不得改为生产发布）：

```sh
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name "${PAGES_PROJECT:?}" --branch "${PREVIEW_BRANCH:?}"
```

**正式发布**（目标分支必须与远端生产分支一致）：

```sh
CONTENT_SOURCE=markdown npm run deploy:pages -- --project-name "${PAGES_PROJECT:?}" --branch "${PRODUCTION_BRANCH:?}" --production
```

## 5. 验收与异常处理

- [Pages 客户端](../../../scripts/pages.mjs)成功时会在最后一行输出包含 `project`、`environment`、`branch`、`id` 与 `url` 的 JSON，逐项核对；正式发布还会校验远端当前生产部署 ID。
- 若建站或上传超时、状态不明，保留已知 ID、环境与 URL，通过 `npx wrangler pages deployment list --project-name "${PAGES_PROJECT:?}"` 或控制台查询，确认前不要重复创建或上传。
- 访问部署地址（正式发布还需核对正式域名），检查首页、文章正文、归档、搜索与 404 路径；确认 `/search-index.json` 返回数组、`/pagefind/pagefind-entry.json` 包含语言索引、`/pagefind/pagefind.js` 返回脚本，以及 `/rss.xml`、`/atom.xml`、`/sitemap.xml` 可正常访问。
