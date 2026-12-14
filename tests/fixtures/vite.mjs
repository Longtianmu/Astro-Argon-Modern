/** 保持 Vite 运行到场景结束，允许被测模块在初始化后按需导入依赖。 */
import { createRunnableDevEnvironment, resolveConfig } from 'vite';
import { testAliases } from './config.mjs';

export async function testEnvironment(options) {
  const config = await resolveConfig({
    configFile: false, envDir: false, resolve: { alias: testAliases }, ...options,
  }, 'serve');
  return createRunnableDevEnvironment('ssr', config, { hot: false, runnerOptions: { hmr: false } });
}

export async function loadFeature(t, name, options) {
  const environment = await testEnvironment(options);
  t.after(() => environment.close());
  await environment.init();
  return environment.runner.import('./src/scripts/features/' + name + '.ts');
}
