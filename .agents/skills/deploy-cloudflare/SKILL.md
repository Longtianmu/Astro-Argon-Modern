---
name: deploy-cloudflare
description: "本博客的部署入口。用于按当前配置检查、预览或发布，选择 Cloudflare 平台，或评估 GitHub Pages、Vercel 等静态托管方案。"
---

# 发布当前博客

如果只是咨询打包方式或对比静态托管方案，直接看[静态托管](references/static-hosts.md)即可，不用装依赖或登录。

## 先确认操作范围

- **只检查能否部署**：仅在本地验证，不登录 Cloudflare、不上传文件，也不触发 Git 自动发布。
- **本地预览**：先按目标内容源构建，再用 `npm run preview` 查看。[本机配置页](../configure-blog/SKILL.md)的「预览」只示意布局和配色，真正的预览以最近一次构建为准。两种模式共用 `dist/`，不要并行构建或覆盖正在预览的目录。
- **线上预览**：线上预览会实际上传，且链接通常默认公开。用户未明确要求上传时先做本地验证，上传前确认分享范围；只获准发预览时，不要执行生产命令，也不要连接会触发生产构建的仓库。
- **正式发布**：确认账号、目标和环境；新建资源、复用已有项目、推送代码和切换域名分别确认即可，已经确认过的内容不用反复追问。

## 确认版本和依赖

1. 在仓库根目录确认 `git rev-parse --show-toplevel`、`git status -sb`、远端仓库和 [package.json](../../../package.json)。本地发布会重新构建当前工作区，包含未提交的改动。
2. Git 自动发布默认使用仓库通用配置。如需个人设置，核对构建平台是否在构建前生成被忽略的 `src/config/site.settings.json`，不要将本机设置加入 Git。用 `git ls-tree -r --name-only "<目标提交>"` 核对内容、资源、[通用配置](../../../src/config/site.defaults.json)、[部署入口](../../../scripts/cloudflare.mjs)、[Pages 客户端](../../../scripts/pages.mjs)和锁文件（部署入口会直接导入 Pages 客户端，Workers 模式同样需要）。如果缺文件先报出来，不能用工作区构建通过代替目标提交校验；推送前也要确认所有已连接平台的触发分支。
3. 选定版本需使用 Node ≥ 22.23.4。全新检出先运行 `npm ci` 再执行计划。需要保留旧产物时，在独立副本中验证，并排除真实环境文件、凭据和缓存。

## 选择内容源和平台

在目标环境运行 `npm run --silent deploy:plan`。如果用户明确指定了内容源，就传入对应的 `CONTENT_SOURCE`。读取输出 JSON 中的 `source`、`platform` 和 `check`——该命令只给出 Cloudflare 建议路径，不检查账号、回源或上传权限；如果用户指定了其他托管平台，以用户选择为准。

配置页读取开发环境，部署脚本读取生产环境。两者不一致时，核对进程变量和 [Vite 环境文件](https://vite.dev/guide/env-and-mode)的覆盖顺序，不要把环境文件内容打印到输出中。后续每次检查、构建和发布都显式传入已确认的 `CONTENT_SOURCE`，切换到干净副本后尤其要注意。如果平台和内容源冲突，直接停止并说明原因，不要擅自换源、改平台或修改 `.env`。

| 已确认的内容源 | 参考对应文档 | 本地验证 |
| --- | --- | --- |
| `markdown` | [Cloudflare Pages](../deploy-cloudflare-pages/SKILL.md) | `CONTENT_SOURCE=markdown npm run check` 和 `CONTENT_SOURCE=markdown npm run deploy:pages:check` |
| `wordpress` | [Cloudflare Workers](../deploy-cloudflare-workers/SKILL.md) | 按说明准备 `WP_ORIGIN`，运行 `CONTENT_SOURCE=wordpress npm run check` 和 `CONTENT_SOURCE=wordpress npm run deploy:check` |
| `markdown` | [Vercel、GitHub Pages 等静态平台](references/static-hosts.md) | `CONTENT_SOURCE=markdown npm run check` 和 `CONTENT_SOURCE=markdown npm run build`，核对部署路径 |

## 交付结果

说明源码版本或工作区状态、目标平台、环境和实际验收范围。上传后附上已核实的 URL 以及部署或版本 ID。如果超时或结果不明，先查部署记录，不要重复上传。平台已发布但内容验收失败时，保留版本号和失败页面地址。
