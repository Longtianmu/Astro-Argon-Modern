---
name: deploy-cloudflare
description: "本博客的部署入口。用于按当前配置检查、预览或发布，选择 Cloudflare 平台，或评估 GitHub Pages、Vercel 等静态托管方案。"
---

# 发布当前博客

若用户仅咨询打包方式或比较静态托管方案，直接参考[静态托管说明](references/static-hosts.md)答复即可，无需安装依赖或登录平台。

## 1. 确认操作范围

- **仅检查能否部署**：只做本地校验与试跑，不登录 Cloudflare、不上传文件，也不触发 Git 自动发布。
- **本地预览**：按目标内容源构建后运行 `npm run preview`。[配置页](../configure-blog/SKILL.md)中的「预览」仅示意布局与配色，实际效果以构建产物为准。Markdown 与 WordPress 共用 `dist/`，请依次构建，预览期间不要覆盖产物。
- **线上预览**：会实际上传文件且预览链接默认公开。未明确要求上传时先完成本地验证，上传前确认访问范围；仅获准发预览时，不得执行生产部署或接入会触发生产构建的 Git 仓库。
- **正式发布**：确认目标平台、账号、项目/Worker 名称与环境；已明确确认过的信息无需重复追问。

## 2. 核对版本与依赖

1. 在仓库根目录核对 `git rev-parse --show-toplevel`、`git status -sb`、远端仓库与 [package.json](../../../package.json)。本地命令直接构建当前工作区（含未提交改动）。
2. Git 自动发布默认读取仓库里的通用配置；如需沿用个人设置，需在平台构建前生成被 Git 忽略的 `src/config/site.settings.json`，切勿把个人配置或环境文件提交到 Git。推送前用 `git ls-tree -r --name-only "<目标提交>"` 确认包含文章内容、静态资源、[默认配置](../../../src/config/site.defaults.json)、[部署脚本](../../../scripts/cloudflare.mjs)、[Pages 客户端](../../../scripts/pages.mjs)与锁文件，并核对已绑定平台的触发分支。
3. 运行环境要求 Node.js ≥ 22.23.4，全新检出后先执行 `npm ci`。如需保留现有 `dist/`，请在干净副本中验证，并排除真实 `.env*`、`.dev.vars*` 与缓存目录。

## 3. 按内容源选择平台

在仓库根目录执行 `npm run --silent deploy:plan`（用户显式指定内容源时传入 `CONTENT_SOURCE`），读取输出 JSON 中的 `source`、`platform` 与 `check`。该命令仅给出 Cloudflare 推荐路径，不检查账号权限或源站连通性；若用户指定了其他静态托管平台，以用户选择为准。

配置页读取 `development` 环境，部署脚本读取 `production` 环境。两者不一致时，按进程环境变量 → Vite 环境文件（`.env.production.local` / `.env.production` / `.env.local` / `.env`）→ 站点配置的优先级核对，切勿在输出中打印环境变量内容。后续检查、构建与发布命令均应显式传入已确认的 `CONTENT_SOURCE`。若目标平台与内容源冲突，立即停止并说明原因，不要擅自切换内容源、更换平台或修改 `.env`。

| 内容源 | 目标平台与参考文档 | 本地验证命令 |
| --- | --- | --- |
| `markdown` | [Cloudflare Pages](../deploy-cloudflare-pages/SKILL.md) | `CONTENT_SOURCE=markdown npm run check` 与 `CONTENT_SOURCE=markdown npm run deploy:pages:check` |
| `wordpress` | [Cloudflare Workers](../deploy-cloudflare-workers/SKILL.md) | 配置 `WP_ORIGIN` 后运行 `CONTENT_SOURCE=wordpress npm run check` 与 `CONTENT_SOURCE=wordpress npm run deploy:check` |
| `markdown` | [Vercel / GitHub Pages 等静态托管](references/static-hosts.md) | `CONTENT_SOURCE=markdown npm run check` 与 `CONTENT_SOURCE=markdown npm run build` |

## 4. 交付结果

汇报时写明源码版本（或工作区状态）、目标平台、环境与实际验证范围。完成上传后附上已核实的 URL 与部署/版本 ID。若命令超时或结果不明，先查询远端部署记录，切勿重复上传；若平台已发布但页面验收未通过，保留版本号与失败 URL。
