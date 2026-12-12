---
name: deploy-cloudflare-workers
description: "将本项目的 WordPress SSR 动态博客发布到 Cloudflare Workers。用于 Worker 部署试跑、源站变量与绑定检查、Workers Builds 自动发布和远程预览。Markdown 静态站只使用 Cloudflare Pages。"
---

# Cloudflare Workers 动态发布

仅用于 **WordPress SSR 动态站**。

- 若目标是 Markdown 静态站，请改用 `$deploy-cloudflare-pages`，不要运行 Workers 构建、试跑或发布。
- 仓库默认内容源为 `markdown`，所有动态站构建、试跑与发布命令均需显式指定 `CONTENT_SOURCE=wordpress`。

---

## 1. 配置与凭据检查

在仓库根目录核对 [wrangler.jsonc](../../../wrangler.jsonc)（`name` 与兼容性配置）、[package.json](../../../package.json)、[scripts/cloudflare.mjs](../../../scripts/cloudflare.mjs) 与 [src/config/wordpress-env.ts](../../../src/config/wordpress-env.ts)。干净检出先运行 `npm ci`（要求 Node.js ≥ `22.23.4`）。两种内容源共用 `dist/`，严禁并行构建。

对照 [.env.example](../../../.env.example) 检查部署环境：

| 变量 / 绑定 | 规则与说明 |
| --- | --- |
| `WP_ORIGIN` | **必填**。正式环境必须为 HTTPS 源站，仅含协议、域名及可选端口（本机开发允许 HTTP 访问 localhost）。 |
| `WP_CACHE_TTL` | 可选。非负整数（单位：秒，默认 `60`，`0` 为关闭缓存）。 |
| `CF_ACCESS_CLIENT_ID` / `CF_ACCESS_CLIENT_SECRET` | 成对填写或同时省略。**缺一会被脚本告警并跳过，试跑仍可能通过**，若源站启用 Access 需先补齐。 |
| `WP_USERNAME` / `WP_APP_PASSWORD` | 成对填写或同时省略。REST 接口需要认证时提供，缺一同样会被跳过。 |
| `WP_MEDIA_SECRET` | 当 `media: 'proxy'` 或 `auto` 搭配 `WP_VPC` 且未启用 Access 时必填，用于媒体代理签名。 |
| `WP_VPC` | 源站仅走内网通道时在 Worker 配置中绑定。 |

> **安全与凭据同步说明**：
> - 缺项只报告变量名，绝不打印密钥值或擅自修改用户 `.env`。
> - 部署脚本通过 `--keep-vars` 保留已有变量，传入 `WP_ORIGIN`、`WP_CACHE_TTL` 与 `WP_ACTIVE_SECRETS`，并通过 `--secrets-file` 同步本次启用的凭据。旧机密即使留在 Cloudflare 后台，也只有列入 `WP_ACTIVE_SECRETS` 的才会生效；切换源站时务必核对凭据归属。

---

## 2. 本地试跑与预览

```sh
CONTENT_SOURCE=wordpress npm run check
CONTENT_SOURCE=wordpress npm run deploy:check
```

- `deploy:check` 会执行一次完整构建并运行 `wrangler deploy --dry-run`。
- **产物核对**：确认 `dist/server/wrangler.json` 中入口为 `entry.mjs`，且 `ASSETS` 绑定指向 `dist/client/`（仅公开客户端资源）。若出现静态站产物或校验报错，立即停止并检查 `CONTENT_SOURCE`。
- **勿将日志中的 `Total Upload` 当作已上线**。
- **无凭据构建检查**：在无真实凭据的干净副本中可用 `WP_ORIGIN=https://example.invalid` 验证打包流程，但严禁将占位值用于实际发布或宣称源站连通性通过。
- **本地预览**：`npm run preview` 通过本地 Wrangler 读取根目录环境文件（`.env`、`.env.local`、`.env.production`、`.env.production.local`），打开动态页可能会请求真实源站。

---

## 3. 发布到 Cloudflare Workers

检查或试跑任务到此为止。远程预览、生产发布或启用自动发布均需在用户明确授权后执行，上传前核对：**Cloudflare 账号、Worker 名称、分支与目标环境**（勿向预览分支传入生产机密）。

### 方式 A：本机或外部 CI 发布

1. 核对登录账号（外部 CI 通过机密提供 `CLOUDFLARE_ACCOUNT_ID` 与 `CLOUDFLARE_API_TOKEN`）：
   ```sh
   npx wrangler whoami
   ```
2. 确认试跑通过后，执行正式发布（脚本会自动重新构建并同步 Secrets，无需预先 `npm run build`）：
   ```sh
   CONTENT_SOURCE=wordpress npm run deploy
   ```

### 方式 B：Workers Builds（Git 自动发布）

1. 在 Cloudflare 连接包含部署脚本的仓库，核对 **Worker 名称**、**生产分支**、**仓库根目录** 与 **路径触发规则**。
2. 构建配置（参考 [Workers Builds 文档](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)）：
   - **构建命令**：留空（由部署脚本统一执行构建）
   - **部署命令**：`CONTENT_SOURCE=wordpress npm run deploy`
3. 在构建环境变量中提供真实 `WP_ORIGIN`，将所需凭据放入构建机密供脚本通过 `--secrets-file` 同步（不要假定后台旧机密会自动启用）。

### 方式 C：远程预览（Workers Previews）

仓库未预设完整的远程预览配置，按以下步骤谨慎执行：

1. 先生成构建产物：`CONTENT_SOURCE=wordpress npm run build`
2. 核对 `dist/server/wrangler.json` 中的 `previews` 配置、测试源站、预览机密与绑定（远程预览不会运行生产部署脚本，CI 变量也不会自动成为运行时绑定）。
3. 确认环境隔离与目标名称后执行：
   ```sh
   npx wrangler preview --config dist/server/wrangler.json --name "${PREVIEW_NAME:?}"
   ```
   - 若缺少隔离配置或测试源站，立即停止，不要改用生产发布命令。

---

## 4. 发布后验收

1. 生产发布后核对版本与流量分配（预览仅核对预览记录与 URL）：
   ```sh
   npx wrangler deployments list --config wrangler.jsonc
   ```
2. 若结果不明确，先查询现有部署记录，避免重复发布。
3. 访问目标地址核对：首页、文章详情、全站搜索与媒体/图片加载。
4. 向用户报告：实际环境、Worker 版本或预览 URL、已验证项与未验证项。
