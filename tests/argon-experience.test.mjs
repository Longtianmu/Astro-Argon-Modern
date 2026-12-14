import assert from 'node:assert/strict';
import test from 'node:test';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { runnerImport } from 'vite';
import rehypeRaw from 'rehype-raw';

import { announcementSettings, brandVisibility, masonryColumns } from '../src/utils/layout.js';
import { isNightTime } from '../src/utils/appearance.js';
import { paginationItems } from '../src/utils/pagination.ts';
import { formatPhpDate } from '../src/utils/date.ts';
import { codeThemes, highlight } from '../src/content-sources/pipeline/highlight.ts';
import { argonCodeblockTransformer } from '../src/content-sources/pipeline/rehype-codeblock.ts';
import { rehypeArticleMedia } from '../src/content-sources/pipeline/rehype-media.ts';
import { createRenderContext } from '../src/content-sources/pipeline/render-settings.ts';
import siteConfig from '../src/config/index.ts';
import { testAliases } from './fixtures/config.mjs';

const vite = { configFile: false, envDir: false, resolve: { alias: testAliases } };
const { module: { pageOptions, postOptions } } = await runnerImport('./src/content-sources/display.ts', vite);
const { module: { postMeta, searchCard } } = await runnerImport('./src/content-sources/post-meta.ts', vite);
const { module: { relatedPosts } } = await runnerImport('./src/content-sources/taxonomy.ts', vite);
const { module: { archiveCollections, authorHref, dateHref, homePosts } } =
  await runnerImport('./src/content-sources/archives.ts', vite);

const post = {
  id: '2', articleId: 'wp/2', dateSegment: '2025-11-28', publishedAt: new Date('2025-11-28T04:00:00Z'),
  author: '测试 / Reader', title: '海岸', href: '/coast',
  categories: [{ name: '旅行', slug: 'travel', href: '/categories/travel' }],
  tags: [{ name: '海边', slug: 'coast', href: '/tags/coast' }],
  metrics: { wordCount: 410, readingMinutes: 1.4 },
};
const ids = (meta) => meta.visible.map(({ id }) => id);

test('配置器与页面共用品牌显隐、公告位置和跨午夜的定时模式', () => {
  assert.deepEqual(brandVisibility('auto', ''), { showLogo: false, showText: true });
  assert.deepEqual(brandVisibility('auto', '/logo.svg'), { showLogo: true, showText: false });
  assert.deepEqual(brandVisibility('none', '/logo.svg'), { showLogo: false, showText: false });
  assert.deepEqual(brandVisibility('both', '/logo.svg'), { showLogo: true, showText: true });
  function announcementSides(showAnnouncement, announcementPosition) {
    const rightbar = { showAnnouncement, announcementPosition, announcement: { title: '公告' } };
    const { left, right, title, position } = announcementSettings({ rightbar });
    assert.equal(title, '公告');
    assert.equal(position, announcementPosition);
    return { left, right };
  }
  assert.deepEqual(announcementSides(true, 'auto'), { left: true, right: true });
  assert.deepEqual(announcementSides(true, 'right'), { left: false, right: true });
  assert.deepEqual(announcementSides(true, 'left'), { left: true, right: false });
  assert.deepEqual(announcementSides(false, 'auto'), { left: false, right: false });
  assert.deepEqual(['21:59', '22:00', '00:00', '05:59', '06:00'].map((t) => isNightTime(t, '22:00', '06:00')),
    [false, true, true, true, false]);
  assert.equal(isNightTime('12:00', '12:00', '12:00'), false);
});

test('瀑布流按内容区宽度区分单双列、固定三列、自动三列，列数不超过文章数', () => {
  assert.deepEqual([560, 640, 649, 650, 700, 1500].map((w) => masonryColumns('masonry', w, 8)), [1, 1, 1, 2, 2, 2]);
  assert.deepEqual([799, 800].map((w) => masonryColumns('masonry-3', w, 8)), [1, 3]);
  assert.deepEqual([649, 650, 1000, 1001].map((w) => masonryColumns('masonry-auto', w, 8)), [1, 2, 2, 3]);
  assert.equal(masonryColumns('masonry-auto', 1500, 2), 2);
  assert.equal(masonryColumns('2', 1500, 3), 1);
});

test('两个搜索索引使用相同卡片信息，关闭的字段和日期提示不会重现', () => {
  const display = { showPublished: false, showUpdated: false, showCategories: false,
    showAuthor: false, showWordCount: false, showReadingTime: false };
  const hidden = searchCard({ ...post, display });
  assert.deepEqual(hidden.visible, []);
  assert.equal(hidden.dateTitle, undefined);
  assert.equal(hidden.date, undefined);
  const simple = { ...post, display: { simpleMeta: true } };
  const simpleCard = searchCard(simple);
  assert.deepEqual(ids(simpleCard), ['words', 'reading']);
  assert.deepEqual(simpleCard.visible, postMeta(simple, postOptions(simple)).visible);
  assert.deepEqual(simpleCard.tags, [{ name: '海边', href: '/tags/coast' }]);
  const detailOnly = { ...post, display: { simpleMeta: true, simpleMetaScope: 'detail', showAuthor: true } };
  assert.deepEqual(ids(searchCard(detailOnly)), ['published', 'author', 'categories', 'words', 'reading']);
  assert.deepEqual(ids(postMeta(detailOnly, postOptions(detailOnly), true)), ['words', 'reading']);
  assert.equal(searchCard(detailOnly).visible[1].links[0].href, authorHref(post.author));
});

test('搜索与归档共用分页窗口，首尾不产生越界链接', () => {
  assert.deepEqual(paginationItems(1, 1), []);
  assert.deepEqual(paginationItems(1, 3).map(({ kind, page }) => [kind, page]),
    [['current', 1], ['page', 2], ['page', 3], ['next', 2]]);
  assert.deepEqual(paginationItems(6, 12).map(({ page }) => page), [5, 1, undefined, 4, 5, 6, 7, 8, undefined, 12, 7]);
  assert.equal(paginationItems(12, 12).at(-1).kind, 'current');
});

test('WordPress 搜索卡片跳过无效日期，保留其他元数据', () => {
  const display = { showPublished: true, showUpdated: true, showAuthor: true };
  const blank = searchCard({ ...post, display, publishedAt: new Date(''), updatedAt: new Date('') }, pageOptions(display));
  assert.equal(blank.date, undefined);
  assert.ok(!ids(blank).includes('published'));
  assert.ok(ids(blank).includes('author'));
  const valid = searchCard({ ...post, display, updatedAt: new Date('') });
  assert.equal(valid.date, post.publishedAt.toISOString());
  assert.ok(!valid.dateTitle.includes('编辑于'));
});

test('隐藏阅读时长可覆盖整行或只隐藏时间，字数分别取列表与详情口径', () => {
  const counts = (han) => ({ han, words: 0, lines: 0 });
  const hidden = { ...post, metrics: { ...post.metrics, hideReadingTime: true,
    argon: { list: counts(20), source: counts(40) } }, display: { simpleMeta: true } };
  assert.deepEqual(ids(searchCard(hidden)), []);
  hidden.display.hideReadingScope = 'time';
  assert.deepEqual(ids(searchCard(hidden)), ['words']);
  assert.equal(searchCard(hidden).visible[0].text, '20 字');
  assert.equal(postMeta(hidden, postOptions(hidden), true).visible[0].text, '40 字');
});

test('首页排除不影响作者、年月归档和推荐文章，ID 按数字大小排序', () => {
  const other = { ...post, articleId: 'wp/12', id: '12', author: 'Reader', dateSegment: '2024-08-01', tags: [] };
  const all = [post, other];
  assert.deepEqual(homePosts(all, { excludeCategories: [], excludeTags: ['海边'] }), [other]);
  assert.deepEqual(homePosts(all, { excludeCategories: ['travel'], excludeTags: [] }), []);
  const groups = archiveCollections(all);
  assert.deepEqual(groups.get(dateHref('2025')).posts, [post]);
  assert.deepEqual(groups.get(dateHref('2024-08')).posts, [other]);
  assert.deepEqual(groups.get(authorHref(post.author)).posts, [post]);
  assert.notEqual(authorHref('A / B'), authorHref('A B'));
  assert.match(authorHref(post.author), /^\/archives\/by\/author\/[\w-]+$/);
  const current = { ...post, id: '1' };
  const order = (relatedOrder) => relatedPosts(current, all, 5, { relatedBy: 'categories', relatedSort: 'id', relatedOrder });
  assert.deepEqual(order('asc'), [post, other]);
  assert.deepEqual(order('desc'), [other, post]);
  assert.equal(all.length, 2);
});

test('日期格式按站点时区跨年、ISO 周及英文星期计算，保留转义', () => {
  assert.equal(formatPhpDate('2025-11-12T04:00:00Z', 'Y D l F M jS'), '2025 Wed Wednesday November Nov 12th');
  assert.equal(formatPhpDate('2020-12-31T16:00:00Z', 'Y-m-d o-W N z g:i A P'), '2021-01-01 2020-53 5 0 12:00 AM +08:00');
  assert.equal(formatPhpDate('2024-02-29', 'L t \\D D'), '1 29 D Thu');
});

test('手写 HTML 与围栏代码各包装一次，保留纯 pre、禁用标记、图片尺寸与首屏加载声明', async () => {
  const render = createRenderContext(siteConfig);
  const markdown = await createMarkdownProcessor({
    smartypants: false,
    rehypePlugins: [rehypeRaw, () => rehypeArticleMedia(highlight, render)],
    shikiConfig: { themes: codeThemes, defaultColor: false, transformers: [argonCodeblockTransformer(render)] },
  });
  const { code } = await markdown.render([
    '<pre class="code" id="old">one\ntwo</pre>',
    '<pre><code class="language-js">const value = 1;</code></pre>',
    '```js\nconst second = 2;\n```',
    '```\nplain text\n```',
    '<pre>保留缩进</pre>',
    '<pre class="code no-hljs">忽略</pre>',
    '<pre><code class="language-js no-hljs">禁用</code></pre>',
    '<img src="/a.jpg" width="200" height="120">',
    '![远处](/b.jpg)',
    '<img src="/now.jpg" loading="eager">',
  ].join('\n\n'));
  assert.equal(code.match(/<figure class="argon-codeblock wrap-lines"/g)?.length, 3);
  assert.doesNotMatch(code, /data-wrap-mobile/);
  assert.equal(code.match(/data-code-lang="TEXT"/g)?.length, 1);
  assert.equal(code.match(/data-code-action=/g)?.length, 15);
  assert.match(code, /<pre class="code" id="old">one\ntwo<\/pre>/);
  assert.match(code, /<pre>保留缩进<\/pre>/);
  assert.match(code, /<pre class="code no-hljs">忽略<\/pre>/);
  assert.match(code, /width="200" height="120" loading="lazy"/);
  assert.equal(code.match(/loading="lazy"/g)?.length, 2);
  assert.match(code, /src="\/now.jpg" loading="eager"/);
});
