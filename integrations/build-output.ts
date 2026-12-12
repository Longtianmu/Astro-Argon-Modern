/** 阻止本地配置进入公开资源目录或 Worker 包。 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { AstroConfig, AstroIntegration } from 'astro';

const localOnly = /^(?:\.env(?:\..*)?|\.dev\.vars(?:\..*)?|\.git|\.wrangler|\.npmrc|.*\.(?:key|p12|pfx))$/i;

/** public 中的文件会原样复制，务必在复制前拒绝本地配置。 */
export function checkPublicFiles(dir: URL) {
  if (!existsSync(dir)) return;
  for (const item of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (item.isSymbolicLink() || localOnly.test(item.name)) {
      throw new Error(`public 中不能包含本地配置、密钥或符号链接：${item.name}`);
    }
  }
  for (const name of ['index.html', 'search-index.json', 'pagefind', 'wrangler.json', 'wrangler.jsonc']) {
    if (existsSync(new URL(name, dir))) throw new Error(`public/${name} 与构建产物冲突。`);
  }
}

export function checkWorkerOutput(client: string, server: string) {
  const wrangler = JSON.parse(readFileSync(join(server, 'wrangler.json'), 'utf8'));
  const { assets } = wrangler;
  if (!assets?.directory || resolve(server, assets.directory) !== resolve(client)) {
    throw new Error('Worker 的静态资源目录必须指向 Astro 客户端产物。');
  }
  if (readdirSync(server).some((name) => localOnly.test(name))) {
    throw new Error('Worker 产物中存在本地配置或预览状态。');
  }
  return wrangler;
}

export function buildOutputIntegration(): AstroIntegration {
  let config: AstroConfig;
  return {
    name: 'argon-build-output',
    hooks: {
      'astro:config:done': (context) => { config = context.config; },
      'astro:build:start': () => checkPublicFiles(config.publicDir),
      'astro:build:done': ({ dir }) => {
        if (config.output === 'server') checkWorkerOutput(fileURLToPath(dir), fileURLToPath(config.build.server));
      },
    },
  };
}
