import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

import { checkPublicFiles, checkStaticOutput, checkWorkerOutput } from '../integrations/build-output.ts';
import { readWordPressEnv } from '../src/config/wordpress-env.ts';
import { mediaSecret, wordpressOrigin } from './fixtures/config.mjs';

function temporaryDirectory(t) {
  const root = mkdtempSync(join(tmpdir(), 'argon-test-'));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  return root;
}

test('公开目录拒绝嵌套的本地配置和会覆盖动态搜索的静态文件', (t) => {
  const root = temporaryDirectory(t);
  for (const file of ['.dev.vars', '.env.production.local', '.npmrc', 'search-index.json']) {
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
  mkdirSync(join(dir, 'pagefind'));
  mkdirSync(join(dir, 'server'));
  writeFileSync(join(dir, 'index.html'), '<h1>Blog</h1>');
  writeFileSync(join(dir, 'server/index.html'), '<h1>Server</h1>');
  writeFileSync(join(dir, 'search-index.json'), '[]');
  writeFileSync(join(dir, 'pagefind/pagefind.js'), 'export {}');
  writeFileSync(join(dir, 'pagefind/pagefind-entry.json'), '{"languages":{}}');
  return dir;
}

test('静态产物允许空文章列表和名为 server 的页面，首页和两套搜索索引必须齐全', (t) => {
  const dir = staticSite(t);
  checkStaticOutput(dir);
  for (const name of ['index.html', 'search-index.json', 'pagefind/pagefind.js', 'pagefind/pagefind-entry.json']) {
    const broken = staticSite(t);
    rmSync(join(broken, name));
    assert.throws(() => checkStaticOutput(broken), /缺少有效/);
  }
  writeFileSync(join(dir, 'pagefind/pagefind-entry.json'), '{}');
  assert.throws(() => checkStaticOutput(dir), /语言索引/);
  writeFileSync(join(dir, 'search-index.json'), '{}');
  assert.throws(() => checkStaticOutput(dir), /必须是数组/);
});

test('静态产物拒绝 Worker 入口、配置、密钥和符号链接', (t) => {
  const dir = staticSite(t);
  for (const name of ['_worker.js', '_routes.json', 'server/entry.mjs', 'server/wrangler.json', 'pagefind/.env', 'private.pem']) {
    writeFileSync(join(dir, name), 'test');
    assert.throws(() => checkStaticOutput(dir), /静态产物/);
    rmSync(join(dir, name));
  }
  symlinkSync('../index.html', join(dir, 'pagefind/link'));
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

test('公开源站可匿名访问，未绑定 VPC Service 时 HTTP 仅供本机开发使用', () => {
  const deploy = (env, options) => readWordPressEnv({
    WP_ORIGIN: wordpressOrigin, WP_MEDIA_SECRET: mediaSecret, ...env,
  }, options);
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
  assert.equal(readWordPressEnv(runtime).vpc, service);
  assert.equal(readWordPressEnv(env, { binding: 'VPC_SERVICE' }).origin.origin, env.WP_ORIGIN);
  assert.equal(readWordPressEnv({ ...runtime, WP_ORIGIN: 'http://10.0.0.5:8080' }).origin.port, '8080');
  assert.throws(() => readWordPressEnv(env), /HTTPS/);
  assert.throws(() => readWordPressEnv({ ...env, VPC_SERVICE: 'true' }), /fetch/);
  assert.throws(() => readWordPressEnv({ ...env, WP_VPC: service }), /HTTPS/);
  assert.throws(() => readWordPressEnv({ ...runtime, WP_VPC: service }), /只能配置一个/);
  assert.throws(() => readWordPressEnv({ ...runtime, WP_MEDIA_SECRET: '' }), /WP_MEDIA_SECRET/);
  assert.equal(readWordPressEnv({ ...env, WP_ORIGIN: wordpressOrigin, WP_VPC: service }).vpc, service);
});
