/** 在内存中编译真实 Astro 组件。始终使用测试默认配置，不启动站点或读取个人设置。 */
import { getViteConfig } from 'astro/config';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { createServer } from 'vite';
import { testAliases } from './config.mjs';

export async function astroComponents(t, wordpress = false) {
  const config = await getViteConfig({
    envDir: false, resolve: { alias: testAliases },
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    define: {
      'import.meta.env.WORDPRESS': String(wordpress),
      'import.meta.env.DEV_SERVER': 'false',
      __ARGON_THEME_INIT__: '""',
      __ARGON_BING_INIT__: '""',
    },
  }, { configFile: false, logLevel: 'silent' })({ command: 'serve', mode: 'test' });
  const server = await createServer({ ...config, configFile: false, envDir: false });
  t.after(() => server.close());
  const runner = server.environments.ssr.runner;
  const container = await AstroContainer.create();
  const { default: site } = await runner.import('./src/config/index.ts');
  async function html(path, props) {
    const { default: component } = await runner.import('./src/' + path + '.astro');
    return container.renderToString(component, { props });
  }
  return { site, html, runner };
}
