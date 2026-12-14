import assert from 'node:assert/strict';
import test from 'node:test';
import { archiveHref, pageHref } from '../src/routes.ts';
import { runnerImport } from 'vite';
import { mediaSecret, testAliases, wordpressOrigin } from './fixtures/config.mjs';
import { withWordPress } from './fixtures/wordpress-runner.mjs';

const base = '/projects/Argon/';
const config = { base, configFile: false, envDir: false, resolve: { alias: testAliases } };
const { module: urls } = await runnerImport('./src/utils/url.ts', config);

test('部署目录只在路径段边界生效，内部同名路由、编码和查询字符串可往返', () => {
  const { routeHref, withBase, withoutBase } = urls;
  assert.equal(withBase('/'), base);
  assert.equal(withoutBase('/projects/Argon'), '/');
  assert.equal(withoutBase(base), '/');
  assert.equal(withoutBase('/projects/Argon?q=abc'), '/?q=abc');
  const path = '/tags/%E6%B5%8B%E8%AF%95?a=1&b=2#title';
  assert.equal(withBase(path), base + path.slice(1));
  assert.equal(withBase(withBase(path)), withBase(path));
  assert.equal(withoutBase(withBase(path)), path);
  assert.equal(withoutBase(routeHref(base + 'guide')), base + 'guide');
  assert.equal(withBase('/projects/Argon2/'), base + 'projects/Argon2/');
  assert.equal(withoutBase('/projects/Argon2/'), '/projects/Argon2/');
  for (const url of [undefined, '', './x.png', '../about.md', '#top', '?p=1', '//cdn.invalid/x', 'https://host.invalid/', 'data:image/png;base64,AA==', 'mailto:a@b.test']) {
    assert.equal(withBase(url), url);
  }
});

test('正文只改写链接和媒体地址，保留代码、内嵌图片、锚点和文件相对路径', async () => {
  const { module: { publicHtml } } = await runnerImport('./src/server/public-html.ts', config);
  const source = '<a href="/about?q=1&amp;x=2#toc">关于</a><img data-full-url="/large" src="/a" srcset="/a 1x,/b 2x">' +
    '<video poster="/poster"><source src="/clip"></video><a href="./guide.md">使用</a>';
  const raw = '<code>&lt;img src="/example"&gt;</code><img src="./local.jpg"><a href="#toc">目录</a>' +
    '<script>const tag = \'<a href="/url">\';</script>';
  const result = publicHtml(source + raw, (path) => path === './guide.md' ? urls.routeHref('/guide') : undefined);
  assert.equal(result, `<a href="${base}about?q=1&amp;x=2#toc">关于</a><img data-full-url="${base}large" src="${base}a" srcset="${base}a 1x,${base}b 2x">` +
    `<video poster="${base}poster"><source src="${base}clip"></video><a href="${base}guide">使用</a>` + raw);
  assert.equal(publicHtml(result), result);
  assert.equal(urls.withBaseSrcset('data:image/png;base64,AA== 1x, /b 2x'), `data:image/png;base64,AA== 1x, ${base}b 2x`);
});

test('子目录下的旧查询参数交给首页处理，正文中的旧链接和签名媒体保留部署目录', async () => {
  const { module: { onRequest } } = await runnerImport('./src/content-sources/wordpress/unavailable.ts', config);
  const url = new URL(base + '?s=Astro', 'https://site.invalid');
  const homepage = new Response('首页');
  assert.equal(await onRequest({ url, request: new Request(url), routePattern: '/' }, async () => homepage), homepage);
  const { module: { mediaProxy, mediaTarget } } = await runnerImport('./src/content-sources/wordpress/proxy.ts', {
    ...config,
    plugins: [{
      name: 'worker-fixture',
      resolveId(id) { if (id === 'cloudflare:workers') return '\0worker-fixture'; },
      load(id) {
        if (id === '\0worker-fixture') return 'export const env = ' + JSON.stringify({ WP_ORIGIN: wordpressOrigin, WP_MEDIA_SECRET: mediaSecret });
      },
    }],
  });
  const origin = new URL('/wp-content/uploads/封面.jpg?size=300', wordpressOrigin);
  const proxy = new URL(mediaProxy.href(origin), url);
  assert.ok(proxy.pathname.startsWith(base + 'wp-media/'));
  const token = proxy.pathname.slice((base + 'wp-media/').length).split('/')[0];
  assert.equal(mediaTarget(proxy, token).href, origin.href);
  const { module: { parseArticle } } = await runnerImport('./src/content-sources/wordpress/html.ts', config);
  const data = { posts: [], pages: [{ id: '12', href: '/about', sourceUrl: wordpressOrigin + '/old' }] };
  const source = '<a href="/old">关于</a><a href="/?s=Astro">搜索</a><img src="' + origin.href + '">';
  const { html } = parseArticle(source, wordpressOrigin + '/post', { publishedAt: new Date('2026-01-01Z') }, data, mediaProxy);
  assert.ok(html.includes(`href="${base}about"`));
  assert.ok(html.includes(`href="${base}search?q=Astro"`));
  assert.ok(html.includes(`src="${proxy.pathname}${proxy.search}"`));
});

test('子目录签名媒体限制公开缓存，保留源站缓存协商与私有策略，过期后不再回源', async (t) => {
  const env = { WP_ORIGIN: wordpressOrigin, WP_MEDIA_SECRET: mediaSecret };
  await withWordPress({ base, env }, async (_, _config, _routes, load) => {
    const { mediaProxy } = await load('content-sources/wordpress/proxy');
    const { GET } = await load('endpoints/wordpress-media');
    let now = Date.parse('2026-12-14T12:00:00Z');
    t.mock.method(Date, 'now', () => now);
    const source = new URL('/wp-content/uploads/photo.jpg?width=800', wordpressOrigin);
    const url = new URL(mediaProxy.href(source), 'https://site.invalid');
    const [expires, signature] = url.pathname.slice((base + 'wp-media/').length).split('/')[0].split('.');
    const request = (headers) => GET({ url, request: new Request(url, { headers }), params: { expires, signature } });
    let policy = 'public, max-age=7200';
    const fetch = t.mock.method(globalThis, 'fetch', async (target, { headers }) => {
      assert.equal(target.href, source.href);
      if (headers.get('If-None-Match') === '"v1"') return new Response(null, { status: 304 });
      return new Response('photo', { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': policy, ETag: '"v1"' } });
    });
    const first = await request();
    assert.equal(first.status, 200);
    assert.equal(first.headers.get('Cache-Control'), 'public, max-age=3600');
    assert.equal(first.headers.get('ETag'), '"v1"');
    assert.equal((await request({ 'If-None-Match': '"v1"' })).status, 304);
    policy = 'private, no-store';
    assert.equal((await request()).headers.get('Cache-Control'), policy);
    now = Number(expires) * 86_400_000;
    assert.equal((await request()).status, 404);
    assert.equal(fetch.mock.callCount(), 3);
  });
});

test('媒体代理只占用完整路径段，近似名称仍可作独立页', async () => {
  const { module: { isAssetPath } } = await runnerImport('./src/content-sources/wordpress/links.ts', config);
  for (const path of ['/wp-media', '/wp-media/', '/wp-media/123.token/photo']) assert.equal(isAssetPath(path), true);
  for (const path of ['/wp-media-library', '/wp-media2', '/pages/wp-media']) assert.equal(isAssetPath(path), false);
});

test('独立页保留固定路由，归档第一页保留基础路径', () => {
  assert.equal(pageHref('about', '42', false), '/about');
  for (const name of ['archives', 'search', '404', 'search-index.json', 'rss.xml', 'atom.xml', 'sitemap.xml', 'robots.txt']) {
    assert.equal(pageHref(name, '42', false), '/pages/42');
  }
  assert.equal(pageHref('pagefind', '42', false), '/pagefind');
  assert.equal(pageHref('about', 'parent/about', true), '/pages/parent/about');
  assert.equal(archiveHref('/', 1), '/');
  assert.equal(archiveHref('/', 2), '/page/2');
  assert.equal(archiveHref('/categories/a/', 1), '/categories/a/');
  assert.equal(archiveHref('/categories/a/', 2), '/categories/a/page/2');
});
