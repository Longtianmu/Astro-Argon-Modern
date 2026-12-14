/** 每个场景使用独立的 Vite SSR 环境，完成动态正文加载后再关闭，不启动 HTTP 服务。 */
import { createRunnableDevEnvironment, resolveConfig } from 'vite';
import { testAliases } from './config.mjs';

export async function withWordPress({ base, env }, run) {
  const settings = await resolveConfig({
    base,
    configFile: false,
    envDir: false,
    define: { 'import.meta.env.WORDPRESS': 'true' },
    resolve: { alias: testAliases },
    plugins: [{
      name: 'wordpress-test-bindings',
      resolveId(id) {
        if (id === 'cloudflare:workers') return '\0' + id;
      },
      load(id) {
        if (id === '\0cloudflare:workers') return 'export const env = ' + JSON.stringify(env);
      },
    }],
  }, 'serve');
  const environment = createRunnableDevEnvironment('ssr', settings, { hot: false, runnerOptions: { hmr: false } });
  try {
    await environment.init();
    const load = (path) => environment.runner.import('./src/' + path + '.ts');
    const [wp, { default: config }, routes, { postOptions }, { postMeta }, { GET: search }] = await Promise.all([
      load('content-sources/wordpress/index'), load('config/index'), load('content-sources/index'),
      load('content-sources/display'), load('content-sources/post-meta'), load('pages/search-index.json'),
    ]);
    return await run(wp, config, {
      ...routes, search,
      meta: (post, detail) => postMeta(post, postOptions(post), detail),
    });
  } finally {
    await environment.close();
  }
}
