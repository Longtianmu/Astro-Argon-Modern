import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';
import { testAliases } from './fixtures/config.mjs';

const vite = { configFile: false, envDir: false, resolve: { alias: testAliases } };
const { module: { relatedPosts } } = await runnerImport('./src/content-sources/taxonomy.ts', vite);
const { module: { pageOptions, postOptions, hasCover } } = await runnerImport('./src/content-sources/display.ts', vite);

test('文章和独立页可独立覆盖目录、封面、分享和统计，后续页面仍使用默认值', () => {
  const display = { cover: 'detail', showToc: false, showShare: false, showReadingTime: false };
  const options = postOptions({ display });
  assert.equal(hasCover(options.cover, false), false);
  assert.equal(hasCover(options.cover, true), true);
  assert.equal(options.showShare, false);
  assert.equal(options.showReadingTime, false);
  assert.equal(postOptions({}).showToc, true);
  assert.equal(pageOptions().cover, 'none');
  assert.equal(pageOptions({ showShare: true }).showShare, true);
  assert.equal(pageOptions().showShare, false);
});

test('推荐文章按标签、分类或两者筛选，并按指定规则截取', () => {
  const make = (id, date, category, tag, update = date) => ({
    id, title: id, publishedAt: new Date(date), updatedAt: new Date(update),
    categories: [{ slug: category }], tags: [{ slug: tag }],
  });
  const current = make('self', 5, 'c', 't');
  const posts = [
    current, make('unrelated', 4, 'x', 'y'), make('c', 3, 'c', 'z'),
    make('b', 2, 'z', 't', 5), make('a', 1, 'c', 't'),
  ];
  const ids = (relatedBy, relatedSort, count = 5) =>
    relatedPosts(current, posts, count, { relatedBy, relatedSort }).map((post) => post.id);
  assert.deepEqual(ids('both', 'relevance'), ['a', 'b', 'c']);
  assert.deepEqual(ids('categories', 'newest'), ['c', 'a']);
  assert.deepEqual(ids('tags', 'oldest'), ['a', 'b']);
  assert.deepEqual(ids('both', 'updated', 1), ['b']);
  assert.deepEqual(ids('both', 'title'), ['a', 'b', 'c']);
  assert.deepEqual(ids('both', 'relevance', 0), []);
  assert.equal(posts[0], current);
});
