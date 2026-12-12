---
name: deploy-cloudflare
description: "本博客的部署入口。用于按当前配置检查、预览或发布，选择 Cloudflare 平台，或评估 GitHub Pages、Vercel 等静态托管方案。"
---

# 发布当前博客

如果只是咨询打包方式或比较静态托管方案，直接查阅[静态托管说明](references/static-hosts.md)即可，无需安装依赖或登录。

## 确认操作范围

- **仅检查能否部署**：只在本地验证，不登录 Cloudflare、不上传文件，也不触发 Git 自动发布。
- **本地预览**：按目标内容源构建后运行 `npm run preview`。[配置页](../configure-blog/SKILL.md)里的「预览」仅示意布局与配色，实际效果以构建产物为准。两种模式共用 `dist/`，不要并行构建或覆盖正在预览的目录。
- **线上预览**：会实际上传文件，且预览链接通常默认公开。未明确要求上传时先做本地验证，上传前确认分享范围；只授权发预览时，不要执行生产部署命令或接入会触发生产构建的仓库。
- **正式发布**：确认账号、目标项目与环境；对已经明确确认过的内容不用反复追问。

## 确认版本与依赖

1. 在仓库根目录核对 `git rev-parse --show-toplevel`、`git status -sb`、远端仓库和 [package.json](../../../package.json)。本地发布会直接构建当前工作区（包含未提交的改动）。
2. Git 自动发布默认使用仓库里的通用配置。如需使用个人设置，核对构建平台是否在构建前生成被忽略的 `src/config/site.settings.json`，不要把个人设置提交到 Git。用 `git ls-tree -r --name-only "<目标提交>"` 确认目标提交包含文章内容、静态资源、[默认配置](../../../src/config/site.defaults.json)、[部署脚本](../../../scripts/cloudflare.mjs)、[Pages 客户端](../../../scripts/pages.mjs)和锁文件；推送前也要确认所有已绑定平台的触发分支。
3. 需在 Node.js ≥ 22.23.4 下运行；全新检出后先执行 `npm ci`。如需保留现有构建产物，在干净的副本目录中验证，并排除真实环境文件、凭据与缓存。

## 选择内容源和平台

在目标环境运行 `npm run --silent deploy:plan`（用户明确指定了内容源时传入对应的 `CONTENT_SOURCE`）。读取输出 JSON 中的 `source`、`platform` 和 `check`——该命令仅给出 Cloudflare 推荐路径，不检查账号权限或源站连通性；若用户指定了其他托管平台，以用户选择为准。

配置页读取开发环境，部署脚本读取生产环境。两者不一致时，核对进程变量与 [Vite 环境文件](https://vite.dev/guide/env-and-mode)的覆盖顺序，注意不要在输出中打印环境变量内容。后续检查、构建和发布都应显式传入已确认的 `CONTENT_SOURCE`。如果平台与内容源冲突，直接停止并说明原因，不要擅自切换内容源、更换平台或修改 `.env`。

| 内容源 | 参考文档 | 本地验证命令 |
| --- | --- | --- |
| `markdown` | [Cloudflare Pages](../deploy-cloudflare-pages/SKILL.md) | `CONTENT_SOURCE=markdown npm run check` 与 `CONTENT_SOURCE=markdown npm run deploy:pages:check` |
| `wordpress` | [Cloudflare Workers](../deploy-cloudflare-workers/SKILL.md) | 配置 `WP_ORIGIN` 后运行 `CONTENT_SOURCE=wordpress npm run check` 与 `CONTENT_SOURCE=wordpress npm run deploy:check` |
| `markdown` | [Vercel、GitHub Pages 等静态平台](references/static-hosts.md) | `CONTENT_SOURCE=markdown npm run check` 与 `CONTENT_SOURCE=markdown npm run build` |

## 交付结果

汇报时说明源码版本（或工作区状态）、目标平台、环境与实际验证范围。上传后附上已核实的 URL 以及部署或版本 ID。若命令超时或结果不明，先查询远端部署记录，不要重复上传；如果平台已发布但内容验收未通过，保留版本号和失败页面地址。
