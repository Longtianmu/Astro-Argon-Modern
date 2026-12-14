import assert from 'node:assert/strict';
import test from 'node:test';
import { fromHtml } from 'hast-util-from-html';
import { visit } from 'unist-util-visit';
import { paginationKinds } from '../src/utils/pagination.ts';
import { astroComponents } from './fixtures/astro.mjs';

async function components(t, wordpress = false) {
  const { site, html: renderComponent, runner } = await astroComponents(t, wordpress);
  const { searchCard } = await runner.import('./src/content-sources/post-meta.ts');
  const { pageOptions } = await runner.import('./src/content-sources/display.ts');
  const { resolveIconSvg } = await runner.import('./src/icons/index.ts');
  const html = (name, props) => renderComponent('components/post/' + name, props);
  async function render(name, props) {
    return fromHtml(await html(name, props), { fragment: true }).children.find((node) => node.type === 'element');
  }
  return { site, render, html, searchCard, pageOptions, resolveIconSvg };
}

function marked(root, key) {
  const nodes = [];
  visit(root, 'element', (node) => { if (key in node.properties) nodes.push(node); });
  return nodes;
}

const post = {
  title: '海边搜索 Astro', href: '/coast', excerpt: '海边 & 石头', cover: '/coast.jpg',
  publishedAt: new Date('2026-01-01T10:00Z'), pinned: true, author: 'Ada',
  categories: [{ name: '旅行', href: '/categories/travel' }], tags: [{ name: '海边', href: '/tags/coast' }],
  metrics: { wordCount: 500, readingMinutes: 2 },
};

test('搜索与普通卡片的封面、信息栏和摘要位置一致，模板只输出当前布局所需的插槽', async (t) => {
  const { site, render, resolveIconSvg } = await components(t);
  site.posts.metaOrder = site.posts.metaOrder.toReversed();
  const clock = fromHtml(`<svg>${resolveIconSvg('clock-o').body}</svg>`, { fragment: true });
  for (const cardStyle of ['overlay', 'side', 'stacked']) {
    const showExcerpt = cardStyle !== 'stacked';
    const excerptLines = cardStyle === 'side' ? 2 : 0;
    const showListTags = cardStyle !== 'overlay';
    Object.assign(site.posts, { cardStyle, showExcerpt, excerptLines, showListTags });
    const template = await render('list/PostCard', { template: true });
    const card = await render('list/PostCard', { post, eager: false });
    assert.equal(template.properties.dataStyle, cardStyle);
    assert.equal(marked(template, 'dataSearchImage').length, 1);
    assert.equal(marked(template, 'dataSearchCover').length, Number(cardStyle !== 'overlay'));
    assert.equal(marked(template, 'dataSearchMeta').length, 1);
    assert.equal(marked(template, 'dataSearchBody').length, Number(showExcerpt));
    assert.equal(marked(template, 'dataSearchTags').length, Number(showListTags));
    assert.equal(marked(template, 'dataSearchExcerpt')[0]?.properties.style, excerptLines ? '-webkit-line-clamp: 2' : undefined);
    const [title] = marked(template, 'dataSearchTitle');
    assert.equal(marked(title, 'dataSearchTitleText').length, 1);
    const fields = marked(template, 'dataField');
    assert.deepEqual(fields.map((node) => node.properties.dataField), site.posts.metaOrder);
    const published = fields.find((node) => node.properties.dataField === 'published');
    assert.equal(marked(published, 'd')[0].properties.d, marked(clock, 'd')[0].properties.d);
    for (const key of ['dataMetaPinned', 'dataMetaDivider', 'dataMetaBreak']) assert.equal(marked(template, key).length, 1);

    for (const article of [template, card]) {
      const header = article.children.find((node) => node.tagName === 'header');
      assert.equal(header.children.some((node) => node.tagName === 'img'), cardStyle === 'overlay');
      let meta;
      visit(article, 'element', (node) => {
        if (node.properties.className?.includes('post-meta')) meta = node;
      });
      assert.equal(article.children.includes(meta), cardStyle === 'side');
      const body = article.children.find((node) => node.tagName === 'p');
      assert.equal(Boolean(body), showExcerpt);
      if (body && cardStyle === 'side') assert.ok(article.children.indexOf(body) < article.children.indexOf(meta));
    }
  }
  const pagination = await render('list/Pagination', { template: true });
  const kinds = marked(pagination, 'dataKind');
  assert.deepEqual(kinds.map((node) => node.properties.dataKind), paginationKinds);
  assert.equal(marked(pagination, 'ariaCurrent')[0].properties.ariaCurrent, 'page');
});

test('搜索索引卡片只保留展示数据，布局与图标留在模板中，独立页沿用逐页设置', async (t) => {
  const { site, searchCard, pageOptions } = await components(t);
  Object.assign(site.posts, { cardStyle: 'side', showAuthor: true, excerptLines: 2 });
  const page = { ...post, href: '/about', tags: [], categories: [], pinned: false, excerpt: '', cover: undefined };
  const authorPage = { ...page, href: '/author', display: { showAuthor: true } };
  for (const [entry, isPage] of [[post, false], [page, true], [authorPage, true]]) {
    const json = JSON.parse(JSON.stringify(searchCard(entry, isPage ? pageOptions(entry.display) : undefined)));
    for (const key of ['cardStyle', 'showExcerpt', 'excerptLines']) assert.ok(!(key in json), key);
    assert.ok(json.visible.every((field) => !('icon' in field)));
    if (isPage) {
      assert.deepEqual(json.visible.map(({ id }) => id), entry.display?.showAuthor ? ['author'] : []);
    } else {
      assert.ok(json.visible.some(({ id }) => id === 'published'));
      assert.deepEqual(json.tags, post.tags);
    }
  }
});

test('WordPress 详情头部仍显示封面与主标题', async (t) => {
  const { render } = await components(t, true);
  const header = await render('PostHeader', { detail: true, post });
  assert.ok(header.children.some((node) => node.tagName === 'img' && node.properties.src === post.cover));
  let title;
  visit(header, 'element', (node) => { if (node.tagName === 'h1') title = node; });
  assert.ok(title?.properties.className?.includes('post-title'));
});
