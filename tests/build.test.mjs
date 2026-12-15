import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

import { buildOutputIntegration } from '../integrations/build-output.ts';
import { checkPublicFiles, checkStaticOutput, checkWorkerOutput } from '../src/node/check-output.ts';
import { readWordPressEnv } from '../src/config/wordpress-env.ts';
import { resolveContentSource } from '../src/config/content-source.ts';
import { devVarsFile } from '../src/config/site-files.ts';
import { editorPayload } from '../scripts/config/config-data.mjs';
import { appPassword, mediaSecret, wordpressOrigin } from './fixtures/config.mjs';
import { testEnvironment } from './fixtures/vite.mjs';

function temporaryDirectory(t) {
  const root = mkdtempSync(join(tmpdir(), 'argon-test-'));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  return root;
}

const publicationFiles = ['rss.xml', 'atom.xml', 'sitemap.xml', 'robots.txt'];

test('构建与部署拒绝无效的内容源覆盖，配置器仅提示且保留文件值', () => {
  const config = { contentSource: 'wordpress' };
  for (const value of [undefined, 'markdown', 'wordpress', '', 'other']) {
    const data = editorPayload(config, { CONTENT_SOURCE: value });
    assert.equal(data.config.contentSource, 'wordpress');
    if (value === '' || value === 'other') {
      assert.throws(() => resolveContentSource(config.contentSource, value), /CONTENT_SOURCE/);
      assert.equal(data.overrides.source, 'invalid');
    } else {
      assert.equal(resolveContentSource(config.contentSource, value), value ?? 'wordpress');
      assert.equal(data.overrides.source, value);
    }
  }
});

test('开发绑定只查指定项目目录，优先使用命名环境文件', (t) => {
  const root = temporaryDirectory(t);
  assert.equal(devVarsFile(root, 'test'), undefined);
  const common = join(root, '.dev.vars');
  const named = common + '.test';
  writeFileSync(common, '');
  assert.equal(devVarsFile(root, 'test'), common);
  writeFileSync(named, '');
  assert.equal(devVarsFile(root, 'test'), named);
  assert.equal(devVarsFile(root), common);
});

test('配置加载结束、Vite 环境关闭后，构建钩子才通过 Node 请求诊断器', async (t) => {
  const root = temporaryDirectory(t);
  const environment = await testEnvironment();
  const requested = new Error('请求 @astrojs/check');
  const guard = registerHooks({
    resolve(specifier, context, next) {
      if (specifier === '@astrojs/check') throw requested;
      return next(specifier, context);
    },
  });
  t.after(() => guard.deregister());
  let hooks;
  try {
    await environment.init();
    const integration = await environment.runner.import('./integrations/build-output.ts');
    hooks = integration.buildOutputIntegration().hooks;
  } finally {
    await environment.close();
  }
  const config = { root: pathToFileURL(root + sep), publicDir: pathToFileURL(join(root, 'public') + sep) };
  hooks['astro:config:done']({ config });
  await assert.rejects(hooks['astro:build:start'](), (error) => error === requested);
});

test('静态和 Worker 构建在打包前阻断类型错误，普通检查不会触发构建', async (t) => {
  const root = temporaryDirectory(t);
  for (const output of ['static', 'server']) {
    let failed = true;
    let calls = 0;
    const { hooks } = buildOutputIntegration(async (options) => {
      calls++;
      assert.equal(resolve(options.root), root);
      assert.equal(options.watch, false);
      assert.equal(options.minimumFailingSeverity, 'error');
      return failed;
    });
    const config = { output, root: pathToFileURL(root + sep), publicDir: pathToFileURL(join(root, 'public') + sep) };
    hooks['astro:config:done']({ config });
    assert.equal(calls, 0);
    await assert.rejects(hooks['astro:build:start'](), /检查未通过/);
    failed = false;
    await hooks['astro:build:start']();
    assert.equal(calls, 2);
  }
});

test('公开目录拒绝嵌套的本地配置和会覆盖动态路由的静态文件', (t) => {
  const root = temporaryDirectory(t);
  for (const file of ['.dev.vars', '.env.production.local', '.npmrc', 'search-index.json', ...publicationFiles]) {
    const dir = join(root, file + '-case', 'public');
    mkdirSync(join(dir, 'media'), { recursive: true });
    const url = pathToFileURL(dir + sep);
    writeFileSync(join(dir, '_headers'), '/_astro/*');
    checkPublicFiles(url);
    writeFileSync(join(dir, file.startsWith('.') ? 'media' : '.', file), 'test');
    assert.throws(() => checkPublicFiles(url), /public/);
  }
});

function staticSite(t) {
  const dir = temporaryDirectory(t);
  mkdirSync(join(dir, 'server'));
  writeFileSync(join(dir, 'index.html'), '<h1>Blog</h1>');
  for (const name of publicationFiles) writeFileSync(join(dir, name), 'example');
  writeFileSync(join(dir, 'server/index.html'), '<h1>Server</h1>');
  writeFileSync(join(dir, 'search-index.json'), '[]');
  return dir;
}

test('静态产物允许空文章列表和名为 server 的页面，首页、订阅、站点地图与搜索索引必须齐全', (t) => {
  const dir = staticSite(t);
  checkStaticOutput(dir);
  for (const name of ['index.html', 'search-index.json', ...publicationFiles]) {
    const broken = staticSite(t);
    rmSync(join(broken, name));
    assert.throws(() => checkStaticOutput(broken), /缺少有效/);
  }
  writeFileSync(join(dir, 'search-index.json'), '{}');
  assert.throws(() => checkStaticOutput(dir), /必须是数组/);
});

test('静态产物拒绝 Worker 入口、配置、密钥和符号链接', (t) => {
  const dir = staticSite(t);
  for (const name of ['_worker.js', '_routes.json', 'server/entry.mjs', 'server/wrangler.json', 'server/.env', 'private.pem']) {
    writeFileSync(join(dir, name), 'test');
    assert.throws(() => checkStaticOutput(dir), /静态产物/);
    rmSync(join(dir, name));
  }
  symlinkSync('../index.html', join(dir, 'server/link'));
  assert.throws(() => checkStaticOutput(dir), /符号链接/);
});

test('WordPress 检查入口文件和 ASSETS 目录，并拒绝两端的本地配置与链接', (t) => {
  const root = temporaryDirectory(t);
  const client = join(root, 'client');
  const server = join(root, 'server');
  mkdirSync(client);
  mkdirSync(server);
  const config = (directory, binding = 'ASSETS', main = 'entry.mjs') => writeFileSync(join(server, 'wrangler.json'), JSON.stringify({
    main, assets: { binding, directory },
  }));
  config('..');
  assert.throws(() => checkWorkerOutput(client, server), /静态资源目录/);
  config('../client', 'OTHER');
  assert.throws(() => checkWorkerOutput(client, server), /ASSETS/);
  config('../client');
  assert.throws(() => checkWorkerOutput(client, server), /entry.mjs/);
  writeFileSync(join(server, 'entry.mjs'), 'export default {}');
  config('../client', 'ASSETS', '../client/entry.mjs');
  assert.throws(() => checkWorkerOutput(client, server), /入口/);
  config('../client');
  checkWorkerOutput(client, server);
  for (const base of [client, server]) {
    mkdirSync(join(base, 'nested'));
    const file = join(base, 'nested/.dev.vars');
    writeFileSync(file, 'TEST=local');
    assert.throws(() => checkWorkerOutput(client, server), /本地配置/);
    rmSync(file);
    const link = join(base, 'nested/link');
    symlinkSync(join(server, 'entry.mjs'), link);
    assert.throws(() => checkWorkerOutput(client, server), /符号链接/);
    rmSync(link);
  }
});

const settings = { cacheTtl: 60, media: 'auto' };

test('同一组 WordPress 绑定按传入的缓存和媒体策略独立解析', () => {
  const env = { WP_ORIGIN: wordpressOrigin, WP_MEDIA_SECRET: mediaSecret };
  const direct = readWordPressEnv(env, { cacheTtl: 0, media: 'direct' });
  const proxy = readWordPressEnv(env, { cacheTtl: 120, media: 'proxy' });
  assert.equal(direct.cacheTtl, 0);
  assert.equal(direct.mediaSecret, undefined);
  assert.equal(proxy.cacheTtl, 120);
  assert.equal(proxy.mediaSecret, mediaSecret);
  assert.equal(readWordPressEnv({ ...env, WP_CACHE_TTL: '17' }, settings).cacheTtl, 17);
  assert.throws(() => readWordPressEnv({ WP_ORIGIN: wordpressOrigin }, { ...settings, media: 'proxy' }), /WP_MEDIA_SECRET/);
  assert.deepEqual(readWordPressEnv(env, { cacheTtl: 0, media: 'direct' }), direct);
});

test('WordPress REST 认证缺项或仅含空白时匿名读取，不影响 Cloudflare Access', () => {
  const access = { id: 'test-access', secret: mediaSecret };
  for (const env of [
    {}, { WP_USER: 'reader' }, { WP_APP_PASSWORD: appPassword }, { WP_PASSWORD: appPassword },
    { WP_USER: '  ', WP_APP_PASSWORD: appPassword }, { WP_USER: 'reader', WP_PASSWORD: ' ' },
    { WP_USERNAME: 'reader', WP_PASSWORD: appPassword },
    { WP_USER: 'reader', WP_APP_PASSWORD: appPassword, WP_ACTIVE_SECRETS: 'CF_ACCESS_CLIENT_ID,CF_ACCESS_CLIENT_SECRET,WP_USER' },
  ]) {
    const result = readWordPressEnv({
      WP_ORIGIN: wordpressOrigin, CF_ACCESS_CLIENT_ID: access.id, CF_ACCESS_CLIENT_SECRET: access.secret, ...env,
    }, settings);
    assert.equal(result.restAuth, undefined);
    assert.deepEqual(result.access, access);
  }
});

test('WP_USER 支持应用密码短名，兼容现有 Worker 绑定且只使用本次启用的凭据', () => {
  const auth = (env) => readWordPressEnv({ WP_ORIGIN: wordpressOrigin, ...env }, settings).restAuth;
  const pair = { username: 'reader', password: appPassword };
  const current = { WP_USER: ' reader ', WP_APP_PASSWORD: appPassword };
  const legacy = { WP_USERNAME: 'reader', WP_APP_PASSWORD: appPassword };
  assert.deepEqual(auth(current), pair);
  assert.deepEqual(auth(legacy), pair);
  assert.deepEqual(auth({ WP_USER: 'reader', WP_PASSWORD: appPassword }), pair);
  assert.deepEqual(auth({ ...current, WP_USERNAME: 'old', WP_PASSWORD: 'unused' }), pair);
  assert.deepEqual(auth({ ...legacy, WP_USER: 'old', WP_ACTIVE_SECRETS: 'WP_USERNAME,WP_APP_PASSWORD' }), pair);
  assert.equal(auth({ ...legacy, WP_USER: '' }), undefined);
  assert.equal(auth({ ...current, WP_PASSWORD: appPassword, WP_APP_PASSWORD: ' ' }), undefined);
  assert.equal(auth({ ...legacy, WP_ACTIVE_SECRETS: 'none' }), undefined);
});

test('公开源站可匿名访问，未绑定 VPC Service 时 HTTP 仅供本机开发使用', () => {
  const deploy = (env, options) => readWordPressEnv({
    WP_ORIGIN: wordpressOrigin, WP_MEDIA_SECRET: mediaSecret, ...env,
  }, { ...settings, ...options });
  assert.equal(deploy({}).access, undefined);
  assert.equal(deploy({ WP_CACHE_TTL: '0' }).cacheTtl, 0);
  assert.throws(() => deploy({ WP_ORIGIN: '' }), /WP_ORIGIN/);
  assert.throws(() => deploy({ WP_ORIGIN: 'http://example.org' }), /HTTPS/);
  assert.throws(() => deploy({ WP_CACHE_TTL: '-1' }), /WP_CACHE_TTL/);
  assert.equal(deploy({ WP_ORIGIN: 'http://localhost' }, { development: true }).origin.hostname, 'localhost');
});

test('VPC Service 可使用 WordPress 的 HTTP 主机名，缺少绑定或签名密钥时拒绝回源', () => {
  const env = { WP_ORIGIN: 'http://wordpress.invalid', WP_MEDIA_SECRET: mediaSecret };
  const service = { fetch() { throw new Error('配置阶段不能请求源站'); } };
  const runtime = { ...env, VPC_SERVICE: service };
  assert.equal(readWordPressEnv(runtime, settings).vpc, service);
  assert.equal(readWordPressEnv(env, { ...settings, binding: 'VPC_SERVICE' }).origin.origin, env.WP_ORIGIN);
  assert.equal(readWordPressEnv({ ...runtime, WP_ORIGIN: 'http://10.0.0.5:8080' }, settings).origin.port, '8080');
  assert.throws(() => readWordPressEnv(env, settings), /HTTPS/);
  assert.throws(() => readWordPressEnv({ ...env, VPC_SERVICE: 'true' }, settings), /fetch/);
  assert.throws(() => readWordPressEnv({ ...env, WP_VPC: service }, settings), /HTTPS/);
  assert.throws(() => readWordPressEnv({ ...runtime, WP_VPC: service }, settings), /只能配置一个/);
  assert.throws(() => readWordPressEnv({ ...runtime, WP_MEDIA_SECRET: '' }, settings), /WP_MEDIA_SECRET/);
  assert.equal(readWordPressEnv({ ...env, WP_ORIGIN: wordpressOrigin, WP_VPC: service }, settings).vpc, service);
});
