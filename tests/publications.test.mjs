import assert from 'node:assert/strict';
import test from 'node:test';

import sax from 'sax';
import { runnerImport } from 'vite';
import defaults from '../src/config/site.defaults.json' with { type: 'json' };
import { testAliases, wordpressOrigin } from './fixtures/config.mjs';

// 在 Vite 关闭模块环境之前调用真实的四个路由，动态加载的内容源也走同一份测试配置。
async function publish(wordpress, base = '/') {
  const mocks = {
    'cloudflare:workers': 'export const env = ' + JSON.stringify({ WP_ORIGIN: wordpressOrigin, WP_CACHE_TTL: '0' }),
    'astro:assets': 'export function getImage() {}',
    'astro:content': `
      import { rehypeArticleMetadata } from '@/content-sources/pipeline/article-metadata';
      import siteConfig from '@/config';
      const file = { data: { astro: {} } };
      rehypeArticleMetadata(siteConfig.posts)({ type: 'root', children: [] }, file);
      export function getEntry() {}
      export function render() {}
      export function getCollection(name, visible) {
        return [true, false].map(draft => ({
          id: draft ? 'draft' : 'hello',
          rendered: { html: '', metadata: file.data.astro },
          data: {
            draft, articleId: draft ? 'md/draft' : 'wp/42', title: 'A & B <🌱>\\u0001', slug: null,
            excerpt: '示例 ]]> <b> &', publishedAt: new Date('2026-01-01Z'),
            categories: ['笔记'], tags: ['"测试"'],
          },
        })).filter(visible);
      }`,
    'virtual:publications': `
      import { GET as rss } from '@/pages/rss.xml.ts';
      import { GET as atom } from '@/pages/atom.xml.ts';
      import { GET as sitemap } from '@/pages/sitemap.xml.ts';
      import { GET as robots } from '@/pages/robots.txt.ts';
      export const results = [await rss(), await atom(), await sitemap(), await robots()];`,
  };
  const { module } = await runnerImport('virtual:publications', {
    base, configFile: false, envDir: false, resolve: { alias: testAliases },
    define: { 'import.meta.env.WORDPRESS': String(wordpress), 'import.meta.env.DEV_SERVER': 'true' },
    plugins: [{
      name: 'publication-fixtures',
      resolveId(id) { if (Object.hasOwn(mocks, id)) return '\0' + id; },
      load(id) {
        if (id === testAliases['#argon/site-input']) {
          return JSON.stringify({ ...defaults, markdown: { postsDir: './content/posts', pagesDir: './content/posts' } });
        }
        if (id.startsWith('\0')) return mocks[id.slice(1)];
      },
    }],
  });
  const [rss, atom, sitemap, robots] = module.results;
  const types = ['application/rss+xml', 'application/atom+xml', 'application/xml', 'text/plain'];
  for (const [i, response] of module.results.entries()) {
    assert.equal(response.headers.get('content-type'), types[i] + '; charset=utf-8');
    if (i < 3 && wordpress) assert.equal(response.headers.get('cache-control'), 'no-store');
  }
  const docs = await Promise.all([rss.text(), atom.text(), sitemap.text()]);
  for (const doc of docs) sax.parser(true, { xmlns: true }).write(doc).close();
  assert.equal(await robots.text(), 'Sitemap: ' + defaults.site.url + base + 'sitemap.xml\n');
  return docs;
}

test('子路径部署时订阅自引用、文章链接和站点地图使用同一公开目录', async () => {
  const base = '/project/';
  const [rss, atom, sitemap] = await publish(false, base);
  const root = defaults.site.url + base;
  assert.ok(rss.includes(`href="${root}rss.xml"`));
  assert.ok(atom.includes(`href="${root}atom.xml"`));
  assert.ok(sitemap.includes(`<loc>${root}archives/</loc>`));
  for (const doc of [rss, atom, sitemap]) {
    assert.ok(doc.includes(root + '%E7%AC%94%E8%AE%B0/2026-01-01/hello/'));
    assert.ok(!doc.includes(root + 'project/'));
  }
});

test('Markdown 订阅和站点地图不发布预览草稿，正确转义 XML、中文路径和摘要中的 HTML', async () => {
  const [rss, atom, sitemap] = await publish(false);
  for (const doc of [rss, atom, sitemap]) {
    assert.doesNotMatch(doc, /draft|\u0001/);
    assert.ok(doc.includes(defaults.site.url + '/%E7%AC%94%E8%AE%B0/2026-01-01/hello/'));
  }
  assert.match(rss, /<guid isPermaLink="false">https:\/\/blog\.example\.com\/#wp\/42<\/guid>/);
  assert.match(rss, /<!\[CDATA\[示例 \]\]&gt; &lt;b&gt; &amp;\]\]>/);
  assert.match(atom, /<title>A &amp; B &lt;🌱&gt;<\/title>/);
  assert.match(atom, /<category term="&quot;测试&quot;"\/>/);
  assert.match(atom, /<id>https:\/\/blog\.example\.com\/#wp\/42<\/id>/);
  assert.match(sitemap, /\/hello\/<\/loc><lastmod>2026-01-01T00:00:00.000Z/);
  assert.doesNotMatch(sitemap, /\/page\/1|\/search|\/404|\.xml<\/loc>/);
});

test('WordPress 订阅按时间选最近 20 篇，站点地图列出全部公开路由且不回源取正文', async (t) => {
  const posts = Array.from({ length: 23 }, (_, i) => ({
    id: i + 1, slug: 'post-' + (i + 1), link: wordpressOrigin + '/' + (i + 1),
    sticky: i === 0, title: { rendered: '文章 ' + (i + 1) },
    date_gmt: '2026-01-' + String(i + 1).padStart(2, '0') + 'T00:00:00',
    modified_gmt: '2026-02-01T01:02:03',
    content: { protected: i === 21, rendered: '<p>正文 [hidden]隐藏[/hidden]</p>' },
  }));
  const pages = [
    { ...posts[0], slug: 'home', link: wordpressOrigin + '/' },
    { ...posts[1], slug: 'about' },
    { ...posts[21], slug: 'private-page' },
  ];
  const batches = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url.origin, wordpressOrigin);
    assert.equal(url.searchParams.get('status'), 'publish');
    const ids = url.searchParams.get('include')?.split(',').map(Number);
    if (ids) batches.push(ids);
    const items = url.pathname.endsWith('/pages') ? pages : posts;
    return Response.json(ids ? items.filter((post) => ids.includes(post.id)) : items);
  });
  const [rss, atom, sitemap] = await publish(true);
  for (const doc of [rss, atom]) {
    assert.equal(doc.match(/\/#wp\//g).length, 20);
    assert.ok(doc.indexOf('/#wp/23<') < doc.indexOf('/#wp/21<'));
    assert.match(doc, /正文/);
    assert.doesNotMatch(doc, /隐藏|\/#wp\/(1|2|22)<|wordpress\.invalid/);
  }
  assert.equal(batches.length, 2);
  assert.deepEqual(batches[0], [23, ...Array.from({ length: 19 }, (_, i) => 21 - i)]);
  assert.deepEqual(batches[0], batches[1]);
  const links = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), (match) => new URL(match[1]).pathname);
  assert.equal(links.length, new Set(links).size);
  for (const path of ['/', '/archives', '/about', '/page/1', '/page/2', '/page/3']) assert.ok(links.includes(path));
  assert.equal(links.filter((path) => path.startsWith('/categories/')).length, 3);
  assert.match(sitemap, /\/post-1<\/loc><lastmod>2026-02-01T01:02:03.000Z/);
  assert.doesNotMatch(sitemap, /\/home|\/private-page|\/post-22<|wordpress\.invalid/);
});
