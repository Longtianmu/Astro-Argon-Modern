/** 打包前检查源码和静态资源，打包后校验站点及 Worker 产物。 */
import { fileURLToPath } from 'node:url';
import type { AstroConfig, AstroIntegration } from 'astro';
import { checkPublicFiles, checkStaticOutput, checkWorkerOutput } from '../src/node/check-output.ts';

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
