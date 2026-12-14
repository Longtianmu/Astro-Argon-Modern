/** 首屏脚本必须在浏览器解析 body 前同步执行。只打包静态入口，站点选项由模板传入。 */
import { isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

export async function themeInitScript(development: boolean) {
  const entry = fileURLToPath(new URL('../src/scripts/theme-init.ts', import.meta.url));
  const nodeEnv = process.env.NODE_ENV;
  try {
    const result = await build({
      configFile: false, envDir: false, envPrefix: [], publicDir: false, logLevel: 'warn',
      define: { 'import.meta.env.DEV_SERVER': JSON.stringify(development) },
      build: {
        write: false, emptyOutDir: false,
        lib: { entry, name: 'argonThemeInit', formats: ['iife'] },
      },
    });
    const output = Array.isArray(result) ? result.flatMap((bundle) => bundle.output)
      : 'output' in result ? result.output : [];
    const [script] = output;
    if (output.length !== 1 || script.type !== 'chunk' || script.imports.length ||
      script.dynamicImports.length || !script.code || /<\/script/i.test(script.code)) {
      throw new Error('首屏主题必须生成一段可直接内联的独立脚本。');
    }
    // 独立打包的依赖不在 Astro 的模块图中。开发时随源码变化重新生成首屏脚本。
    return { code: script.code, watchFiles: Object.keys(script.modules).filter(isAbsolute) };
  } finally {
    // 独立构建会补设 NODE_ENV，不能影响接下来的 Astro 开发服务器。
    if (nodeEnv === undefined) delete process.env.NODE_ENV;
  }
}
