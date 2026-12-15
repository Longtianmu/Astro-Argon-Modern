/** 打包前检查源码和静态资源，打包后校验站点及 Worker 产物。 */
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import type { AstroConfig, AstroIntegration } from 'astro';
import { checkPublicFiles, checkStaticOutput, checkWorkerOutput } from '../src/node/check-output.ts';

type Check = typeof import('@astrojs/check').check;

export function buildOutputIntegration(injectedCheck?: Check): AstroIntegration {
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
        // 此时加载配置的 Vite runner 可能已经关闭。用 Node 仅在构建时加载诊断器，复用已同步的集合和类型。
        const check: Check = injectedCheck ?? createRequire(import.meta.url)('@astrojs/check').check;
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
