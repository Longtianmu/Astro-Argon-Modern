import assert from 'node:assert/strict';
import test from 'node:test';

import { runnerImport } from 'vite';
import { siteConfigPlugin } from '../integrations/site-config.ts';
import { siteConfig } from '../src/config/site.config.ts';
import { testAliases, wordpressOrigin as origin } from './fixtures/config.mjs';

const config = {
  configFile: false,
  envDir: false,
  resolve: { alias: testAliases },
  plugins: [{
    name: 'wordpress-term-fixture',
    resolveId(id) { if (id === 'cloudflare:workers') return '\0workers'; },
    load(id) {
      if (id === '\0workers') return 'export const env = ' + JSON.stringify({ WP_ORIGIN: origin, WP_CACHE_TTL: '0' });
    },
  }],
};
const { module: { loadTerms } } = await runnerImport('./src/content-sources/wordpress/terms.ts', config);
const { module: { resolvePosts, groupByTerm } } = await runnerImport('./src/content-sources/taxonomy.ts', config);

function category(id, parent = 0) {
  return {
    id, parent, taxonomy: 'category', slug: 'term-' + id, name: '分类 ' + id,
    link: origin + '/category/term-' + id, description: '<p>说明 &amp; <b>链接</b></p>',
  };
}

function simulate(t, terms) {
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url.origin, origin);
    assert.equal(init?.method ?? 'GET', 'GET');
    const type = url.pathname.split('/').at(-1);
    assert.ok(type === 'categories' || type === 'tags');
    const ids = url.searchParams.get('include').split(',').map(Number);
    assert.ok(ids.length <= 100);
    assert.equal(url.searchParams.has('status'), false);
    assert.equal(url.searchParams.get('hide_empty'), 'false');
    assert.equal(url.searchParams.get('per_page'), String(ids.length));
    requests.push([type, ids]);
    if (!terms) return new Response(null, { status: 503 });
    return Response.json(terms.filter((term) =>
      ids.includes(term.id) && term.taxonomy === (type === 'categories' ? 'category' : 'post_tag'),
    ));
  });
  return requests;
}

function article(id, terms) {
  return { ...terms, id, title: '文章', slug: 'entry-' + id, publishedAt: new Date('2026-01-01T00:00:00Z') };
}

test('默认分类只翻译显示名，菜单同名、显式中文名与文章永久链接均保持稳定', async () => {
  const source = { ...siteConfig, site: { ...siteConfig.site, lang: 'en' } };
  const english = { ...config, plugins: [...config.plugins, siteConfigPlugin(source, {})] };
  const { module: taxonomy } = await runnerImport('./src/content-sources/taxonomy.ts', english);
  const { module: { resolveMenus } } = await runnerImport('./src/content-sources/menus.ts', english);
  const entries = [[], [{ name: ' ' }], [{ name: 'Uncategorized', slug: 'uncategorized' }]]
    .map((categories, i) => article(i, { categories, tags: [] }));
  const posts = taxonomy.resolvePosts(entries);
  assert.equal(posts[0].categories[0].name, 'Uncategorized');
  assert.equal(posts[1].categories[0].slug, '未分类');
  assert.deepEqual(posts.map(p => p.href), resolvePosts(entries).map(p => p.href));
  const menus = ['uncategorized', '未分类'].map(category => ({ label: category, category }));
  const site = { navbar: { menus }, leftbar: { menus: [] }, site: { title: 'Blog' } };
  const resolved = resolveMenus(site, posts, taxonomy.groupByTerm(posts, 'categories'), [], { missingTarget: 'error' });
  assert.deepEqual(resolved.navbar.map(item => decodeURIComponent(item.href)), ['/categories/uncategorized', '/categories/未分类']);
  const explicit = article(4, { categories: [{ name: '未分类' }], tags: [] });
  const named = taxonomy.resolvePosts([entries[0], explicit]);
  assert.deepEqual(named.map(p => p.categories[0].name), ['未分类', '未分类']);
});

test('同名祖先保留归档信息，目录与严格搜索对无分类文章生成相同元数据', () => {
  const empty = article(1, { categories: [], tags: [] });
  const child = article(2, { categories: [{ name: '子类', slug: 'child' }], tags: [] });
  const ancestor = { name: '中文分类', slug: '未分类', sourceId: 2 };
  const search = resolvePosts([empty, child]);
  const catalog = resolvePosts([empty, { ...child, categoryAncestors: [ancestor] }]);
  assert.deepEqual(catalog[0].categories, search[0].categories);
  for (const posts of [catalog, [...catalog].reverse()]) {
    const group = groupByTerm(posts, 'categories').find(term => term.slug === '未分类');
    assert.equal(group.sourceId, ancestor.sourceId);
    assert.equal(group.name, ancestor.name);
    assert.equal(group.count, 2);
  }
});

test('同一批文章共用词条，只补取缺失项和父级。父子同时勾选和多个子分类都不重复计数', async (t) => {
  const tag = { ...category(9), taxonomy: 'post_tag', name: '标签' };
  const requests = simulate(t, [category(2, 1), category(1), tag]);
  const posts = [
    { categories: [4, 3], tags: [9], _embedded: { 'wp:term': [[category(4, 2), category(3, 2)]] } },
    { categories: [2, 4], tags: [9] },
  ];
  const lookup = await loadTerms(posts);
  const entries = resolvePosts(posts.map((post, i) => article(i, lookup(post))));
  assert.deepEqual(requests, [['categories', [2]], ['tags', [9]], ['categories', [1]]]);
  assert.deepEqual(entries[0].categories.map((term) => term.sourceId), [3, 4]);
  assert.deepEqual(entries[0].categoryAncestors.map((term) => term.sourceId), [2, 1]);
  assert.deepEqual(entries[0].categoryAncestors.map((term) => term.sourceUrl), [category(2).link, category(1).link]);
  assert.equal(entries[0].tags[0].sourceUrl, tag.link);
  assert.deepEqual(entries[1].categoryAncestors.map((term) => term.sourceId), [1]);
  const groups = groupByTerm(entries, 'categories');
  assert.equal(groups.length, 4);
  for (const id of [1, 2, 4]) {
    const group = groups.find((term) => term.sourceId === id);
    assert.equal(group.count, 2);
    assert.deepEqual(group.posts, entries);
    assert.equal(group.description, '说明 & 链接');
  }
  assert.equal(groupByTerm(entries, 'tags')[0].count, 2);
});

test('分类 ID 和嵌入顺序改变时文章路径稳定，检索无需额外获取归档信息', async (t) => {
  const requests = simulate(t, []);
  const posts = [[6, 5], [5, 6]].map((categories) => ({
    categories, _embedded: { 'wp:term': [categories.map((id) => ({ ...category(id), parent: undefined, description: undefined }))] },
  }));
  const lookup = await loadTerms(posts, false);
  for (const post of posts) {
    const [resolved] = resolvePosts([article(1, lookup(post))]);
    assert.equal(resolved.href, '/term-5/2026-01-01/entry-1');
  }
  assert.deepEqual(requests, []);
  const [local] = resolvePosts([article(2, { categories: [{ name: 'Z' }, { name: 'A' }], tags: [] })]);
  assert.match(local.href, /^\/z\//);
});

test('缺失直接分类时不能生成未分类路径，归档信息接口单独故障仍可沿用嵌入', async (t) => {
  const requests = simulate(t, null);
  t.mock.method(console, 'warn', () => {});
  const post = { categories: [2], _embedded: { 'wp:term': [[{ ...category(2), parent: undefined }]] } };
  assert.equal((await loadTerms([post]))(post).categories[0].sourceId, 2);
  const child = { categories: [3], _embedded: { 'wp:term': [[category(3, 1)]] } };
  assert.equal((await loadTerms([child]))(child).categoryAncestors, undefined);
  await assert.rejects(loadTerms([{ categories: [4] }]), /503/);
  assert.equal(requests.length, 3);
});

test('词条补取按 100 个 ID 分批，防止循环父级及缺项被缓存', async (t) => {
  const terms = Array.from({ length: 101 }, (_, i) => category(i + 1, i === 0 ? 2 : 1));
  const requests = simulate(t, terms);
  const post = { categories: terms.map((term) => term.id) };
  const lookup = await loadTerms([post]);
  assert.equal(lookup(post).categories.length, 101);
  assert.equal(lookup(post).categoryAncestors, undefined);
  assert.deepEqual(requests.map(([, ids]) => ids.length), [100, 1]);
  await assert.rejects(loadTerms([{ categories: [999] }]), /不完整/);
});

test('列表和搜索都校验 REST 分类 ID，受保护文章不触发词条请求', async (t) => {
  const { module: wp } = await runnerImport('./src/content-sources/wordpress/index.ts', config);
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    const params = url.searchParams;
    const key = url.pathname.split('/').at(-1);
    requests.push(key);
    if (key === 'categories') {
      assert.equal(params.get('include'), '3');
      return Response.json([category(3)]);
    }
    assert.equal(key, 'posts');
    assert.equal(params.get('status'), 'publish');
    const fields = params.get('_fields').split(',');
    assert.ok(fields.includes('categories') && fields.includes('tags'));
    return Response.json([
      {
        id: 1, slug: 'demo', link: origin + '/demo/', title: { rendered: '文章' },
        date_gmt: '2026-01-01T00:00:00', modified_gmt: '2026-01-01T00:00:00',
        categories: [6, 3], tags: [], _embedded: { 'wp:term': [[category(6)]] },
        content: { protected: false, rendered: '<p>正文</p>' },
      },
      { id: 2, categories: [7], content: { protected: true } },
    ]);
  });
  for (const includeBody of [false, true]) {
    const posts = await wp.loadPosts(includeBody);
    assert.equal(posts.length, 1);
    assert.equal(posts[0].href, '/term-3/2026-01-01/demo');
    assert.deepEqual(posts[0].categories.map((term) => term.sourceId), [3, 6]);
  }
  assert.deepEqual(requests, ['posts', 'categories', 'posts', 'categories']);
});
