---
name: deploy-cloudflare-workers
description: "将本项目的 WordPress SSR 动态博客发布到 Cloudflare Workers。用于 Worker 部署试跑、源站绑定检查、本地或远程预览和 Workers Builds 自动发布。"
---

# Cloudflare Workers 动态发布

先按[部署总入口](../deploy-cloudflare/SKILL.md)确认操作范围、仓库版本与依赖。全新检出后在 Node.js ≥ 22.23.4 下执行 `npm ci`，再运行 `npm run --silent deploy:plan`。若用户指定了内容源，传入对应的 `CONTENT_SOURCE`；仅指定平台时沿用当前配置。

**仅用于 WordPress SSR。** 若计划使用 Markdown，中止 Workers 流程并改用 [Pages Skill](../deploy-cloudflare-pages/SKILL.md)。确认动态站后，检查、构建与发布都应显式传入 `CONTENT_SOURCE=wordpress`。两种模式共用 `dist/`，不要并行构建或覆盖正在预览的目录。

## 1. 核对源站、绑定与凭据

对照[配置文件说明](../../../content/posts/docs-getting-started-and-config.md#配置文件与环境变量)、[wrangler.jsonc](../../../wrangler.jsonc)、[.env.example](../../../.env.example)与[运行时校验](../../../src/config/wordpress-env.ts)。缺少配置时只报告变量名，切勿打印凭据或修改用户 `.env`。如需调整 Astro 首页、菜单、媒体或缓存策略，使用[本机配置页](../configure-blog/SKILL.md)（环境变量 `WP_CACHE_TTL` 优先于配置页保存的值）。

| 变量或绑定 | 说明 |
| --- | --- |
| `WP_ORIGIN` | 必填源站地址（仅协议、域名和可选端口）。公网回源必须为 HTTPS；HTTP 仅限本机开发回环地址，或配合 `VPC_SERVICE` 私网回源。 |
| `WP_CACHE_TTL` | 非负整数秒，默认沿用 `wordpress.cacheTtl`（初始 `60`）。设为 `"0"` 关闭 Worker 数据缓存，即使 `WP_PUBLIC_WINDOW` 为正也不复用正文。 |
| `WP_PUBLIC_WINDOW` | 非负整数秒，默认 `"0"`（正文与搜索每次请求均向源站校验公开状态，元数据仍可缓存）。不要擅自开启正文缓存。 |
| `CF_ACCESS_CLIENT_ID` / `CF_ACCESS_CLIENT_SECRET` | Cloudflare Access 服务凭据，成对填写或同时省略。 |
| `WP_USER` / `WP_APP_PASSWORD` | REST 默认匿名读取。需认证时成对填写（`WP_USER` 优先于旧名 `WP_USERNAME`；仅 `WP_USER` 非空且未设 `WP_APP_PASSWORD` 时回退 `WP_PASSWORD`）。部署脚本统一同步为 Worker 密钥 `WP_USERNAME` 与 `WP_APP_PASSWORD`。 |
| `VPC_SERVICE` | Workers VPC Service 绑定（在 `wrangler.jsonc` 的 `vpc_services` 中配置 `binding: "VPC_SERVICE"` 与 `service_id`），支持 HTTP 私网源站。旧绑定 `WP_VPC` 仍支持 HTTPS，但不能与 `VPC_SERVICE` 同时配置，也不要在 `.env` 中用同名字符串代替。 |
| `WP_MEDIA_SECRET` | `wordpress.media` 为 `proxy`，或为 `auto` 且绑定了 `VPC_SERVICE` / `WP_VPC` 时，需配置媒体签名密钥或完整 Access 凭据；`direct` 模式不代理媒体。 |

当 `WP_CACHE_TTL` 与 `WP_PUBLIC_WINDOW` 均大于 `0` 时，正文和搜索内容最多缓存两者中较短的时长，命中缓存不续期；撤稿或设密后短时间内仍可能读到旧内容（详见[缓存实现](../../../src/content-sources/wordpress/cache.ts)与[回归测试](../../../tests/wordpress-cache.test.mjs)）。

**凭据生效规则**：任一组凭据只填了一半时，[部署脚本](../../../scripts/cloudflare.mjs)会告警并跳过整组。脚本通过 `--keep-vars` 保留已有变量，更新源站、缓存参数与 `WP_ACTIVE_SECRETS`，并通过 `--secrets-file` 同步本次密钥——运行时只有 `WP_ACTIVE_SECRETS` 列出的凭据才会生效。若源站要求认证但缺少对应凭据，直接停止发布，不要依赖远端旧值；切换源站前先核对密钥归属。

## 2. 本地试跑与预览

已配置好目标环境时运行以下检查，任一步失败即停止：

```sh
CONTENT_SOURCE=wordpress npm run check &&
CONTENT_SOURCE=wordpress npm run deploy:check
```

**无凭据打包检查**：在干净副本中运行，排除 `.env*`、`.dev.vars*` 与进程中的真实凭据。`.invalid` 占位地址仅用于本次试跑，不得写入配置或带入正式发布（`npm run deploy` 会拒绝 `.invalid` 源站）：

- 普通公开源站：`CONTENT_SOURCE=wordpress WP_ORIGIN=https://example.invalid npm run deploy:check`
- 媒体模式为 `proxy`，或为 `auto` 且绑定 `VPC_SERVICE` / `WP_VPC`：`CONTENT_SOURCE=wordpress WP_ORIGIN=https://example.invalid WP_MEDIA_SECRET=dry-run-only npm run deploy:check`

### 核验与本地预览

- `deploy:check` 会执行构建、产物校验与 `wrangler deploy --dry-run`。核对 `dist/server/wrangler.json` 的入口为 `entry.mjs`、`ASSETS` 仅指向 `dist/client/`；内网源站还需核对 `vpc_services` 中的 `VPC_SERVICE`（或旧绑定 `WP_VPC`），脚本会按生成配置复核媒体凭据。本应走内网却缺少绑定时直接停止，不要退回公网尝试访问。
- 日志中出现 `Total Upload` 或空版本 ID 的 `deploy` 事件仍属于 `--dry-run` 试跑。试跑通过不代表真实认证、内网连通或已上线。
- **本地预览**：确认最新构建对应本次 Worker 后运行 `npm run preview`。默认以 `--local`（持久化目录 `.wrangler/state`）启动 Wrangler，按 Vite `production` 模式合并环境文件与进程变量，仅传入所需 WordPress 绑定。打开页面前再次确认测试源站与密钥，避免误请求真实源站。
- 显式传入 `npm run preview -- --env-file "${TEST_ENV_FILE:?}"` 会绕过脚本的默认合并与绑定校验，仅可在核对过的独立测试环境中使用，文件内需写全运行时变量与 `WP_ACTIVE_SECRETS`。
- `npm run preview` 使用本地模拟绑定。从本机测试真实 VPC 时，按[内网源站说明](../../../content/posts/docs-build-and-deploy.md#内网源站vpc-service)配置 `"remote": true` 并通过 `wrangler dev` 启动（会真实访问内网服务）。

## 3. 按授权选择发布方式

检查与本地预览到此为止。上传前核对账号、Worker 名称、分支与环境，并对照 [wrangler.jsonc](../../../wrangler.jsonc)、生成配置和 CI 绑定的 Worker；若存在 `WRANGLER_CI_OVERRIDE_NAME`，一并核对，与授权不一致时停止。

### 本机或外部 CI 正式发布

本机用 `npx wrangler whoami` 检查登录状态；外部 CI 通过机密管理提供 `CLOUDFLARE_ACCOUNT_ID` 与 `CLOUDFLARE_API_TOKEN`。确认正式环境试跑通过且不含占位地址后再执行，脚本会重新构建并同步密钥：

```sh
CONTENT_SOURCE=wordpress npm run deploy
```

### Workers Builds 自动发布

接入前确认目标提交包含默认配置 `src/config/site.defaults.json`、部署脚本与锁文件，并核对生产分支、根目录与路径触发规则。如需使用个人设置，按[配置文件说明](../../../content/posts/docs-getting-started-and-config.md#配置文件与环境变量)在构建环境中单独提供。按 [Workers Builds 文档](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)将生产构建命令留空，部署命令填 `CONTENT_SOURCE=wordpress npm run deploy`。在受信任的生产构建环境中配置真实源站、缓存参数与构建密钥；预览分支应单独配置命令与测试密钥，不要复用生产命令。

### 远程预览

[Workers Previews](https://developers.cloudflare.com/workers/previews/) 默认公开且没有 `--dry-run`，源站的 Access 认证也无法限制谁能访问预览链接。上传前确认分享范围与同名预览更新权限；若父 Worker 尚不存在，预览可能自动创建它，需先确认是否允许建站。不要用 `versions upload` 代替分支预览，以免访问生产资源。

1. 在干净副本的 `wrangler.jsonc` 中配置 `previews.vars`，填入测试 `WP_ORIGIN`，两个缓存秒数必须写成字符串（关闭时写 `"0"`，数字 `0` 可能导致 `WP_CACHE_TTL` 回退站点默认值）。构建环境变量不会自动成为运行时绑定。
2. `WP_ACTIVE_SECRETS` 仅列出要启用的测试密钥名，逗号分隔、不加空格（不用密钥填 `none`）。核对[预览专用密钥与绑定](https://developers.cloudflare.com/workers/previews/configuration/)、基础配置与同名预览保留值；旧凭据归属不明时，获准后用成对测试凭据覆盖，否则停止。上传密钥时在下方命令末尾加 `--secrets-file "${PREVIEW_SECRETS_FILE:?}"`（使用仓库外仅本人可读的临时 JSON，用后清理，禁止复用生产凭据）。
3. 运行 `CONTENT_SOURCE=wordpress npm run build`。远程预览直接调用 Wrangler 会跳过项目部署脚本校验，因此需确认 `dist/server/wrangler.json` 保留了所需预览配置，尤其是预览自己的 VPC 绑定与媒体签名条件（空的 `previews: {}` 无法运行）。缺少测试源站、密钥或隔离条件时停止，不要改用生产命令。
4. 确认父 Worker 与预览名称后执行预览上传：

```sh
npx wrangler preview --config dist/server/wrangler.json --worker-name "${WORKER:?}" --name "${PREVIEW_NAME:?}"
```

## 4. 发布后验收

- 需脚本解析输出时，仅在单次调用中设置私有临时目录下的 `WRANGLER_OUTPUT_FILE_PATH`，从 NDJSON 事件提取 ID 与 URL，用后清理（预览 `--json` 标准输出可能混有构建日志）。
- 正式发布用 `npx wrangler deployments list --config wrangler.jsonc` 核对版本与流量。预览只看本次预览记录，优先交付 `deployment_urls` 中的本次地址（`preview_urls` 可能随更新变化）；结果不明先查记录，勿重复上传。
- 检查首页、文章、全站搜索（刷新或请求 `/search-index.json`）、媒体（含 `/wp-media/` 代理路径）、`/rss.xml`、`/atom.xml` 与 `/sitemap.xml`；开启正文缓存时需等缓存过期后再复核。撤稿或设密测试仅使用模拟源站或专用测试内容。
- 汇报时分开说明构建、平台部署与真实回源的验证情况，附上实际环境、版本或预览 URL 以及未验证项。
