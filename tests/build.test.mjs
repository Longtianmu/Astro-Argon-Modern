import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

import { checkWorkerOutput, checkPublicFiles } from '../integrations/build-output.ts';
import { readWordPressEnv } from '../src/config/wordpress-env.ts';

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

test('WordPress 只公开 client，构建目录不能携带预览密钥', (t) => {
  const root = temporaryDirectory(t);
  const client = join(root, 'client');
  const server = join(root, 'server');
  mkdirSync(client);
  mkdirSync(server);
  const config = (directory) => writeFileSync(join(server, 'wrangler.json'), JSON.stringify({
    assets: { directory },
  }));
  config('..');
  assert.throws(() => checkWorkerOutput(client, server), /静态资源目录/);
  config('../client');
  checkWorkerOutput(client, server);
  writeFileSync(join(server, '.dev.vars'), 'TEST=local');
  assert.throws(() => checkWorkerOutput(client, server), /本地配置/);
});

test('公开源站可匿名访问，HTTP 仅供本机开发使用', () => {
  const deploy = (env) => readWordPressEnv({ WP_ORIGIN: 'https://example.org', ...env });
  assert.equal(deploy({}).access, undefined);
  assert.equal(deploy({ WP_CACHE_TTL: '0' }).cacheTtl, 0);
  assert.throws(() => deploy({ WP_ORIGIN: '' }), /WP_ORIGIN/);
  assert.throws(() => deploy({ WP_ORIGIN: 'http://example.org' }), /HTTPS/);
  assert.throws(() => deploy({ WP_CACHE_TTL: '-1' }), /WP_CACHE_TTL/);
  assert.equal(readWordPressEnv({ WP_ORIGIN: 'http://localhost' }, { development: true }).origin.hostname, 'localhost');
});
