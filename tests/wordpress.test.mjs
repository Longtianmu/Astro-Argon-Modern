import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';

import { runnerImport } from 'vite';

function post(id) {
  return {
    id,
    slug: 'entry-' + id,
    link: 'https://example.org/entry-' + id,
    title: { rendered: '文章 ' + id },
    excerpt: { rendered: '摘要' },
    date_gmt: '2026-01-01T12:00:00',
    modified_gmt: '2026-01-01T12:00:00',
    content: { protected: false, rendered: '<p>正文 ' + id + '</p>' },
  };
}

test('缓存命中时复用菜单与路由，重新核对正文的发布状态和修改时间', async (t) => {
  const storage = new Map();
  const cache = {
    async match(key) { return storage.get(key)?.clone(); },
    async put(key, response) { storage.set(key, response); },
  };
  const original = globalThis.caches;
  globalThis.caches = { async open() { return cache; } };
  t.after(() => { globalThis.caches = original; });

  const posts = [post(1), post(2), post(3), post(4)];
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url.origin, 'https://example.org');
    if (url.pathname === '/') {
      requests.push('menu');
      return new Response('<header><div class="site-title">博客</div></header>', {
        headers: { 'Content-Type': 'text/html' },
      });
    }
    const query = url.searchParams;
    assert.equal(query.get('status'), 'publish');
    if (url.pathname.endsWith('/pages')) {
      requests.push('pages');
      return Response.json([]);
    }
    const include = query.get('include');
    const full = query.get('_fields').split(',').includes('content');
    requests.push(include ?? (full ? 'full' : 'metadata'));
    const selected = include ? posts.filter(({ id }) => include.split(',').includes(String(id))) : posts;
    return Response.json(full ? selected : selected.map((item) => ({
      ...item, content: { protected: item.content.protected },
    })));
  });

  const { module: wp } = await runnerImport('./src/content-sources/wordpress/index.ts', {
    configFile: false,
    resolve: { alias: { '@': resolve('src') } },
    plugins: [{
      name: 'worker-test-env',
      resolveId(id) { if (id === 'cloudflare:workers') return '\0worker-test-env'; },
      load(id) {
        if (id === '\0worker-test-env') return "export const env = { WP_ORIGIN: 'https://example.org' }";
      },
    }],
  });
  await wp.loadIndex();
  assert.deepEqual(requests.splice(0).sort(), ['menu', 'metadata', 'pages']);
  const cached = await wp.loadIndex();
  assert.equal(cached.menus.brandText, '博客');
  assert.ok(cached.posts[0].publishedAt instanceof Date);
  assert.equal(requests.length, 0);

  const search = await wp.loadPosts(true);
  assert.equal(search[0].plainText, '正文 1');
  assert.deepEqual(requests.splice(0), ['full']);
  posts[0].content.protected = true;
  posts[1].modified_gmt = '2026-01-02T12:00:00';
  posts[1].content.rendered = '<p>已修改</p>';
  posts.pop();

  const fresh = await wp.loadPosts(true);
  assert.deepEqual(fresh.map((item) => item.plainText), ['已修改', '正文 3']);
  assert.deepEqual(requests.splice(0), ['metadata', '2']);
  assert.equal(await wp.renderPost(cached.posts[0], cached), null);
  assert.equal(await wp.renderPost(cached.posts[3], cached), null);
});
