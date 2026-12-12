import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { cloudflareAccountId, mediaSecret, wordpressOrigin } from './fixtures/config.mjs';

const cli = fileURLToPath(new URL('../scripts/cloudflare.mjs', import.meta.url));

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'argon-deploy-test-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  writeFileSync(join(cwd, '.env.production'), `CONTENT_SOURCE=wordpress\nWP_ORIGIN=${wordpressOrigin}\n`);
  return (args, env = {}) => {
    const result = spawnSync(process.execPath, [cli, ...args], {
      cwd, env: { HOME: cwd, CI: 'true', NODE_ENV: 'test', ...env }, encoding: 'utf8',
    });
    assert.ifError(result.error);
    assert.equal(existsSync(join(cwd, 'dist')), false);
    return result;
  };
}

test('部署计划读取生产环境，允许进程覆盖，不构建也不输出源站', (t) => {
  const run = fixture(t);
  for (const [env, source, platform] of [
    [{}, 'wordpress', 'workers'],
    [{ CONTENT_SOURCE: 'markdown' }, 'markdown', 'pages'],
  ]) {
    const result = run(['plan'], env);
    assert.equal(result.status, 0, result.stderr);
    const plan = JSON.parse(result.stdout);
    assert.equal(plan.source, source);
    assert.equal(plan.platform, platform);
    assert.ok(!result.stdout.includes(new URL(wordpressOrigin).hostname));
  }
});

test('内容源冲突、占位源站正式发布、Pages 目标不全时在构建前停止', (t) => {
  const run = fixture(t);
  const markdown = { CONTENT_SOURCE: 'markdown' };
  const pages = { ...markdown, CLOUDFLARE_ACCOUNT_ID: cloudflareAccountId };
  for (const [args, env, reason] of [
    [['deploy', '--dry-run'], markdown, /Markdown/],
    [['pages', '--dry-run'], {}, /WordPress/],
    [['deploy'], { WP_MEDIA_SECRET: mediaSecret }, /WP_ORIGIN/],
    [['pages'], markdown, /CLOUDFLARE_ACCOUNT_ID/],
    [['pages', '--project-name', 'blog'], pages, /--branch/],
    [['pages', '--project-name', 'blog', '--branch', 'review', '--create'], pages, /--production-branch/],
  ]) {
    const result = run(args, env);
    assert.equal(result.status, 1);
    assert.match(result.stderr, reason);
  }
});
