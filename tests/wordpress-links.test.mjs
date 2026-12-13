import assert from 'node:assert/strict';
import test from 'node:test';

import siteConfig from '../src/config/index.ts';
import { legacyRequest, wordpressLinks } from '../src/content-sources/wordpress/links.ts';
import { onRequest } from '../src/content-sources/wordpress/unavailable.ts';
import { wordpressOrigin } from './fixtures/config.mjs';

const site = 'https://blog.invalid';
const origin = new URL(wordpressOrigin);
const category = (sourceId, slug) => ({
  slug, sourceId, sourceUrl: wordpressOrigin + '/category/' + slug + '/', href: '/categories/' + slug,
});
const post = {
  id: '1', dateSegment: '2026-01-24', slug: 'entry', href: '/web/2026-01-24/entry',
  sourceUrl: wordpressOrigin + '/2026/01/entry/',
  categories: [category(21, 'web'), category(22, 'other')], categoryAncestors: [category(20, 'tech')],
  tags: [{ slug: 'wp', sourceId: 11, sourceUrl: wordpressOrigin + '/tag/wp/', href: '/tags/wp' }],
};
const pages = [
  { id: '12', href: '/pages/12', sourceUrl: wordpressOrigin + '/projects/info/' },
  { id: '13', href: '/home', sourceUrl: wordpressOrigin + '/' },
];
const links = wordpressLinks([post], pages, origin);
const load = async () => ({ posts: [post], pages });

test('WordPress 旧版地址、查询参数、父分类与旧首分类在正文和直接进入时使用同一映射', async () => {
  for (const [source, expected] of [
    ['/?p=1', post.href],
    ['/?utm=1&p=1', post.href + '?utm=1'],
    ['/2026/01/entry/?utm=1', post.href + '?utm=1'],
    ['/other/2026-01-24/entry', post.href],
    ['/未分类/2026-01-24/entry/', post.href],
    ['/?page_id=12&lang=zh', '/pages/12?lang=zh'],
    ['/projects/info/', '/pages/12'],
    ['/?cat=20', '/categories/tech'],
    ['/category/tech/page/2/?read=1', '/categories/tech/page/2?read=1'],
    ['/?category_name=web&paged=2', '/categories/web/page/2'],
    ['/?tag_id=11&paged=3', '/tags/wp/page/3'],
    ['/?tag=wp', '/tags/wp'],
    ['/?paged=2', '/page/2'],
  ]) {
    assert.equal(links.href(source + '#part'), expected + '#wp-part', source);
    assert.equal(await legacyRequest(new URL(source, site), load), expected, source);
  }
  assert.equal(links.href('/'), '/');
  assert.equal(links.href('/?page_id=13'), '/home');
  assert.equal(links.href('#part'), '#wp-part');
  const front = wordpressLinks([post], [{ ...pages[1], frontPage: true }], origin);
  assert.equal(front.href('/?page_id=13&ref=1'), '/?ref=1');
  assert.equal(front.href('/?page_id=13'), '/');
});

test('附件查询由源站或媒体代理处理，不误指向当前文章或首页', () => {
  const direct = wordpressLinks([post], pages, new URL(post.sourceUrl));
  const media = { origin, href: (url) => '/wp-media/test' + url.pathname + url.search + url.hash };
  const proxied = wordpressLinks([post], pages, new URL(post.sourceUrl), media);
  for (const source of ['?attachment_id=42', '/?attachment_id=42', wordpressOrigin + '/?attachment_id=42']) {
    assert.equal(direct.href(source), wordpressOrigin + '/?attachment_id=42');
    assert.equal(proxied.href(source), '/wp-media/test/?attachment_id=42');
  }
  assert.equal(proxied.href('/?attachment_id=bad'), '/?attachment_id=bad');
  assert.equal(proxied.href('/?p=1&attachment_id=42'), post.href + '?attachment_id=42');
  assert.equal(proxied.href('https://external.invalid/?attachment_id=42'), 'https://external.invalid/?attachment_id=42');
});

test('普通搜索、美化搜索、年/月/日归档保留额外参数，正确区分空格和加号', async (t) => {
  const { archiveView } = siteConfig.posts;
  t.after(() => { siteConfig.posts.archiveView = archiveView; });
  siteConfig.posts.archiveView = 'timeline';
  for (const [source, expected] of [
    ['/?s=Astro', '/search?q=Astro'],
    ['/?s=沿着海岸线&post_type=post', '/search?post_type=post&q=' + encodeURIComponent('沿着海岸线')],
    ['/search/C%2B%2B+guide/page/2/', '/search?q=C%2B%2B+guide&page=2'],
    ['/?s=Astro&paged=3&post_type=post', '/search?post_type=post&q=Astro&page=3'],
    ['/search/WordPress/?ref=old', '/search?ref=old&q=WordPress'],
    ['/?m=20260105', '/archives?date=2026-01-05'],
    ['/?year=2026&monthnum=1', '/archives?date=2026-01'],
    ['/2026/', '/archives?date=2026'],
    ['/2026/01/page/2/', '/archives?date=2026-01'],
    ['/2026/01/05/?ref=old', '/archives?ref=old&date=2026-01-05'],
  ]) {
    assert.equal(links.href(source), expected, source);
    assert.equal(await legacyRequest(new URL(source, site), load), expected, source);
  }
  assert.equal(links.href('https://outside.invalid/search/foo'), 'https://outside.invalid/search/foo');
  assert.equal(links.href('https://outside.invalid/2026/01/'), 'https://outside.invalid/2026/01/');
  assert.equal(links.href('https://outside.invalid/?p=1'), 'https://outside.invalid/?p=1');
});

test('旧链接不覆盖现有页面，目标必须是公开索引中唯一且同站的地址', async () => {
  for (const path of [post.href, '/other/2025-01-24/entry', '/other/2026-01-24/missing', '/2026/13/']) {
    assert.equal(await legacyRequest(new URL(path, site), load), undefined, path);
  }
  assert.equal(await legacyRequest(new URL('/?p=99', site), load), null);
  await assert.rejects(legacyRequest(new URL('/?page_id=12', site), async () => ({ posts: [post] })), /独立页面目录/);
  for (const href of ['//outside.invalid/', '/\\outside.invalid/', 'https://outside.invalid/']) {
    const forged = async () => ({ posts: [{ ...post, href }], pages: [] });
    assert.equal(await legacyRequest(new URL('/?p=1', site), forged), null);
  }
  const duplicate = async () => ({ posts: [post, { ...post, id: '2', href: '/other/2026-01-24/entry' }] });
  assert.equal(await legacyRequest(new URL('/未分类/2026-01-24/entry', site), duplicate), undefined);
  const response = new Response('现有页面');
  const url = new URL('/2026/01/entry/', site);
  assert.equal(await onRequest({ request: new Request(url), url }, async () => response), response);
});

test('普通页面和静态文件不额外读取 WordPress。根路径搜索与分页不触发首页正文加载', async () => {
  const skip = async () => assert.fail('不应查询内容');
  for (const source of ['/', '/?ref=link', '/wp-media/asset', '/wp-admin/', '/?rest_route=/', '/404',
    '/wp-content/photo.jpg', '/_astro/file.js', '/theme.css', '/missing.txt']) {
    assert.equal(await legacyRequest(new URL(source, site), skip), undefined);
  }
  for (const source of ['/?s=Astro', '/?m=202601', '/?paged=2']) {
    const url = new URL(source, site);
    const response = await onRequest({ request: new Request(url), url }, skip);
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('Location'), links.href(source));
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
  }
});

test('无缓存时复用详情路由的本次索引，旧地址跳转且未知页面仍为 404', async () => {
  for (const [path, status] of [['/2026/01/entry', 302], ['/missing', 404]]) {
    const url = new URL(path, site);
    const locals = {};
    const response = await onRequest({ request: new Request(url), url, locals }, async () => {
      locals.unmatchedRoutes = await load();
      return new Response(null, { status: 404 });
    });
    assert.equal(response.status, status);
    if (status === 302) assert.equal(response.headers.get('Location'), post.href);
  }
});

test('静态首页的文章第一页在菜单、正文和查询分页中均使用 /page/1，分类第一页仍用分类根路径', async () => {
  const front = wordpressLinks([post], [{ ...pages[1], frontPage: true }], origin);
  assert.equal(front.href('/page/1/?ref=menu'), '/page/1?ref=menu');
  assert.equal(front.href('/?paged=1&ref=menu'), '/page/1?ref=menu');
  assert.equal(front.href('/'), '/');
  assert.equal(front.href('/category/web/page/1/'), '/categories/web');
  assert.equal(front.href('/?tag=wp&paged=1'), '/tags/wp');
  const url = new URL('/?paged=1&ref=menu', site);
  const response = await onRequest({ request: new Request(url), url }, () => assert.fail('无需加载首页'));
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('Location'), '/page/1?ref=menu');
});

test('以文件名为搜索词的旧链接通过真实路由的资源检查，其他静态资源仍快速返回 404', async () => {
  const routePattern = '/[...page]';
  for (const [path, expected] of [
    ['/search/Node.js', '/search?q=Node.js'],
    ['/search/theme.css/', '/search?q=theme.css'],
    ['/search/test.json?ref=menu', '/search?ref=menu&q=test.json'],
  ]) {
    const url = new URL(path, site);
    const locals = { unmatchedRoutes: await load() };
    const response = await onRequest({ request: new Request(url), url, routePattern, locals },
      () => new Response(null, { status: 404 }));
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('Location'), expected);
    assert.equal(links.href(path), expected);
  }
  for (const path of ['/theme.css', '/assets/main.js', '/_astro/abc']) {
    const url = new URL(path, site);
    const response = await onRequest({ request: new Request(url), url, routePattern }, () => assert.fail('不查询页面目录'));
    assert.equal(response.status, 404);
  }
});

test('search 分类优先匹配当前和旧文章路径，失效、保护或歧义地址不会跳到搜索页', async () => {
  const path = '/search/2026-01-24/entry';
  const entry = { ...post, categories: [...post.categories, category(23, 'search')] };
  const current = { ...entry, id: '2', href: path, sourceUrl: wordpressOrigin + '/second/' };
  for (const [posts, status, location] of [
    [[entry], 302, post.href],
    [[entry, current], 200, null],
    [[entry, { ...current, href: '/other/2026-01-24/entry' }], 404, null],
    [[], 404, null],
  ]) {
    const map = wordpressLinks(posts, pages, origin);
    assert.equal(map.href(path + '?ref=menu'), (location ?? path) + '?ref=menu');
    const url = new URL(path, site);
    const locals = { unmatchedRoutes: { posts, pages } };
    const response = await onRequest({ request: new Request(url), url, locals }, () =>
      status === 200 ? new Response('文章') : new Response(null, { status: 404 }));
    assert.equal(response.status, status);
    assert.equal(response.headers.get('Location'), location);
  }
  const explicit = wordpressLinks([entry], [{ ...pages[0], sourceUrl: wordpressOrigin + path }], origin);
  assert.equal(explicit.href(path), pages[0].href);
});

test('卡片归档接收旧站年、月和分页链接，按日及关闭月份后仍能筛选时间线', (t) => {
  const { archiveView, archiveMonths } = siteConfig.posts;
  t.after(() => Object.assign(siteConfig.posts, { archiveView, archiveMonths }));
  siteConfig.posts.archiveView = 'cards';
  assert.equal(links.href('/2026/'), '/archives/by/date/2026');
  assert.equal(links.href('/2026/1/page/2/?source=old'), '/archives/by/date/2026-01/page/2?source=old');
  assert.equal(links.href('/?m=202601&paged=3'), '/archives/by/date/2026-01/page/3');
  assert.equal(links.href('/2026/01/05/'), '/archives?date=2026-01-05');
  siteConfig.posts.archiveMonths = false;
  assert.equal(links.href('/2026/01/'), '/archives?date=2026-01');
});
