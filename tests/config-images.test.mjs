import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createConfigServer } from '../scripts/config/server.mjs';
import { placeholders } from '../src/config/placeholders.ts';
import { imagePreviewUrl } from '../scripts/config/images.js';

test('图片预览将站内地址转给本机服务，未确认的外链不发起请求', () => {
  assert.equal(imagePreviewUrl('/covers/example.jpg?v=3'), '/api/images/covers/example.jpg');
  assert.equal(imagePreviewUrl('avatar.svg'), '/api/images/avatar.svg');
  assert.equal(imagePreviewUrl('--bing--', 'banner.coverImage', placeholders.bing), '');
  assert.equal(imagePreviewUrl('--bing--', 'theme.dayBgImage', placeholders.bing), '/api/images/--bing--');
  assert.equal(imagePreviewUrl('--bing--', 'theme.nightBgImage', placeholders.bing), '/api/images/--bing--');
  assert.equal(imagePreviewUrl('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
  for (const name of ['', undefined, 'https://example.org/demo.png', '//example.org/image', 'file:///images/demo.jpg']) {
    assert.equal(imagePreviewUrl(name), '');
  }
});

test('横幅预览只在点击后按草稿内容源和语言取图，再次点击会重新查询', async (t) => {
  const server = createConfigServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const request = globalThis.fetch;
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(url);
    return Response.json({ images: [{ urlbase: '/th?id=OHR.Weather' + calls.length }] });
  });
  const preview = (source) => request(origin + '/api/bing-preview', {
    method: 'POST', headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ source, lang: 'zh-CN' }),
  });
  assert.equal((await preview('other')).status, 422);
  assert.equal(calls.length, 0);
  assert.equal((await (await preview('wordpress')).json()).url, 'https://www.bing.com/th?id=OHR.Weather1_1920x1080.jpg');
  assert.equal((await (await preview('wordpress')).json()).url, 'https://www.bing.com/th?id=OHR.Weather2_1920x1080.jpg');
  assert.equal((await preview('markdown')).status, 200);
  assert.deepEqual(calls, [
    'https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=zh-CN',
    'https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=zh-CN',
    'https://bingwallpaper.microsoft.com/api/BWC/getHPImages',
  ]);
});

test('本机图片选择器保留中文和特殊字符，过滤非图片、隐藏目录及链接', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'argon-image-picker-'));
  const publicDir = join(dir, 'public');
  const file = '横幅 #1.svg';
  mkdirSync(join(publicDir, 'media'), { recursive: true });
  mkdirSync(join(publicDir, '.hidden'));
  writeFileSync(join(publicDir, 'media', file), '<svg/>');
  writeFileSync(join(publicDir, '.hidden', 'test.svg'), '<svg/>');
  writeFileSync(join(publicDir, 'text.md'), '');
  symlinkSync(join(publicDir, 'media'), join(publicDir, 'copy'), 'junction');
  const server = createConfigServer({ publicDir });
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const list = await (await fetch(origin + '/api/images')).json();
  assert.deepEqual(list, ['/media/' + encodeURIComponent(file)]);
  const preview = await fetch(origin + imagePreviewUrl(list[0]));
  assert.equal(preview.headers.get('content-type'), 'image/svg+xml');
  assert.match(preview.headers.get('content-security-policy'), /sandbox/);
  assert.equal(await preview.text(), '<svg/>');
  for (const path of ['.hidden/test.svg', 'copy/' + encodeURIComponent(file), 'text.md', 'missing.png']) {
    assert.equal((await fetch(origin + '/api/images/' + path)).status, 404);
  }
});
