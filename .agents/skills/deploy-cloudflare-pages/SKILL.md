---
name: deploy-cloudflare-pages
description: "将本项目的 Markdown 静态博客发布到 Cloudflare Pages。用于静态站部署检查、Pages 本地或分支预览、Git 自动发布和直接上传。WordPress SSR 使用 Cloudflare Workers。"
---

# Cloudflare Pages 静态发布

仅用于 **Markdown 静态站**。

- 若任务要求保留 WordPress 实时渲染，说明本项目 SSR 入口依赖 Cloudflare Workers，请改用 `$deploy-cloudflare-workers`，不要切换内容源或走 Pages。
- 不要使用 `npm run deploy` 或 `npm run deploy:check`（它们面向 Workers，`wrangler.jsonc` 会将静态产物发布为 Workers Assets 而非 Pages）。

---

## 1. 环境与目录检查

在包含 `astro.config.mjs` 与 `package-lock.json` 的仓库根目录执行：

1. **避免产物冲突**：Markdown 与 WordPress 共用 `dist/`，严禁并行构建。
2. **隔离残留 Worker 状态**：检查是否存在 `.wrangler/deploy/config.json` 且指向 `dist/server/wrangler.json`。若存在，请将待验证的源码与内容复制到独立临时目录（排除 `.wrangler/`、`dist/`、`.astro/`、`node_modules/` 与 `.env*`），以免污染原工作区状态。
3. **安装依赖**：干净检出或独立副本先执行 `npm ci`（要求 Node.js ≥ `22.23.4`）。

---

## 2. 本地检查与预览

显式指定 `CONTENT_SOURCE=markdown`，避免本机 `.env` 覆盖为其他模式：

```sh
CONTENT_SOURCE=markdown npm run check
CONTENT_SOURCE=markdown npm run build
```

- 构建失败时立即停止，不复用旧 `dist/` 产物。
- 预览方式：
  - 普通静态预览：`npm run preview`
  - 模拟 Pages 路由与静态行为：`npx wrangler pages dev dist --ip 127.0.0.1`
- 核对页面与资源：首页、文章详情页、`/search-index.json`、`/pagefind/pagefind.js`。
- 自动验收完成后停止本次预览进程；若用户需亲自浏览，保留进程并给出访问地址与停止方式。

> **本地检查到此结束。** `wrangler pages deploy` 不支持 `--dry-run`，且分支预览也会实际上传。仅做本地检查时无需登录 Cloudflare。

---

## 3. 发布到 Cloudflare Pages

实际上传前，先向用户核对：**授权范围、Cloudflare 账号、Pages 项目名（勿与 Worker 名混淆）与目标分支**。

### 方式 A：Git 集成（自动发布）

1. 在 Cloudflare **Workers & Pages** 中选择 **Pages**，连接目标仓库并指定生产分支与仓库根目录。
2. 构建配置（参考 [Pages 构建配置](https://developers.cloudflare.com/pages/configuration/build-configuration/)）：
   - **构建命令**：`npm run build`
   - **输出目录**：`dist`
   - **环境变量**（生产与预览环境均需设置）：`CONTENT_SOURCE=markdown`（不传 WordPress 凭据）
3. 保存并部署触发首次构建；后续推送按分支规则自动发布。若仓库同时接入了其他平台，核对触发条件以避免重复部署。

### 方式 B：直接上传（Direct Upload）

1. 核对账号与已有项目：
   ```sh
   npx wrangler whoami
   npx wrangler pages project list
   ```
   - Direct Upload 项目无法原地转为 Git 集成，首次建站前先确认接入方式。
   - 若需新建静态项目，Wrangler 4.x 可能将 Agent 的新建请求引导至 Workers；按授权在 Pages 控制台明确选择 Pages 创建，目标不符时停止。
2. 设置已核对的项目名与分支（**生产分支会直接上线，非生产分支会创建线上预览**），校验静态产物完整性后再上传：
   ```sh
   export PAGES_PROJECT="<已核对的项目名>"
   export PAGES_BRANCH="<目标分支>"

   test -f dist/index.html &&
     test -f dist/search-index.json &&
     test -f dist/pagefind/pagefind.js &&
     test -f dist/pagefind/pagefind-entry.json &&
     test ! -e dist/server &&
     test ! -e dist/_worker.js &&
     test ! -e functions &&
     test ! -e .wrangler/deploy/config.json &&
     npx wrangler pages deploy dist --project-name "${PAGES_PROJECT:?}" --branch "${PAGES_BRANCH:?}"
   ```
   - 若校验失败，先排查缺失文件或意外混入的服务端产物。

---

## 4. 发布后验收

1. 通过控制台或以下命令核对环境、分支、部署状态与 URL：
   ```sh
   npx wrangler pages deployment list --project-name "${PAGES_PROJECT:?}"
   ```
2. 若命令响应不明确，先查询现有部署记录再决定是否重试，避免重复上传。
3. 访问线上地址核对实际文章、分类/归档与搜索索引；注意无顶层 `404.html` 时，[Pages 对未知路径可能回退返回首页](https://developers.cloudflare.com/pages/configuration/serving-pages/)。
4. 向用户报告：实际部署环境、访问 URL、已验证项与未验证项。
