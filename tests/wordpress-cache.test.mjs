import assert from 'node:assert/strict';
import test from 'node:test';

import { runnerImport } from 'vite';
import { readWordPressEnv } from '../src/config/wordpress-env.ts';
import { onRequest, WordPressUnavailable } from '../src/content-sources/wordpress/unavailable.ts';
import { mediaSecret, testAliases, wordpressOrigin as origin } from './fixtures/config.mjs';

const testBindings = { WP_ORIGIN: origin, WP_MEDIA_SECRET: mediaSecret };

test('正文复用默认关闭，窗口只接受非负整数秒', () => {
  const parse = (value) => readWordPressEnv({ ...testBindings, WP_PUBLIC_WINDOW: value });
  assert.equal(parse().publicWindow, 0);
  assert.equal(parse('30').publicWindow, 30);
  for (const value of ['-1', '1.5', 'abc', 'Infinity']) {
    assert.throws(() => parse(value), /WP_PUBLIC_WINDOW/);
  }
});

function entry(id) {
  return {
    id, status: 'publish', slug: 'entry-' + id, parent: 0, sticky: false,
    link: origin + '/entry-' + id,
    date_gmt: '2026-01-01T12:00:00',
    modified_gmt: '2026-01-01T12:00:00',
    title: { rendered: '标题 ' + id },
    excerpt: { rendered: '' },
    content: { protected: false, rendered: '<p>正文 ' + id + '</p>' },
  };
}

test('仅将 WordPress 复核失败转换为禁止缓存的 503', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const failed = await onRequest({}, async () => { throw new WordPressUnavailable('REST error'); });
  assert.equal(failed.status, 503);
  assert.equal(failed.headers.get('cache-control'), 'no-store');
  assert.doesNotMatch(await failed.text(), /REST error/);
  const missing = new Response(null, { status: 404 });
  assert.equal(await onRequest({}, async () => missing), missing);
  await assert.rejects(onRequest({}, async () => { throw new Error('render'); }), /render/);
});

function mockStorage(t) {
  const entries = new Map();
  const cache = {
    async match(key) {
      const hit = entries.get(key);
      if (hit && Date.now() < hit.expires) return hit.response.clone();
    },
    async put(key, response) {
      const seconds = Number(response.headers.get('Cache-Control')?.match(/max-age=(\d+)/)?.[1]);
      entries.set(key, { response: response.clone(), expires: Date.now() + seconds * 1000 });
    },
    async delete(key) { return entries.delete(key); },
  };
  const original = globalThis.caches;
  globalThis.caches = { async open() { return cache; } };
  t.after(() => { globalThis.caches = original; });
}

function mockWordPress(t) {
  const posts = [entry(1), entry(2), entry(3)];
  const pages = [entry(11), entry(12)];
  const requests = [];
  const failures = new Set();
  const delays = new Map();
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init?.method ?? 'GET', 'GET');
    assert.equal(init?.body, undefined);
    assert.equal(url.origin, origin);
    if (url.pathname === '/') {
      requests.push('menu');
      return new Response('<header></header>', { headers: { 'Content-Type': 'text/html' } });
    }
    assert.match(url.pathname, /^\/wp-json\/wp\/v2\/(posts|pages)$/);
    const resource = url.pathname.split('/').at(-1);
    const query = url.searchParams;
    assert.equal(query.get('status'), 'publish');
    const ids = query.get('include')?.split(',').map(Number);
    const label = ids ? resource + ':' + ids.join(',') : resource;
    requests.push(label);
    delays.get(label)?.();
    if (failures.has(resource)) return new Response(null, { status: 503 });
    const fields = query.get('_fields').split(',');
    if (resource === 'posts' && fields.includes('excerpt')) assert.equal(query.get('excerpt_length'), '0');
    const selected = (resource === 'posts' ? posts : pages).filter((item) =>
      item.status === 'publish' && (!ids || ids.includes(item.id)),
    );
    return Response.json(selected.map((item) => {
      const result = Object.fromEntries(fields.map((key) => [key, item[key]]));
      if (fields.includes('content.protected')) result.content = { protected: item.content.protected };
      return result;
    }), { headers: { 'X-WP-Total': String(selected.length), 'X-WP-TotalPages': '1' } });
  });
  return { posts, pages, requests, failures, delays };
}

function scenario(name, run, publicWindow = 30, ttl = 60) {
  test(name, async (t) => {
    let now = Date.UTC(2026, 0, 1, 12);
    t.mock.method(Date, 'now', () => now);
    const advance = (seconds) => { now += seconds * 1000; };
    mockStorage(t);
    const source = mockWordPress(t);
    const env = { ...testBindings, WP_PUBLIC_WINDOW: String(publicWindow), WP_CACHE_TTL: String(ttl) };

    // 详情渲染会动态导入 HTML 解析器，在 runnerImport 关闭模块环境前完成整个场景。
    globalThis.runWordPressCacheTest = (wp, config) => run(wp, { ...source, advance, config });
    t.after(() => { delete globalThis.runWordPressCacheTest; });
    await runnerImport('virtual:wordpress-cache-test', {
      configFile: false,
      envDir: false,
      resolve: { alias: testAliases },
      plugins: [{
        name: 'wordpress-cache-test',
        resolveId(id) {
          if (id === 'cloudflare:workers' || id === 'virtual:wordpress-cache-test') return '\0' + id;
        },
        load(id) {
          if (id === '\0cloudflare:workers') return 'export const env = ' + JSON.stringify(env);
          if (id === '\0virtual:wordpress-cache-test') {
            return 'import * as wp from "@/content-sources/wordpress/index.ts"; import config from "@/config"; await globalThis.runWordPressCacheTest(wp, config);';
          }
        },
      }],
    });
  });
}

scenario('首图按文章启用，推荐共用批量请求，独立页保留特色图和阅读数据', async (wp, { config, requests, posts, pages }) => {
  config.articleOverrides['wp/1'] = { autoCover: true };
  config.articleOverrides['wp/2'] = { autoCover: true };
  config.pages.showCover = true;
  posts[0].content.rendered = '[hide]<img src="/secret.jpg">[/hide]<img data-src="/one.jpg"><p>正文</p>';
  posts[1].content.rendered = '<img src="/two.jpg">';
  posts[2]._embedded = { 'wp:featuredmedia': [{ source_url: origin + '/featured.jpg' }] };
  pages[0]._embedded = { 'wp:featuredmedia': [{ source_url: origin + '/page.jpg' }] };
  const index = await wp.loadIndex();
  requests.length = 0;
  const detail = await wp.renderPost(index.posts[0], index, index.posts.slice(1));
  assert.deepEqual(requests, ['posts:1,2']);
  assert.match(detail.post.cover, /\/one\.jpg$/);
  assert.match(detail.related[0].cover, /\/two\.jpg$/);
  assert.match(detail.related[1].cover, /\/featured\.jpg$/);
  const list = await wp.loadPreviews(index.posts);
  assert.equal(list[0].cover, detail.post.cover);
  assert.equal(index.posts[0].cover, undefined);
  assert.equal(index.posts[1].cover, undefined);
  const page = await wp.renderPage('11', index);
  assert.match(page.cover, /\/page\.jpg$/);
  assert.equal(page.publishedAt.toISOString(), '2026-01-01T12:00:00.000Z');
  assert.ok(page.metrics.wordCount > 0);
});

for (const window of [0, 30]) {
  scenario(`WordPress 自动摘要占位符不覆盖 Argon 正文预览（正文缓存 ${window} 秒）`, async (wp, { posts }) => {
    const prefix = '字'.repeat(174) + '🌱';
    posts[0].excerpt.rendered = '<p> [&hellip;]</p>\n';
    posts[0].content.rendered = '<p>' + prefix + '还有正文</p>';
    posts[1].excerpt.rendered = '<p>[……]</p>';
    posts[1].content.rendered = '<p>开头 [hidden]隐藏部分[/hidden] 结尾</p>';
    // 旧版接口可能忽略 excerpt_length，仍返回正文前 55 字和默认标记。
    posts[2].excerpt.rendered = '<p>' + '甲'.repeat(55) + ' [&#8230;]</p>';
    posts[2].content.rendered = '<p>' + '甲'.repeat(55) + '短文剩余部分。</p>';
    const expected = [prefix + '…', '开头 结尾', '甲'.repeat(55) + '短文剩余部分。'];
    const index = await wp.loadIndex();
    const cards = await wp.loadPreviews(index.posts);
    assert.deepEqual(cards.map((post) => post.excerpt), expected);
    for (const [i, post] of index.posts.entries()) {
      assert.equal((await wp.renderPost(post, index)).excerpt, expected[i]);
    }
    assert.deepEqual((await wp.loadSearchPosts()).map((post) => post.excerpt), expected);
  }, window);

  scenario(`列表、详情和搜索沿用 WordPress 摘要（正文缓存 ${window} 秒）`, async (wp, { posts }) => {
    const long = '来自源站的摘要。'.repeat(30);
    posts[0].excerpt.rendered = `<p>${long}<code>Astro</code> &amp; WP [&hellip;]</p>`;
    posts[1].excerpt.rendered = '<p>手写摘要[hidden]不公开[/hidden]</p>';
    posts[1].content.rendered = '<p>正文 [hidden]要隐藏的结局[/hidden]</p>';
    posts[2].excerpt.rendered = '<p>&nbsp;</p>';
    const expected = [long + 'Astro & WP […]', '手写摘要', '正文 3'];
    const index = await wp.loadIndex();
    const cards = await wp.loadPreviews(index.posts);
    assert.deepEqual(cards.map((card) => card.excerpt), expected);
    for (const [i, post] of index.posts.entries()) {
      const detail = await wp.renderPost(post, index);
      assert.equal(detail.excerpt, expected[i]);
      assert.deepEqual(detail.metrics, cards[i].metrics);
    }
    for (let i = 0; i < 2; i++) {
      const search = await wp.loadSearchPosts();
      assert.deepEqual(search.map((post) => post.excerpt), expected);
      assert.equal(search[1].plainText, '正文');
    }
  }, window);
}

scenario('自动预览与 Argon 一样先截取再折叠空白，不带出隐藏内容或代码', async (wp, { posts }) => {
  posts[0].content.rendered = '<p>甲 &amp; 乙</p>\n\n<div><span>卡片</span><span>标题</span></div>' + '文'.repeat(200);
  posts[1].content.rendered = '<p>[hidden]不可见[/hidden]</p><pre>代码</pre><p>可见</p>';
  posts[2].content.rendered = '<p>[hidden]答案[/hidden]</p>';
  posts[2].excerpt.rendered = '<p>【……】</p>';
  const cards = await wp.loadPreviews((await wp.loadIndex()).posts);
  assert.deepEqual(cards.map((post) => post.excerpt), ['甲 & 乙 卡片标题' + '文'.repeat(161) + '…', '可见', '']);
});

scenario('源站摘要丢失剧透标记时，从可见正文提取摘要', async (wp, { posts }) => {
  posts[0].content.rendered = '<p>开头<span class="argon-hidden-text">隐藏<strong>答案</strong></span></p>';
  posts[0].excerpt.rendered = '<p>开头隐藏答案</p>';
  posts[1].content.rendered = '<p>前言[hidden]结局是个谜[/hidden]</p>';
  posts[1].excerpt.rendered = '<p>前言结局 [&hellip;]</p>';
  delete posts[2].excerpt;
  const index = await wp.loadIndex();
  const cards = await wp.loadPreviews(index.posts);
  const expected = ['开头', '前言', '正文 3'];
  assert.deepEqual(cards.map((post) => post.excerpt), expected);
  for (const [i, post] of index.posts.entries()) {
    assert.equal((await wp.renderPost(post, index)).excerpt, expected[i]);
  }
  const search = await wp.loadSearchPosts();
  assert.deepEqual(search.map((post) => post.excerpt), expected);
  assert.deepEqual(search.map((post) => post.plainText), expected);
});

scenario('列表批量读取当前页正文，后续详情和列表共享已取得的文章', async (wp, { requests }) => {
  const index = await wp.loadIndex();
  requests.length = 0;
  const cards = await wp.loadPreviews(index.posts.slice(0, 2));
  assert.deepEqual(cards.map((card) => card.excerpt), ['正文 1', '正文 2']);
  assert.deepEqual(requests.splice(0), ['posts:1,2']);

  const next = await wp.loadIndex();
  assert.match((await wp.renderPost(next.posts[1], next)).html, /正文 2/);
  assert.equal((await wp.loadPreviews(next.posts.slice(0, 2))).length, 2);
  assert.deepEqual(requests, []);
  await wp.loadPreviews(next.posts.slice(1));
  assert.deepEqual(requests, ['posts:3']);
});

scenario('晚写入的详情、独立页面与搜索共用首次公开核验的截止时间', async (wp, state) => {
  const { posts, pages, requests, advance } = state;
  await wp.loadIndex();
  advance(25);
  const index = await wp.loadIndex();
  assert.match((await wp.renderPost(index.posts[2], index)).html, /正文 3/);
  assert.match((await wp.renderPage(index.pages[0].id, index)).html, /正文 11/);
  assert.equal((await wp.loadSearchPosts()).length, 3);
  requests.length = 0;

  advance(4);
  const warm = await wp.loadIndex();
  assert.match((await wp.renderPost(warm.posts[2], warm)).html, /正文 3/);
  assert.match((await wp.renderPage(warm.pages[0].id, warm)).html, /正文 11/);
  assert.equal((await wp.loadSearchPosts())[2].plainText, '正文 3');
  assert.deepEqual(requests, []);

  posts[0].status = 'draft';
  posts[1].content.protected = true;
  posts.push(entry(4));
  pages[1].content.protected = true;
  for (const item of [posts[2], pages[0]]) {
    item.modified_gmt = '2026-01-01T12:00:29';
    item.content.rendered = '<p>更新 ' + item.id + '</p>';
  }
  advance(1);
  const fresh = await wp.loadIndex();
  assert.deepEqual(fresh.posts.map((post) => post.id), ['3', '4']);
  assert.deepEqual(fresh.pages.map((page) => page.id), ['11']);
  assert.match((await wp.renderPost(fresh.posts[0], fresh)).html, /更新 3/);
  assert.match((await wp.renderPage(fresh.pages[0].id, fresh)).html, /更新 11/);
  assert.deepEqual((await wp.loadSearchPosts()).map((post) => post.plainText), ['更新 3', '正文 4']);
});

scenario('短于窗口的索引时限约束迟写的正文，保留不足一秒的可用时间', async (wp, state) => {
  const { posts, requests, advance, delays } = state;
  delays.set('posts', () => advance(0.1));
  const index = await wp.loadIndex();
  await wp.loadPreviews(index.posts);
  requests.length = 0;
  advance(0.8);
  await wp.loadPreviews((await wp.loadIndex()).posts);
  assert.deepEqual(requests, []);
  advance(0.1);
  posts[0].content.protected = true;
  assert.deepEqual((await wp.loadIndex()).posts.map((item) => item.id), ['2', '3']);
}, 30, 1);

scenario('部分命中时等待缺项越过截止时间，重新核验已命中的正文', async (wp, state) => {
  const { posts, requests, advance, delays } = state;
  const index = await wp.loadIndex();
  await wp.loadPreviews([index.posts[0]]);
  requests.length = 0;
  advance(29);
  posts[0].status = 'draft';
  delays.set('posts:2,3', () => advance(2));
  const cards = await wp.loadPreviews(index.posts);
  assert.deepEqual(requests, ['posts:2,3', 'posts:1']);
  assert.deepEqual(cards.map((item) => item.id), ['2', '3']);
});

scenario('超出逐篇缓存预算的文章也要核对版本，避免检索正文匹配旧地址', async (wp, { posts, requests }) => {
  for (let id = 4; id <= 12; id++) posts.push(entry(id));
  await wp.loadIndex();
  const changed = posts[10];
  changed.slug = 'new-address';
  changed.modified_gmt = '2026-01-01T12:00:05';
  changed.content.rendered = '<p>新版正文</p>';
  const fresh = await wp.loadSearchPosts();
  assert.equal(fresh[10].plainText, '新版正文');
  assert.match(fresh[10].href, /\/new-address$/);
  requests.length = 0;
  assert.equal((await wp.loadSearchPosts())[10].plainText, '新版正文');
  assert.deepEqual(requests, []);
});

scenario('公开核验到期且源站故障时不返回旧索引和可检索正文', async (wp, { advance, failures }) => {
  await wp.loadIndex();
  advance(25);
  const index = await wp.loadIndex();
  await wp.loadPreviews(index.posts);
  assert.equal((await wp.loadSearchPosts()).length, 3);
  advance(5);
  failures.add('posts');
  await assert.rejects(wp.loadSearchPosts(), /503/);
  await assert.rejects(wp.loadIndex(), /503/);
});

for (const [window, ttl] of [[0, 60], [30, 0]]) {
  scenario(`WP_PUBLIC_WINDOW=${window}、WP_CACHE_TTL=${ttl} 时逐次核验正文和搜索`, async (wp, { posts, pages }) => {
    const first = await wp.loadIndex();
    await wp.loadPreviews(first.posts);
    assert.match((await wp.renderPost(first.posts[0], first)).html, /正文 1/);
    assert.match((await wp.renderPage(first.pages[0].id, first)).html, /正文 11/);
    assert.equal((await wp.loadSearchPosts()).length, 3);

    posts[0].status = 'draft';
    posts[1].content.protected = true;
    pages[0].content.protected = true;
    const next = await wp.loadIndex();
    assert.deepEqual((await wp.loadPreviews(next.posts)).map((item) => item.id), ['3']);
    assert.deepEqual((await wp.loadSearchPosts()).map((item) => item.id), ['3']);
    assert.equal(await wp.renderPost(first.posts[0], first), null);
    assert.equal(await wp.renderPage(first.pages[0].id, first), null);
  }, window, ttl);
}

scenario('严格搜索重新使用源站当前摘要，过滤器更新不依赖文章修改时间', async (wp, { posts, requests }) => {
  posts[0].excerpt.rendered = '旧简介';
  posts[0].content.rendered = '<p>导言[hidden]谜底[/hidden]</p>';
  assert.equal((await wp.loadIndex()).posts[0].excerpt, '旧简介');
  assert.equal((await wp.loadSearchPosts())[0].excerpt, '旧简介');
  posts[0].excerpt.rendered = '新简介';
  requests.length = 0;
  assert.equal((await wp.loadSearchPosts())[0].excerpt, '新简介');
  assert.deepEqual(requests, ['posts', 'posts:1']);
  const index = await wp.loadIndex();
  assert.equal((await wp.renderPost(index.posts[0], index)).excerpt, '新简介');
  posts[0].excerpt.rendered = '导言谜底';
  assert.equal((await wp.loadSearchPosts())[0].excerpt, '导言');
}, 0);

scenario('独立页与文章共用作者、标题和摘要，搜索只展示公开页面并识别静态首页', async (wp, { posts, pages }) => {
  const author = { author: [{ name: '甲 &amp; 乙' }] };
  posts[0]._embedded = author;
  pages[0]._embedded = author;
  pages[0].link = origin + '/';
  pages[0].title.rendered = '  ';
  pages[0].excerpt.rendered = '<p>手写 <code>API</code> 简介</p>';
  pages[0].content.rendered = '<p>首页文字<span hidden>备注</span></p>';
  pages[1].parent = pages[0].id;
  const index = await wp.loadIndex();
  assert.equal(index.posts[0].author, '甲 & 乙');
  assert.equal(index.pages[0].frontPage, true);
  const detail = await wp.renderPage('11', index);
  assert.equal(detail.title, '无标题');
  assert.equal(detail.author, index.posts[0].author);
  assert.equal(detail.excerpt, '手写 API 简介');
  assert.deepEqual((await wp.loadSearchPages()).map((page) => page.href), ['/', '/pages/12']);
  pages[1].content.protected = true;
  assert.deepEqual(await wp.loadSearchPages(), [
    { title: detail.title, excerpt: detail.excerpt, href: '/', plainText: '首页文字' },
  ]);
  pages[0].status = 'draft';
  assert.deepEqual(await wp.loadSearchPages(), []);
}, 0);
