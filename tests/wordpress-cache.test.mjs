import assert from 'node:assert/strict';
import test from 'node:test';

import { readWordPressEnv, WordPressConfigError } from '../src/config/wordpress-env.ts';
import { ContentUnavailable } from '../src/content-sources/errors.ts';
import { onRequest } from '../src/content-sources/wordpress/unavailable.ts';
import { mediaSecret, wordpressOrigin as origin } from './fixtures/config.mjs';
import { withWordPress } from './fixtures/wordpress-runner.mjs';

const testBindings = { WP_ORIGIN: origin, WP_MEDIA_SECRET: mediaSecret };
const settings = { cacheTtl: 60, media: 'auto' };

test('部署与运行时共用的校验只把已知配置错误标为 WordPressConfigError', () => {
  for (const env of [
    {}, { WP_ORIGIN: 'not-a-url' }, { WP_ORIGIN: 'http://example.invalid' },
    { WP_ORIGIN: origin, WP_CACHE_TTL: '-1' }, { WP_ORIGIN: origin, WP_PUBLIC_WINDOW: 'abc' },
    { WP_ORIGIN: origin, VPC_SERVICE: {} }, { WP_ORIGIN: origin, VPC_SERVICE: { fetch() {} } },
  ]) {
    assert.throws(() => readWordPressEnv(env, settings), WordPressConfigError);
  }
  assert.equal(readWordPressEnv({ WP_ORIGIN: origin }, settings).mediaSecret, undefined);
});

test('只校验实际读取的凭据类型，忽略未启用和被替代的旧绑定', () => {
  const parse = (bindings) => readWordPressEnv({ WP_ORIGIN: origin, ...bindings }, settings);
  for (const key of ['WP_ACTIVE_SECRETS', 'WP_USER', 'WP_USERNAME', 'WP_APP_PASSWORD',
    'CF_ACCESS_CLIENT_ID', 'CF_ACCESS_CLIENT_SECRET', 'WP_MEDIA_SECRET']) {
    assert.throws(() => parse({ [key]: { value: 'invalid-binding' } }), (error) =>
      error instanceof WordPressConfigError && error.message.includes(key) && !error.message.includes('invalid-binding'));
  }
  assert.throws(() => parse({ WP_USER: 'reader', WP_PASSWORD: 42 }), WordPressConfigError);
  const old = { WP_USERNAME: 42, WP_PASSWORD: true, WP_MEDIA_SECRET: {} };
  const current = { WP_USER: 'reader', WP_APP_PASSWORD: 'test', WP_ACTIVE_SECRETS: 'WP_USER,WP_APP_PASSWORD' };
  assert.deepEqual(parse({ ...old, ...current }), parse(current));
  assert.deepEqual(parse({ ...old, WP_ACTIVE_SECRETS: 'none' }), parse({}));
  assert.deepEqual(parse({ WP_PASSWORD: 42 }), parse({}));
  assert.deepEqual(parse({ WP_USER: 'reader', WP_APP_PASSWORD: 'test', WP_USERNAME: 42, WP_PASSWORD: 42 }), parse(current));
});

test('正文复用默认关闭，窗口只接受非负整数秒', () => {
  const parse = (value) => readWordPressEnv({ ...testBindings, WP_PUBLIC_WINDOW: value }, settings);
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

test('WordPress 复核失败转换为禁止缓存的 503，404 和普通渲染错误原样传递', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const failed = await onRequest({}, async () => { throw new ContentUnavailable('REST error'); });
  assert.equal(failed.status, 503);
  assert.equal(failed.headers.get('cache-control'), 'no-store');
  assert.equal(failed.headers.get('retry-after'), '5');
  assert.doesNotMatch(await failed.text(), /REST error/);
  const missing = new Response(null, { status: 404 });
  assert.equal(await onRequest({}, async () => missing), missing);
  await assert.rejects(onRequest({}, async () => { throw new Error('render'); }), /render/);
});

test('缺少 Worker 绑定不影响模块导入或 robots，内容与媒体请求返回不可缓存的 503', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('配置错误不应请求源站'));
  await withWordPress({ env: {} }, async (wp, _, routes, load) => {
    const { onRequest } = await load('content-sources/wordpress/unavailable');
    const { GET: robots } = await load('pages/robots.txt');
    const { GET: media } = await load('endpoints/wordpress-media');
    function request(path, next) {
      const url = new URL(path, 'https://site.invalid');
      const context = { url, request: new Request(url), locals: {}, params: {} };
      return onRequest(context, () => next(context));
    }
    assert.equal((await request('/robots.txt', robots)).status, 200);
    await assert.rejects(wp.loadIndex(), /WP_ORIGIN/);
    for (const [path, next] of [['/', routes.getHomepageData], ['/wp-media/file', media]]) {
      const response = await request(path, next);
      assert.equal(response.status, 503);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.equal(response.headers.has('retry-after'), false);
      assert.doesNotMatch(await response.text(), /WP_ORIGIN/);
    }
    await assert.rejects(request('/', () => { throw new Error('render'); }), /render/);
    assert.equal(fetch.mock.callCount(), 0);
  });
});

test('错误的媒体密钥类型返回不可缓存的 503，直连模式不读取该绑定', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('配置错误不应请求源站'));
  await withWordPress({ env: { WP_ORIGIN: origin, WP_MEDIA_SECRET: {} } }, async (_, config, _routes, load) => {
    const { onRequest } = await load('content-sources/wordpress/unavailable');
    const { GET } = await load('endpoints/wordpress-media');
    const url = new URL('https://site.invalid/wp-media/1.test/image.jpg');
    const context = { url, request: new Request(url), params: { expires: '1', signature: 'test', path: 'image.jpg' } };
    const response = await onRequest(context, () => GET(context));
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.has('retry-after'), false);
    assert.doesNotMatch(await response.text(), /WP_MEDIA_SECRET/);
    config.wordpress.media = 'direct';
    assert.equal((await onRequest(context, () => GET(context))).status, 404);
    assert.equal(fetch.mock.callCount(), 0);
  });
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
  const original = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  globalThis.caches = { async open() { return cache; } };
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'caches', original);
    else delete globalThis.caches;
  });
}

function mockWordPress(t) {
  const posts = [entry(1), entry(2), entry(3)];
  const pages = [entry(11), entry(12)];
  const requests = [];
  const fullBodies = [];
  const failures = new Set();
  const delays = new Map();
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(init?.method ?? 'GET', 'GET');
    assert.equal(init?.body, undefined);
    assert.equal(url.origin, origin);
    if (url.pathname === '/') {
      requests.push('menu');
      if (failures.has('menu')) return new Response(null, { status: 503 });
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
    if (fields.includes('content')) fullBodies.push(label);
    const embeds = query.get('_embed')?.split(',') ?? [];
    if (resource === 'posts' && fields.includes('excerpt')) assert.equal(query.get('excerpt_length'), '0');
    const selected = (resource === 'posts' ? posts : pages).filter((item) =>
      item.status === 'publish' && (!ids || ids.includes(item.id)),
    );
    return Response.json(selected.map((item) => {
      const result = Object.fromEntries(fields.map((key) => [key, item[key]]));
      if (result._embedded) {
        result._embedded = Object.fromEntries(Object.entries(result._embedded).filter(([key]) => embeds.includes(key)));
      }
      if (fields.includes('content.protected')) result.content = { protected: item.content.protected };
      return result;
    }), { headers: { 'X-WP-Total': String(selected.length), 'X-WP-TotalPages': '1' } });
  });
  return { posts, pages, requests, fullBodies, failures, delays };
}

function scenario(name, run, publicWindow = 30, ttl = 60, base = '/') {
  test(name, async (t) => {
    let now = Date.UTC(2026, 0, 1, 12);
    t.mock.method(Date, 'now', () => now);
    const advance = (seconds) => { now += seconds * 1000; };
    mockStorage(t);
    const source = mockWordPress(t);
    const env = { ...testBindings, WP_PUBLIC_WINDOW: String(publicWindow), WP_CACHE_TTL: String(ttl) };

    await withWordPress({ base, env }, (wp, config, routes, load) => run(wp, { ...source, advance, config, routes, load, t }));
  });
}

function embeddedPost() {
  const category = { id: 4, name: '旅行', slug: 'travel', taxonomy: 'category', parent: 0, description: '' };
  const tag = { id: 9, name: '海岸', slug: 'coast', taxonomy: 'post_tag', description: '' };
  return {
    'wp:term': [[category], [tag]],
    'wp:featuredmedia': [{ source_url: origin + '/coast.jpg' }],
    author: [{ name: '甲 &amp; 乙' }],
  };
}

async function searchIndex(routes) {
  const response = await routes.search();
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  return response.json();
}

for (const navigation of ['local', 'source']) {
  scenario(`WordPress 菜单模式 ${navigation} 使用本地菜单时跳过撤稿和不存在的词条`, async (_, state) => {
    const { config, routes, failures, requests, t } = state;
    t.mock.method(console, 'warn', () => {});
    failures.add('menu');
    config.wordpress.navigation = navigation;
    config.navbar.menus = [{ label: '撤稿', post: 'wp/99' }, { label: '文章', post: 'wp/1' }];
    config.leftbar.menus = [{ label: '旧分类', category: 'missing' }, { label: '旧标签', tag: 'missing' }];
    const { sidebar, posts } = await routes.getHomepageData();
    assert.equal(requests.includes('menu'), navigation === 'source');
    assert.deepEqual(sidebar.menus.navbar.map((item) => item.href), [posts.find((item) => item.id === '1').href]);
    assert.deepEqual(sidebar.menus.leftbar, []);
  });
}

scenario('独立页面避开中间件拦截的资源路径，目录、搜索和正文链接一致', async (wp, { pages, posts, routes }) => {
  const assets = ['wp-media', '_astro', 'wp-content', 'wp-includes', 'feed.xml', 'photo.jpg'];
  const valid = ['page', 'pages', 'categories', 'tags', 'notes', '_argon'];
  pages.length = 0;
  for (const slug of [...assets, ...valid]) {
    pages.push({ ...entry(11 + pages.length), slug, link: origin + '/' + slug + '/' });
  }
  const expected = pages.map(({ slug, id }) => assets.includes(slug) ? '/pages/' + id : '/' + slug);
  const index = await wp.loadIndex();
  assert.deepEqual(index.pages.map((page) => page.href), expected);
  for (const path of expected) {
    const url = new URL(path, 'https://site.invalid');
    const response = await onRequest(
      { url, request: new Request(url), routePattern: '/[...page]' }, () => new Response('ok'),
    );
    assert.equal(response.status, 200, path);
  }
  assert.deepEqual((await routes.getSitemapData()).pages.map((page) => page.href), expected);
  assert.deepEqual((await searchIndex(routes)).filter((item) => item.type === 'page').map((item) => item.href), expected);
  assert.equal((await routes.getPageDetail('/pages/11', {})).page.title, pages[0].title.rendered);
  posts[0].content.rendered = '<a href="/wp-media/">关于</a>';
  const detail = await routes.getPostDetail(index.posts[0].href, {});
  assert.match(detail.body.html, /href="\/pages\/11"/);
}, 0);

scenario('子路径下搜索结果可以直接进入动态文章、独立页、分类和归档，内部目录保留逻辑路径', async (_, { routes, posts }) => {
  posts[0]._embedded = embeddedPost();
  posts[0].content.rendered = '<a href="/entry-11">关于</a>';
  const entries = await searchIndex(routes);
  const first = entries.find((item) => item.type === 'post' && item.cover);
  const page = entries.find((item) => item.href === '/travel/entry-11');
  assert.ok(first.href.startsWith('/travel/travel/'));
  assert.ok(first.cover.startsWith('/travel/wp-media/'));
  const { body } = await routes.getPostDetail(first.href, {});
  assert.equal(body.post.href, first.href.slice('/travel'.length));
  assert.ok(body.html.includes('href="' + page.href + '"'));
  assert.equal((await routes.getPageDetail(page.href, {})).page.title, page.title);
  const link = first.card.visible.find(({ id }) => id === 'categories').links[0];
  assert.equal(link.href, '/travel/categories/travel');
  assert.equal((await routes.getTaxonomyPage('categories', link.href, 1, {})).term.name, link.name);
  assert.equal((await routes.getArchivePage('/travel/archives/by/date/2026/', {})).posts.length, 3);
}, 0, 60, '/travel/');

for (const window of [0, 30]) {
  scenario(`搜索 JSON 继承列表信息、逐篇覆盖和简洁模式（正文缓存 ${window} 秒）`, async (_, { config, routes, posts, pages }) => {
    posts[0]._embedded = embeddedPost();
    posts[1].content.rendered = '<p>渡轮[hide_reading_time][/hide_reading_time]</p>';
    posts[2].content.rendered = '<p>源站已移除标记</p>';
    pages[0]._embedded = embeddedPost();
    Object.assign(config.pages, { showCover: true, showAuthor: true });
    Object.assign(config.posts, {
      cardStyle: 'side', simpleMeta: true, simpleMetaScope: 'detail', showAuthor: true, dateFormat: 'DMY',
      metaOrder: ['author', 'categories', 'published', 'updated', 'words', 'reading'],
    });
    config.articleOverrides['wp/2'] = { simpleMetaScope: 'both', hideReadingScope: 'time' };
    config.articleOverrides['wp/3'] = { simpleMetaScope: 'both', showWordCount: false, showReadingTime: false };
    const results = await searchIndex(routes);
    const { posts: cards } = await routes.getPostPage();
    for (const post of cards) {
      const result = results.find((item) => item.articleId === post.articleId);
      assert.deepEqual(result.card.visible, JSON.parse(JSON.stringify(routes.meta(post).visible)));
      if (result.card.visible.some(({ id }) => id === 'published')) {
        assert.equal(result.card.date, post.publishedAt.toISOString());
        assert.ok(result.card.dateTitle);
      } else {
        assert.ok(!('date' in result.card) && !('dateTitle' in result.card));
      }
      assert.equal(result.cover, post.cover);
    }
    const [first, second, third, page] = results;
    const fields = (card) => card.visible.map(({ id }) => id);
    for (const entry of results) {
      assert.ok(!('date' in entry));
      const { card } = entry;
      for (const key of ['cardStyle', 'showExcerpt', 'excerptLines']) assert.ok(!(key in card), key);
      assert.ok(card.visible.every((field) => !('icon' in field)));
    }
    assert.match(first.cover, /\/coast\.jpg$/);
    assert.deepEqual(first.card.tags, [{ name: '海岸', href: '/tags/coast' }]);
    assert.deepEqual(fields(first.card), ['author', 'categories', 'published', 'words', 'reading']);
    assert.equal(first.card.visible[0].text, '甲 & 乙');
    assert.equal(first.card.visible[2].text, '01-1-2026 20:00');
    assert.deepEqual(fields(second.card), ['words']);
    assert.deepEqual(fields(third.card), []);
    assert.equal(page.type, 'page');
    assert.deepEqual(fields(page.card), ['author']);
    assert.equal(page.cover, first.cover);
    const { body } = await routes.getPostDetail(first.href, {});
    const detail = routes.meta({ ...body.post, metrics: body.metrics }, true);
    assert.deepEqual(fields(detail), ['words', 'reading']);
    assert.deepEqual(detail.visible.map((item) => item.text), first.card.visible.slice(-2).map((item) => item.text));

    // 即使搜索文字和正文已缓存，显示设置仍由当前配置决定。
    config.articleOverrides['wp/1'] = {
      cover: 'detail', showPublished: false, showUpdated: false, showCategories: false,
      showAuthor: false, showWordCount: false, showReadingTime: false,
    };
    config.articleOverrides['wp/2'].hideReadingScope = 'row';
    config.articleOverrides['wp/3'] = { simpleMetaScope: 'both' };
    config.posts.showListTags = false;
    config.search.includePages = false;
    const warm = await searchIndex(routes);
    assert.equal(warm.length, 3);
    assert.deepEqual(warm.map(({ card }) => fields(card)), [[], [], ['words', 'reading']]);
    assert.equal(warm[0].cover, undefined);
    assert.equal(warm[0].card.tags, undefined);
    assert.deepEqual(warm[0].tags, ['海岸']);
  }, window);
}

scenario('源站作者、分类名称或标签变动后，搜索结果中的作者归档与列表同步', async (_, { config, routes, posts }) => {
  posts[0]._embedded = embeddedPost();
  config.posts.showAuthor = true;
  config.posts.excludeTags = ['coast'];
  const home = await routes.getPostPage();
  assert.deepEqual(home.posts.map(({ id }) => id), ['2', '3']);
  assert.equal(home.sidebar.stats.postCount, 3);
  const [first] = await searchIndex(routes);
  const author = (entry) => entry.card.visible.find(({ id }) => id === 'author').links[0].href;
  assert.equal((await routes.getArchivePage(author(first), {})).posts[0].articleId, 'wp/1');
  const { author: authors, 'wp:term': [[category], [tag]] } = posts[0]._embedded;
  authors[0].name = '新作者';
  const [renamed] = await searchIndex(routes);
  const archive = await routes.getArchivePage(author(renamed), {});
  assert.equal(archive?.posts[0].author, '新作者');
  assert.equal(await routes.getArchivePage(author(first), {}), undefined);
  category.name = '旅途';
  tag.name = '沙滩';
  const [updated] = await searchIndex(routes);
  const refreshed = await routes.getArchivePage(author(updated), {});
  assert.deepEqual(refreshed.posts[0].tags.map(({ name }) => name), updated.tags);
  assert.deepEqual(refreshed.posts[0].categories.map(({ name }) => name), updated.categories);
  assert.equal((await routes.getArchivePage('/archives/by/date/2026', {})).posts.length, 3);
  config.posts.archiveMonths = false;
  assert.equal(await routes.getArchivePage('/archives/by/date/2026-01', {}), undefined);
}, 0);

scenario('REST 详情按需高亮旧代码，重复脚注保留双向链接，搜索不带出剧透', async (_, { config, routes, posts }) => {
  config.posts.referenceTitle = '资料来源';
  const note = '&lt;a href=&quot;/entry-2&quot;&gt;路线图&lt;/a&gt;';
  const marker = (i) => `<sup class="reference" id="ref_5_${i}" data-content="${note}">` +
    '<a class="reference-link" href="#ref_5">[5]</a></sup>';
  posts[0].content.rendered = '<pre class="code language-js">const a = 42;</pre>' +
    '<pre class="no-hljs"><code class="language-js">原文</code></pre>' +
    '<p>沿途' + marker(1) + '停靠' + marker(2) + '</p><span class="argon-hidden-text">谜底</span>';
  const [first, second] = await searchIndex(routes);
  const { body: { html } } = await routes.getPostDetail(first.href, {});
  assert.match(html, /--shiki-/);
  assert.equal(html.match(/data-code-action=/g)?.length, 5);
  assert.equal(html.match(/class="argon-ref-back"/g)?.length, 2);
  assert.equal(html.match(/class="argon-ref-link"/g)?.length, 2);
  assert.ok(html.includes('href="' + second.href + '">路线图'));
  assert.match(html, /argon-references-title[^>]*>资料来源</);
  assert.match(html, /<argon-hidden[^>]*data-revealed="false"[^>]*>.*谜底.*<\/argon-hidden>/);
  assert.doesNotMatch(first.plainText, /谜底|资料来源/);
  assert.equal(first.plainText.match(/路线图/g)?.length, 1);
});

scenario('首图在搜索、列表和详情中跳过背景、头像、已有脚注和明确排除的图片', async (wp, { config, posts, pages }) => {
  config.posts.autoCover = true;
  config.pages.showCover = true;
  const body = '<div class="wp-block-cover" style="background-image:url(/background.jpg)"></div>' +
    '<img class="friend-link-avatar" src="/avatar.jpg"><img data-no-preview src="/excluded.png">' +
    '<div class="reference-list-container"><ol class="reference-list"><li><img src="/note.jpg"></li></ol></div>' +
    '<img data-src="/coast.jpg" width="640" height="480"><img src="/map.jpg" loading="eager">';
  posts[0].content.rendered = pages[0].content.rendered = body;
  pages[0]._embedded = { 'wp:featuredmedia': [{ source_url: 'data:,' }] };
  const index = await wp.loadIndex();
  const detail = await wp.renderPost(index.posts[0], index);
  assert.match(detail.post.cover, /\/coast\.jpg$/);
  assert.match(detail.html, /<img [^>]*coast\.jpg[^>]*loading="lazy"/);
  assert.match(detail.html, /<img [^>]*map\.jpg[^>]*loading="eager"/);
  assert.match(detail.html, /width="640" height="480"/);
  assert.equal((await wp.loadPreviews(index.posts))[0].cover, detail.post.cover);
  assert.equal((await wp.loadSearchPosts())[0].cover, detail.post.cover);
  assert.equal((await wp.loadSearchPages())[0].cover, detail.post.cover);
  assert.equal((await wp.renderPage('11', index)).cover, detail.post.cover);
  config.posts.lazyImages = false;
  assert.doesNotMatch((await wp.renderPost(index.posts[0], index)).html, /loading="lazy"/);
});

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
  const search = await wp.loadSearchPosts();
  assert.equal(search[0].cover, detail.post.cover);
  assert.equal(search[1].cover, detail.related[0].cover);
  config.articleOverrides['wp/1'] = { autoCover: false };
  assert.equal((await wp.loadSearchPosts())[0].cover, undefined);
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

scenario('详情核验时撤稿或设密，重试后返回未命中，不携带路由目录', async (wp, { posts, pages, requests, routes }) => {
  const index = await wp.loadIndex();
  posts[0].status = 'draft';
  const post = await routes.getPostDetail(index.posts[0].href, {});
  assert.deepEqual(post, { found: false });
  pages[0].content.protected = true;
  const page = await routes.getPageDetail(index.pages[0].href, {});
  assert.deepEqual(page, { found: false });
  requests.length = 0;
  const unmatched = await routes.getPageDetail('/other/no-match', {});
  assert.deepEqual(unmatched, { found: false });
  assert.deepEqual(requests, []);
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

scenario('预览首次随正文写入，命中后跳过解析，封面按本次选项决定', async (wp, state) => {
  const { posts, config, load, requests } = state;
  const { loadBodies } = await load('content-sources/wordpress/bodies');
  posts[0].content.rendered = '<p>导言[hidden]答案[/hidden]</p><img src="/first.jpg">';
  config.articleOverrides['wp/1'] = { autoCover: false };
  const index = await wp.loadIndex();
  const [post] = index.posts;
  requests.length = 0;
  const [card] = await wp.loadPreviews([post]);
  assert.equal(card.cover, undefined);
  assert.equal(card.excerpt, '导言');
  const { bodies } = await loadBodies([post], () => assert.fail('已缓存的预览不得再次解析'));
  assert.deepEqual(bodies.get(post.id), {
    html: posts[0].content.rendered,
    preview: { excerpt: '导言', metrics: card.metrics, firstImage: '/first.jpg' },
  });
  config.articleOverrides['wp/1'] = { autoCover: true };
  const [warm] = await wp.loadPreviews([post]);
  assert.match(warm.cover, /\/first\.jpg$/);
  assert.deepEqual(warm.metrics, card.metrics);
  assert.equal('firstImage' in warm, false);
  assert.match((await wp.renderPost(post, index)).html, /导言/);
  assert.deepEqual(requests, ['posts:1']);
});

scenario('详情先缓存正文，列表按需补齐预览但不延长公开窗口', async (wp, state) => {
  const { posts, load, advance, requests } = state;
  const { loadBodies } = await load('content-sources/wordpress/bodies');
  const index = await wp.loadIndex();
  const [post] = index.posts;
  await wp.renderPost(post, index);
  requests.length = 0;
  advance(29);
  assert.equal((await wp.loadPreviews([post]))[0].excerpt, '正文 1');
  await loadBodies([post], () => assert.fail('补齐预览后应复用'));
  assert.deepEqual(requests, []);
  advance(1);
  posts[0].content.protected = true;
  assert.deepEqual(await wp.loadPreviews([post]), []);
  assert.deepEqual(requests, ['posts:1']);
});

scenario('摘要规则、阅读速度和语言变化后不复用旧预览', async (wp, { config, posts, requests }) => {
  posts[0].content.rendered = '<p>测试正文</p>';
  const [post] = (await wp.loadIndex()).posts;
  const read = async () => (await wp.loadPreviews([post]))[0];
  const first = await read();
  assert.equal(first.excerpt, '测试正文');
  config.posts.excerptLength = 2;
  assert.equal((await read()).excerpt, '测试…');
  config.posts.readingSpeed.han *= 2;
  assert.equal((await read()).metrics.readingMinutes, first.metrics.readingMinutes / 2);
  requests.length = 0;
  config.site.lang = 'en';
  await read();
  await read();
  assert.deepEqual(requests, ['posts:1']);
});

scenario('目录浅拷贝复用当版正文，改动来源或跨过截止时间后重新核验', async (wp, { requests, advance, posts }) => {
  const index = await wp.loadIndex();
  const original = index.posts[0];
  const copy = { ...original };
  assert.ok(index.generation);
  assert.ok(!JSON.stringify(copy).includes(index.generation));
  requests.length = 0;
  for (const item of [original, original, copy, original]) {
    assert.equal((await wp.loadPreviews([item]))[0].excerpt, '正文 1');
  }
  assert.deepEqual(requests.splice(0), ['posts:1']);
  assert.match((await wp.renderPost(copy, index)).html, /正文 1/);
  await wp.renderPage('11', index);
  await wp.renderPage('11', { ...index, pages: index.pages.map((page) => ({ ...page })) });
  assert.deepEqual(requests.splice(0), ['pages:11']);

  assert.equal(await wp.renderPost({ ...copy, sourceUrl: origin + '/other' }, index), null);
  assert.deepEqual(requests.splice(0), ['posts:1']);
  // 即使源站未更新时间戳，新目录也不能复用上一代的正文。
  posts[0].content.rendered = '<p>更新</p>';
  const fresh = await wp.loadIndex();
  assert.notEqual(fresh.generation, index.generation);
  assert.equal((await wp.loadPreviews([{ ...fresh.posts[0] }]))[0].excerpt, '更新');
  advance(30);
  posts[0].status = 'draft';
  assert.equal(await wp.renderPost(copy, index), null);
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

scenario('每批只缓存前十篇，超出预算的预览仍能生成摘要和首图', async (wp, { posts, requests, config }) => {
  for (let id = 4; id <= 12; id++) posts.push(entry(id));
  config.posts.autoCover = true;
  posts[10].content.rendered = '<p>第十一篇</p><img src="/eleven.jpg">';
  const index = await wp.loadIndex();
  const first = await wp.loadPreviews(index.posts);
  requests.length = 0;
  const next = await wp.loadPreviews(index.posts);
  assert.deepEqual(next, first);
  assert.equal(next[10].excerpt, '第十一篇');
  assert.match(next[10].cover, /\/eleven\.jpg$/);
  assert.deepEqual(requests, ['posts:11,12']);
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

scenario('检索按公开版本复用文章与独立页文字，重新读取展示字段，只补取变动正文', async (_, state) => {
  const { pages, requests, fullBodies, routes, config } = state;
  pages[0].content.rendered = '<p>首页[hidden]答案[/hidden]</p><img src="/home.jpg">';
  const first = await searchIndex(routes);
  assert.deepEqual(fullBodies.splice(0).sort(), ['pages', 'posts']);
  assert.equal(first[3].plainText, '首页');
  requests.length = 0;
  config.pages.showCover = config.posts.autoCover = true;
  pages[0].title.rendered = '新标题';
  const warm = await searchIndex(routes);
  assert.deepEqual(requests.splice(0).sort(), ['pages', 'posts']);
  assert.deepEqual(fullBodies, []);
  assert.equal(warm[3].title, '新标题');
  assert.match(warm[3].cover, /\/home\.jpg$/);
  pages[0].modified_gmt = '2026-01-01T12:01:00';
  pages[0].content.rendered = '<p>新正文</p>';
  pages[1].content.protected = true;
  const changed = await searchIndex(routes);
  assert.deepEqual(changed.filter(({ type }) => type === 'page').map(({ plainText }) => plainText), ['新正文']);
  assert.deepEqual(fullBodies.splice(0), ['pages:11']);
  pages[0].status = 'draft';
  assert.equal((await searchIndex(routes)).length, 3);
  assert.deepEqual(fullBodies, []);
}, 0);

scenario('复核独立页与批量补取之间设密时重试公开集合，不暴露旧检索文字', async (wp, state) => {
  const { pages, requests, delays } = state;
  await wp.loadSearchPages();
  requests.length = 0;
  pages[1].excerpt.rendered = '插件更新的摘要';
  delays.set('pages:12', () => { pages[1].content.protected = true; });
  const result = await wp.loadSearchPages();
  assert.deepEqual(requests, ['pages', 'pages:12', 'pages']);
  assert.deepEqual(result.map(({ plainText }) => plainText), ['正文 11']);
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
  const results = await wp.loadSearchPages();
  assert.deepEqual(results[0].card.visible, []);
  assert.ok(!('cardStyle' in results[0].card));
  assert.deepEqual(results.map(({ card, ...entry }) => entry), [
    { title: detail.title, excerpt: detail.excerpt, href: '/', plainText: '首页文字' },
  ]);
  pages[0].status = 'draft';
  assert.deepEqual(await wp.loadSearchPages(), []);
}, 0);
