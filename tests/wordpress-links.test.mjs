import assert from 'node:assert/strict';
import test from 'node:test';

import siteConfig from '../src/config/index.ts';
import { wordpressLinks } from '../src/content-sources/wordpress/links.ts';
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

test('正文和菜单按源站地址、查询参数、父分类和当前文章路径映射路由与锚点', () => {
  for (const [source, expected] of [
    ['/?p=1', post.href],
    ['/?utm=1&p=1', post.href + '?utm=1'],
    ['/2026/01/entry/?utm=1', post.href + '?utm=1'],
    [post.href, post.href],
    [post.href + '?ref=menu', post.href + '?ref=menu'],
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

test('正文和菜单中的搜索与日期归档链接保留额外参数，区分空格、加号与文件名', (t) => {
  const { archiveView } = siteConfig.posts;
  t.after(() => { siteConfig.posts.archiveView = archiveView; });
  siteConfig.posts.archiveView = 'timeline';
  for (const [source, expected] of [
    ['/?s=Astro', '/search?q=Astro'],
    ['/?s=沿着海岸线&post_type=post', '/search?post_type=post&q=' + encodeURIComponent('沿着海岸线')],
    ['/search/C%2B%2B+guide/page/2/', '/search?q=C%2B%2B+guide&page=2'],
    ['/?s=Astro&paged=3&post_type=post', '/search?post_type=post&q=Astro&page=3'],
    ['/search/WordPress/?ref=old', '/search?ref=old&q=WordPress'],
    ['/search/Node.js', '/search?q=Node.js'],
    ['/search/theme.css/', '/search?q=theme.css'],
    ['/search/test.json?ref=menu', '/search?ref=menu&q=test.json'],
    ['/?m=20260105', '/archives?date=2026-01-05'],
    ['/?year=2026&monthnum=1', '/archives?date=2026-01'],
    ['/2026/', '/archives?date=2026'],
    ['/2026/01/page/2/', '/archives?date=2026-01'],
    ['/2026/01/05/?ref=old', '/archives?ref=old&date=2026-01-05'],
  ]) {
    assert.equal(links.href(source), expected, source);
  }
  assert.equal(links.href('https://outside.invalid/search/foo'), 'https://outside.invalid/search/foo');
  assert.equal(links.href('https://outside.invalid/2026/01/'), 'https://outside.invalid/2026/01/');
  assert.equal(links.href('https://outside.invalid/?p=1'), 'https://outside.invalid/?p=1');
});

test('日期与短名相同也不猜测文章所属分类，源站明确提供的链接优先', () => {
  const other = '/other/2026-01-24/entry';
  for (const path of [other, other + '?ref=menu#part', encodeURI('/未分类/2026-01-24/entry/'),
    '/other/2025-01-24/entry', '/other/2026-01-24/missing', '/2026/13/', '/?p=99']) {
    assert.equal(links.href(path), path);
  }
  const explicit = wordpressLinks([{ ...post, sourceUrl: wordpressOrigin + other }],
    [{ ...pages[0], sourceUrl: wordpressOrigin + post.href }], origin);
  assert.equal(explicit.href(other + '#part'), post.href + '#wp-part');
  assert.equal(explicit.href(post.href), pages[0].href);
});

test('直接访问旧查询参数仍执行首页，未匹配的旧路径保留原始 404，均不额外回源', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', () => assert.fail('中间件不应查询 WordPress 目录'));
  for (const path of [
    '/', '/?ref=link', '/?p=1', '/?p=99', '/?page_id=12', '/?cat=20', '/?tag=wp',
    '/?s=Astro', '/?m=202601', '/?year=2026&monthnum=1', '/?paged=2',
    '/2026/01/entry', '/other/2026-01-24/entry', '/search/WordPress/', '/missing',
  ]) {
    const url = new URL(path, site);
    const home = url.pathname === '/';
    const routePattern = home ? '/' : '/[...page]';
    const expected = home ? new Response('首页') : new Response('页面不存在', { status: 404 });
    const next = t.mock.fn(async () => expected);
    const response = await onRequest({ request: new Request(url), url, routePattern, locals: {} }, next);
    assert.equal(next.mock.callCount(), 1, path);
    assert.equal(response, expected, path);
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('静态首页的文章第一页在菜单和正文中使用 /page/1，分类第一页仍用分类根路径', () => {
  const front = wordpressLinks([post], [{ ...pages[1], frontPage: true }], origin);
  assert.equal(front.href('/page/1/?ref=menu'), '/page/1?ref=menu');
  assert.equal(front.href('/?paged=1&ref=menu'), '/page/1?ref=menu');
  assert.equal(front.href('/'), '/');
  assert.equal(front.href('/category/web/page/1/'), '/categories/web');
  assert.equal(front.href('/?tag=wp&paged=1'), '/tags/wp');
});

test('未命中的静态资源直接返回 404，不读取页面目录', async () => {
  const routePattern = '/[...page]';
  for (const path of ['/theme.css', '/assets/main.js', '/_astro/abc', '/wp-media/asset', '/wp-content/photo.jpg']) {
    const url = new URL(path, site);
    const response = await onRequest({ request: new Request(url), url, routePattern }, () => assert.fail('不查询页面目录'));
    assert.equal(response.status, 404);
  }
});

test('search 分类中的文章路径不会误转成搜索，当前文章才转换锚点', () => {
  const path = '/search/2026-01-24/entry';
  const entry = { ...post, categories: [...post.categories, category(23, 'search')] };
  const current = { ...entry, id: '2', href: path, sourceUrl: wordpressOrigin + '/second/' };
  for (const posts of [[entry], [entry, current], []]) {
    const map = wordpressLinks(posts, pages, origin);
    assert.equal(map.href(path + '?ref=menu#part'), path + '?ref=menu' + (posts.includes(current) ? '#wp-part' : '#part'));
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
