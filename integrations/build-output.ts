/** 打包前检查源码和静态资源，打包后校验站点及 Worker 产物。 */
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { AstroConfig, AstroIntegration } from 'astro';

const localOnly = /^(?:\.env(?:\..*)?|\.dev\.vars(?:\..*)?|\.git|\.wrangler|\.npmrc|wrangler\.(?:jsonc?|toml)|.*\.(?:key|pem|p12|pfx))$/i;
const publicationFiles = ['rss.xml', 'atom.xml', 'sitemap.xml', 'robots.txt'];

function checkDirectory(dir: string, label: string, workerConfig?: string) {
  if (!lstatSync(resolve(dir), { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`${label} 必须是实际目录，不能缺失或使用符号链接。`);
  }
  for (const item of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (item.isFile() && join(item.parentPath, item.name) === workerConfig) continue;
    if (item.isSymbolicLink() || localOnly.test(item.name)) {
      throw new Error(`${label} 中不能包含本地配置、密钥或符号链接：${item.name}`);
    }
  }
}

function requireFile(dir: string, name: string) {
  const file = join(dir, name);
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (!stat?.isFile() || !stat.size) throw new Error(`构建产物缺少有效的 ${name}。`);
  return file;
}

/** public 中的文件会原样复制，务必在复制前拒绝本地配置。 */
export function checkPublicFiles(dir: URL) {
  if (!existsSync(dir)) return;
  checkDirectory(fileURLToPath(dir), 'public');
  for (const name of ['index.html', 'search-index.json', 'pagefind', ...publicationFiles]) {
    if (existsSync(new URL(name, dir))) throw new Error(`public/${name} 与构建产物冲突。`);
  }
}

/** 在 Pagefind 写入索引后检查，直接运行 astro build 也会执行。 */
export function checkStaticOutput(dir: string) {
  checkDirectory(dir, '静态产物');
  for (const name of ['_worker.js', '_routes.json', 'entry.mjs', 'server/entry.mjs']) {
    if (existsSync(join(dir, name))) throw new Error(`静态产物中不能包含服务端文件：${name}`);
  }
  requireFile(dir, 'index.html');
  for (const name of publicationFiles) requireFile(dir, name);
  requireFile(dir, 'pagefind/pagefind.js');
  const search = JSON.parse(readFileSync(requireFile(dir, 'search-index.json'), 'utf8'));
  if (!Array.isArray(search)) throw new Error('search-index.json 必须是数组。');
  const entry = JSON.parse(readFileSync(requireFile(dir, 'pagefind/pagefind-entry.json'), 'utf8'));
  if (!entry?.languages || typeof entry.languages !== 'object' || Array.isArray(entry.languages)) {
    throw new Error('pagefind-entry.json 缺少有效的语言索引。');
  }
}

export function checkWorkerOutput(client: string, server: string) {
  const config = join(server, 'wrangler.json');
  checkDirectory(client, 'Worker 客户端产物');
  checkDirectory(server, 'Worker 服务端产物', config);
  const wrangler = JSON.parse(readFileSync(config, 'utf8'));
  const { main, assets } = wrangler;
  if (assets?.binding !== 'ASSETS' || !assets.directory || resolve(server, assets.directory) !== resolve(client)) {
    throw new Error('Worker 的 ASSETS 静态资源目录必须指向 Astro 客户端产物。');
  }
  if (!main || resolve(server, main) !== requireFile(resolve(server), 'entry.mjs')) {
    throw new Error('Worker 入口必须指向服务端产物 entry.mjs。');
  }
  return wrangler;
}

// 由 Astro 配置传入诊断器，读取产物或查询部署计划时无需加载语言服务。
export function buildOutputIntegration(check: typeof import('@astrojs/check').check): AstroIntegration {
  let config: AstroConfig;
  let clientRoot: URL;
  return {
    name: 'argon-build-output',
    hooks: {
      // Cloudflare 适配器会在 config:done 为客户端文件追加 base，ASSETS 仍绑定原目录。
      'astro:config:setup': ({ config }) => { clientRoot = config.build.client; },
      'astro:config:done': (context) => { config = context.config; },
      'astro:build:start': async () => {
        checkPublicFiles(config.publicDir);
        // Astro 已同步集合并生成类型。直接运行与 astro check 相同的诊断，避免再次同步或启动子进程。
        const errors = await check({ root: fileURLToPath(config.root), watch: false, minimumFailingSeverity: 'error' });
        if (errors) throw new Error('Astro 或 TypeScript 检查未通过，已停止构建。');
      },
      'astro:build:done': ({ dir }) => {
        if (config.output === 'server') checkWorkerOutput(fileURLToPath(clientRoot), fileURLToPath(config.build.server));
        else checkStaticOutput(fileURLToPath(dir));
      },
    },
  };
}
