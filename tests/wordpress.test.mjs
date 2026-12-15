import assert from 'node:assert/strict';
import test from 'node:test';

import { runnerImport } from 'vite';
import rawSiteConfig from '../src/config/site.defaults.json' with { type: 'json' };
import { testAliases, wordpressOrigin } from './fixtures/config.mjs';

function post(id) {
  return {
    id,
    slug: 'entry-' + id,
    link: wordpressOrigin + '/entry-' + id,
    title: { rendered: '文章 ' + id },
    excerpt: { rendered: '摘要' },
    date_gmt: '2026-01-01T12:00:00',
    modified_gmt: '2026-01-01T12:00:00',
    content: { protected: false, rendered: '<p>正文 ' + id + '</p>' },
  };
}

async function setup(t, ttl = 60, navigation = 'source') {
  const storage = new Map();
  const cache = {
    async match(key) { return storage.get(key)?.clone(); },
    async put(key, response) { storage.set(key, response); },
    async delete(key) { return storage.delete(key); },
  };
  const original = globalThis.caches;
  globalThis.caches = { async open() { return cache; } };
  t.after(() => { globalThis.caches = original; });

  const posts = [post(1), post(2), post(3), post(4)];
  const requests = [];
  const failures = new Set();
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init?.method ?? 'GET', 'GET');
    assert.equal(init?.body, undefined);
    assert.equal(url.origin, wordpressOrigin);
    if (url.pathname === '/') {
      requests.push('menu');
      if (failures.has('menu')) return new Response(null, { status: 503 });
      return new Response('<header><div class="site-title">博客</div></header>', {
        headers: { 'Content-Type': 'text/html' },
      });
    }
    const query = url.searchParams;
    assert.equal(query.get('status'), 'publish');
    if (url.pathname.endsWith('/pages')) {
      requests.push('pages');
      if (failures.has('pages')) return new Response(null, { status: 503 });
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
    envDir: false,
    resolve: { alias: testAliases },
    plugins: [{
      name: 'worker-test-env',
      resolveId(id) { if (id === 'cloudflare:workers') return '\0worker-test-env'; },
      load(id) {
        // 每个场景指定自己的菜单来源，不依赖站长当前选择的菜单或媒体代理。
        if (id === testAliases['#argon/site-input']) {
          const wordpress = { ...rawSiteConfig.wordpress, navigation, media: 'auto' };
          return JSON.stringify({ ...rawSiteConfig, wordpress });
        }
        if (id === '\0worker-test-env') {
          return 'export const env = ' + JSON.stringify({ WP_ORIGIN: wordpressOrigin, WP_CACHE_TTL: String(ttl) });
        }
      },
    }],
  });
  return { wp, posts, requests, failures, storage };
}

test('翻页时总数变化只重读一次，不混合旧页、受保护文章或未完成的列表', async (t) => {
  const { wp } = await setup(t, 0, 'local');
  const pages = [];
  let unstable = false;
  t.mock.method(globalThis, 'fetch', async (url) => {
    const page = Number(url.searchParams.get('page'));
    pages.push(page);
    const first = pages.length === 1 || (unstable && page === 1);
    const items = page === 1 ? [post(first ? 1 : 2)] : [post(3), { ...post(4), content: { protected: true } }];
    return Response.json(items, { headers: { 'X-WP-TotalPages': '2', 'X-WP-Total': first ? '2' : '3' } });
  });
  assert.deepEqual((await wp.loadPosts(false)).map((item) => item.id), ['2', '3']);
  assert.deepEqual(pages, [1, 2, 1, 2]);
  pages.length = 0;
  unstable = true;
  await assert.rejects(wp.loadPosts(false), /分页期间内容已变化/);
  assert.deepEqual(pages, [1, 2, 1, 2]);
});

test('冷搜索在下一批请求前处理本页公开正文，分页重试不混入旧检索文字', async (t) => {
  const { wp } = await setup(t);
  const reads = [];
  let attempt = 0;
  t.mock.method(globalThis, 'fetch', async (url) => {
    const page = Number(url.searchParams.get('page'));
    if (page === 1) attempt++;
    const id = page === 1 ? attempt : 3;
    const item = post(id);
    Object.defineProperty(item.content, 'rendered', {
      get() { reads.push(id); return '<p>正文 ' + id + '</p>'; },
    });
    if (page === 2) assert.ok(reads.includes(attempt), '第一批应在翻页前完成文字提取');
    const total = page === 1 && attempt === 1 ? '2' : '3';
    const items = page === 1 ? [item] : [item, { id: 4, content: { protected: true } }];
    return {
      ok: true,
      headers: new Headers({ 'content-type': 'application/json', 'X-WP-TotalPages': '2', 'X-WP-Total': total }),
      async json() { return items; },
    };
  });
  const result = await wp.loadSearchPosts();
  assert.equal(attempt, 2);
  assert.deepEqual(result.map(({ plainText }) => plainText), ['正文 2', '正文 3']);
});

test('WordPress 文章换网址后沿用永久 ID，正文继续按数字 ID 回读', async (t) => {
  const { wp, posts, requests } = await setup(t, 0);
  const original = (await wp.loadIndex()).posts[0];
  assert.equal(original.articleId, 'wp/1');
  posts[0].slug = 'renamed';
  posts[0].link = wordpressOrigin + '/renamed';
  const next = (await wp.loadIndex()).posts[0];
  assert.notEqual(next.href, original.href);
  assert.equal(next.articleId, original.articleId);
  assert.equal((await wp.loadSearchPosts())[0].articleId, original.articleId);
  await wp.loadPreviews([next]);
  assert.equal(requests.at(-1), '1');
});

test('使用本地菜单时只读取文章和页面，不请求 WordPress 菜单', async (t) => {
  const { wp, requests } = await setup(t, 60, 'local');
  assert.equal((await wp.loadIndex()).menus, undefined);
  assert.deepEqual(requests.sort(), ['metadata', 'pages']);
});

test('缓存命中时复用菜单与路由，重新核对正文的发布状态和修改时间', async (t) => {
  const { wp, posts, requests } = await setup(t);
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
  assert.deepEqual((await wp.loadIndex()).posts.map((post) => post.id), ['2', '3']);
  assert.equal(await wp.renderPost(cached.posts[0], cached), null);
  assert.equal(await wp.renderPost(cached.posts[3], cached), null);
});

test('卡片或详情发现文章已加密或撤下时，使旧归档失效', async (t) => {
  const { wp, posts } = await setup(t);
  const first = await wp.loadIndex();
  posts[0].content.protected = true;
  assert.equal((await wp.loadPreviews(first.posts)).length, 3);
  const next = await wp.loadIndex();
  assert.deepEqual(next.posts.map((post) => post.id), ['2', '3', '4']);
  posts.pop();
  assert.equal(await wp.renderPost(next.posts[2], next), null);
  assert.deepEqual((await wp.loadIndex()).posts.map((post) => post.id), ['2', '3']);
});

for (const resource of ['menu', 'pages']) {
  test(`${resource} 失败时短暂降级，重试复用文章且不延长缓存`, async (t) => {
    const { wp, requests, failures, storage } = await setup(t);
    t.mock.method(console, 'warn', () => {});
    let now = 10000;
    t.mock.method(Date, 'now', () => now);
    failures.add(resource);
    const first = await wp.loadIndex();
    assert.equal(first.posts.length, 4);
    if (resource === 'pages') assert.equal(first.pages, undefined);
    else assert.equal(first.menus, undefined);
    assert.deepEqual(requests.splice(0).sort(), ['menu', 'metadata', 'pages']);
    await wp.loadIndex();
    assert.deepEqual(requests, []);
    failures.clear();
    now += 5000;
    const recovered = await wp.loadIndex();
    assert.deepEqual(recovered.pages, []);
    assert.equal(recovered.menus.brandText, '博客');
    assert.deepEqual(requests.splice(0).sort(), resource === 'menu' ? ['menu'] : ['menu', 'pages']);
    assert.equal([...storage.values()][0].headers.get('Cache-Control'), 'max-age=55');
    await wp.loadIndex();
    assert.deepEqual(requests, []);
  });
}

test('WP_CACHE_TTL=0 时不缓存文章或搜索结果', async (t) => {
  const { wp, posts, storage } = await setup(t, 0);
  await wp.loadIndex();
  await wp.loadPosts(true);
  posts.pop();
  assert.equal((await wp.loadIndex()).posts.length, 3);
  assert.equal((await wp.loadPosts(true)).length, 3);
  assert.equal(storage.size, 0);
});
