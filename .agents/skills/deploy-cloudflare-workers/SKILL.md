---
name: deploy-cloudflare-workers
description: "将本项目的 WordPress SSR 动态博客发布到 Cloudflare Workers。用于 Worker 部署试跑、源站绑定检查、本地或远程预览和 Workers Builds 自动发布。"
---

# Cloudflare Workers 动态发布

在仓库根目录按[总入口](../deploy-cloudflare/SKILL.md)确认操作范围、版本和依赖。全新检出先用 Node ≥ 22.23.4 运行 `npm ci`，再执行 `npm run --silent deploy:plan`。如果用户明确指定了内容源，传入相应的 `CONTENT_SOURCE=markdown` 或 `CONTENT_SOURCE=wordpress`；只指定平台时沿用当前内容源。

**只用于 WordPress SSR。** 如果计划返回 Markdown，停掉 Workers 流程，改看 [Pages Skill](../deploy-cloudflare-pages/SKILL.md)。确认动态站后，检查、构建和发布都显式传入 `CONTENT_SOURCE=wordpress`。两种模式共用 `dist/`，不要并行构建或覆盖正在预览的目录。

## 1. 核对源站、绑定和凭据

对照[实际使用的站点设置](../../../README.md#配置文件)、[wrangler.jsonc](../../../wrangler.jsonc)、[.env.example](../../../.env.example)和[运行时校验](../../../src/config/wordpress-env.ts)。缺项时只报告变量名，不要输出凭据或修改用户的 `.env`。如果用户想调整 Astro 读取菜单、加载媒体或缓存数据的方式，使用[本机配置页](../configure-blog/SKILL.md)（这些设置只保存在 Astro 项目里，不会回写 WordPress；运行时的 `WP_CACHE_TTL` 优先于页面保存的默认值）。

| 变量或绑定 | 要求 |
| --- | --- |
| `WP_ORIGIN` | 必填 HTTPS 源站，只含协议、域名和可选端口。HTTP 回环地址只用于开发模式，试跑和构建后预览同样要求 HTTPS。 |
| `WP_CACHE_TTL` | 非负整数秒，默认沿用 `wordpress.cacheTtl`；`"0"` 表示关闭数据缓存。 |
| `WP_PUBLIC_WINDOW` | 非负整数秒，默认 `"0"`（正文和搜索每次请求都回源核验公开状态，元数据仍可缓存）。不要自行开启正文缓存。 |
| `CF_ACCESS_CLIENT_ID` / `CF_ACCESS_CLIENT_SECRET` | Access 服务凭据，成对填写或同时省略。 |
| `WP_USERNAME` / `WP_APP_PASSWORD` | REST 认证凭据，成对填写或同时省略。 |
| `WP_VPC` | 内网源站需要能调用 `fetch()` 的 Worker 绑定，不要在 `.env` 里填同名字符串代替。 |
| `WP_MEDIA_SECRET` | `media=proxy` 或 `media=auto` 且绑定了 `WP_VPC` 时，需要媒体签名密钥或完整 Access 凭据；`direct` 模式不代理媒体。 |

两个缓存参数都大于零时，正文和搜索内容最多缓存两者中较短的时长，命中缓存不会续期；撤稿或设密后短时间内仍可能读到旧内容（详见[缓存实现](../../../src/content-sources/wordpress/cache.ts)和[回归测试](../../../tests/wordpress-cache.test.mjs)）。

**核对本次实际启用的凭据**：任一组凭据只填了一半时，[部署脚本](../../../scripts/cloudflare.mjs)会告警并跳过整组。它会通过 `--keep-vars` 保留已有变量，更新源站、两个缓存参数和 `WP_ACTIVE_SECRETS`，并通过 `--secrets-file` 同步本次机密——只有启用清单里的凭据会生效。源站需要认证但本次缺少对应凭据时直接停止发布，不要依赖远端旧值；切换源站前先确认机密归属。

## 2. 本地试跑与预览

已配置好目标环境时运行以下检查，任一步失败即停止：

```sh
CONTENT_SOURCE=wordpress npm run check &&
CONTENT_SOURCE=wordpress npm run deploy:check
```

**无凭据打包检查**：在独立副本里运行，排除 `.env*`、`.dev.vars*` 和进程中的真实凭据。占位值只用于本次试跑，不要写入配置或带入上传（正式发布脚本会拒绝 `.invalid` 源站）：

- 普通公开源站：`CONTENT_SOURCE=wordpress WP_ORIGIN=https://example.invalid npm run deploy:check`
- 媒体模式为 `proxy`，或为 `auto` 且绑定 `WP_VPC`：`CONTENT_SOURCE=wordpress WP_ORIGIN=https://example.invalid WP_MEDIA_SECRET=dry-run-only npm run deploy:check`

### 核验与本地预览

- `deploy:check` 会执行构建和 `wrangler deploy --dry-run`。确认 `dist/server/wrangler.json` 的入口为 `entry.mjs`，`ASSETS` 只指向 `dist/client/`，并核对 `vpc_services`、`vpc_networks` 或 `services` 里的 `WP_VPC` 是否符合预期。脚本会按生成配置复核媒体凭据；预期走私网却没配绑定时直接停止，不要回退公网试访问。
- 日志里出现 `Total Upload` 或版本 ID 为空的 `deploy` 事件仍可能是试跑。试跑通过只说明打包和本地校验没问题，不能证明真实认证、私网连通或已经上线。
- **本地预览**：确认最新构建对应本次 Worker 后再执行 `npm run preview`。默认走本地 Wrangler，脚本会按 Vite 生产模式合并环境文件和当前进程变量，只传入所需的 WordPress 绑定（上一条命令临时设的变量不会延续）。打开页面前再确认一遍测试源站与机密，避免误请求真实源站。
- 显式传入 `npm run preview -- --env-file "${TEST_ENV_FILE:?}"` 会绕过脚本的默认合并和绑定校验，只应在核对过的独立测试环境中使用。文件里要写全所需运行时变量和匹配的凭据清单，不要把测试文件放进公开目录或提交到仓库。

## 3. 按授权选择一种发布方式

检查和本地预览到此为止。上传前核对账号、Worker 名称、分支与环境，并对照 [wrangler.jsonc](../../../wrangler.jsonc)、生成配置和 CI 连接的 Worker。如果存在 `WRANGLER_CI_OVERRIDE_NAME`，也要一并核对（它可能覆盖目标名称），与授权不一致时停止。

### 本机或外部 CI 正式发布

本机用 `npx wrangler whoami` 检查登录账号；外部 CI 通过机密管理提供 `CLOUDFLARE_ACCOUNT_ID` 和 `CLOUDFLARE_API_TOKEN`。确认正式环境试跑通过且不含占位值后再执行，脚本会重新构建并同步凭据：

```sh
CONTENT_SOURCE=wordpress npm run deploy
```

### Workers Builds 自动发布

接入前确认目标提交包含通用配置 `src/config/site.defaults.json`、部署脚本和锁文件，并核对生产分支、根目录和路径触发规则。若有本机个性化设置，请按[配置说明](../../../README.md#配置文件)在构建环境中单独提供。按 [Workers Builds 文档](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)把生产构建命令留空，部署命令填 `CONTENT_SOURCE=wordpress npm run deploy`。在受信任的生产构建环境里配置真实源站、缓存参数和构建机密；预览分支单独配命令和测试机密，不要复用生产命令。

### 远程预览

[Workers Previews](https://developers.cloudflare.com/workers/previews/) 默认公开，没有 `--dry-run`，且源站的 Access 认证拦不住谁能打开预览链接。上传前先确认分享范围和同名预览的更新权限；如果父 Worker 还不存在，预览可能会自动创建它，先确认是否允许建站。不要用 `versions upload` 代替分支预览，它可能会访问生产资源。

1. 在独立副本的 `wrangler.jsonc` 中配置 `previews.vars`，填好测试 `WP_ORIGIN`，两个缓存秒数都要写成字符串（关闭时写 `"0"`，数字 `0` 可能让 `WP_CACHE_TTL` 回退到站点默认值）。构建环境变量不会自动成为运行时绑定。
2. `WP_ACTIVE_SECRETS` 只列出要启用的测试机密名，逗号分隔、不加空格（如 `CF_ACCESS_CLIENT_ID,CF_ACCESS_CLIENT_SECRET`；不用机密填 `none`）。清单本身不会上传密钥，注意核对[预览专用机密和绑定](https://developers.cloudflare.com/workers/previews/configuration/)、基础配置以及同名预览保留的值；旧凭据归属不明时，获准后用成对的测试凭据一并覆盖，否则停止。随预览传机密时在下方命令末尾加 `--secrets-file "${PREVIEW_SECRETS_FILE:?}"`（使用仓库外仅本人可读的临时 JSON，用完清理，禁止复用生产凭据）。
3. 运行 `CONTENT_SOURCE=wordpress npm run build`。远程预览直接调 Wrangler，会跳过项目发布脚本的绑定校验，因此要确认 `dist/server/wrangler.json` 保留了所需预览设置，尤其是预览自己的 VPC 绑定和媒体签名条件（空的 `previews: {}` 跑不起来）。缺少测试源站、机密或隔离条件时直接停下，不要改用生产命令。
4. 确认父 Worker 和预览名称后，执行一次预览上传：

```sh
npx wrangler preview --config dist/server/wrangler.json --worker-name "${WORKER:?}" --name "${PREVIEW_NAME:?}"
```

## 4. 发布后验收

- 需要脚本读取输出时，只为单次调用设置私有临时目录下的 `WRANGLER_OUTPUT_FILE_PATH`，从 NDJSON 事件里提取 ID 和 URL，用后清理（预览的 `--json` 标准输出可能混有构建日志）。
- 正式发布用 `npx wrangler deployments list --config wrangler.jsonc` 核对版本和流量。预览只看本次预览记录，优先交付 `deployment_urls` 里的本次地址（`preview_urls` 可能随更新变化）；没有可核实的地址时如实说明。结果不明先查记录，不要重复上传。
- 检查首页、文章、全站搜索和媒体。刷新或重新请求 `/search-index.json`，排除浏览器内存里的旧索引；开启正文缓存时等缓存过期后再复核。撤稿或设密测试只用模拟源站或专用测试内容。
- 结果里分开说明构建、平台部署和真实回源的验证情况，附上实际环境、版本或预览 URL 以及未验证项。
