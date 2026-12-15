import assert from 'node:assert/strict';
import test from 'node:test';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { fromHtml } from 'hast-util-from-html';
import { toHtml } from 'hast-util-to-html';
import { toText } from 'hast-util-to-text';
import { visit } from 'unist-util-visit';
import rehypeRaw from 'rehype-raw';
import { runnerImport } from 'vite';
import { wrapTables } from '../src/content-sources/pipeline/hast.ts';
import { createRenderContext, markdownAutoCover, markdownSettings, renderSettings } from '../src/content-sources/pipeline/render-settings.ts';
import { rehypeArticleMedia } from '../src/content-sources/pipeline/rehype-media.ts';
import { readArticleMetadata, rehypeArticleMetadata } from '../src/content-sources/pipeline/article-metadata.ts';
import { articleSummary } from '../src/content-sources/pipeline/summary.ts';
import { buildExcerptFromPlain } from '../src/utils/text.ts';
import { testEnvironment } from './fixtures/vite.mjs';
import defaults from '../src/config/site.defaults.json' with { type: 'json' };
import { testAliases } from './fixtures/config.mjs';

const vite = { configFile: false, envDir: false, resolve: { alias: testAliases } };
const { module: shortcodes } = await runnerImport('./src/content-sources/pipeline/shortcodes/index.ts', vite);
const { module: { rehypeArticle } } = await runnerImport('./src/content-sources/pipeline/rehype-article.ts', vite);
const render = createRenderContext(defaults);

test('Markdown 将旧主题和 Gutenberg 类名当作普通 HTML，保留文字和首图', async () => {
  const processor = await createMarkdownProcessor({
    syntaxHighlight: false,
    remarkPlugins: [shortcodes.remarkArgonShortcodes],
    rehypePlugins: [
      rehypeRaw, () => rehypeArticle(render), () => wrapTables,
      () => rehypeArticleMedia(undefined, render), () => rehypeArticleMetadata(render),
    ],
  });
  const { code, metadata } = await processor.render(
    '<div class="collapse-block"><span class="collapse-block-title">标题</span></div>' +
    '<span class="argon-hidden-text"><img class="wp-smiley" src="/mark.jpg">文字</span>' +
    '<ol class="reference-list"><li>注</li></ol><pre class="wp-block-code">文本</pre>' +
    '<figure class="wp-block-table"><table><tr><td>表</td></tr></table></figure>',
  );
  assert.match(code, /<div class="collapse-block"><span class="collapse-block-title">标题<\/span><\/div>/);
  assert.match(code, /<span class="argon-hidden-text">/);
  assert.match(code, /<ol class="reference-list">/);
  assert.match(code, /<pre class="wp-block-code">文本<\/pre>/);
  assert.match(code, /<figure class="wp-block-table"><div class="argon-table-scroll"><table>/);
  assert.equal(readArticleMetadata(metadata).firstImage, '/mark.jpg');
  assert.match(articleSummary(fromHtml(code, { fragment: true }), defaults.posts).plainText, /文字/);
});

test('正文元数据只写入渲染副本的私有字段，作者提供的同名字段不参与计数和选图', async () => {
  const processor = await createMarkdownProcessor({
    syntaxHighlight: false,
    rehypePlugins: [rehypeRaw, () => rehypeArticle(render), () => rehypeArticleMetadata(render)],
  });
  const frontmatter = Object.freeze({ title: '原文', __argon: Object.freeze({ firstImage: '/fake.png' }) });
  const { metadata } = await processor.render('正文', { frontmatter });
  assert.deepEqual(Object.keys(metadata.frontmatter).sort(), ['__argon', 'title']);
  assert.equal(metadata.frontmatter.title, '原文');
  assert.equal(readArticleMetadata(metadata).firstImage, undefined);
  assert.deepEqual(frontmatter, { title: '原文', __argon: { firstImage: '/fake.png' } });
});

test('Markdown 渲染树排除 hidden 和忽略区域中的脚注', () => {
  const root = fromHtml('<p>导言<span hidden>备注[ref]隐藏脚注[/ref]</span></p>' +
    '<p data-argon-ignore>旁注[ref]忽略脚注[/ref]</p>' +
    '<p data-pagefind-ignore>旧旁注[ref]旧忽略脚注[/ref]</p>', { fragment: true });
  rehypeArticle(render)(root);
  const { metrics, plainText } = articleSummary(root, defaults.posts, true);
  assert.equal(plainText, '导言');
  assert.equal(metrics.wordCount, 2);
});

test('预渲染选项逐一参与集合缓存摘要，逐篇规则只取首图开关', () => {
  const config = structuredClone(defaults);
  config.articleOverrides = {};
  const original = markdownSettings(config);
  assert.deepEqual(original, { ...renderSettings(config), overrides: {} });
  for (const key of ['timeZone', 'lang', 'math', 'codeStyle', 'codeHighlight', 'codePalettes', 'codeWrap',
    'codeLineNumbers', 'codeTransparentNumbers', 'lazyImages', 'referenceTitle', 'autoCover',
    'excerptShortcodes', 'excerptLength', 'readingSpeed']) {
    const next = structuredClone(config);
    const section = ['timeZone', 'lang'].includes(key) ? next.site : next.posts;
    section[key] = typeof section[key] === 'boolean' ? !section[key] : 'changed';
    assert.notDeepEqual(markdownSettings(next), original, key);
  }
  config.posts.showExcerpt = !config.posts.showExcerpt;
  config.articleOverrides['md/test'] = { showShare: false };
  assert.deepEqual(markdownSettings(config), original);
  config.articleOverrides['md/test'].autoCover = false;
  config.posts.autoCover = true;
  const settings = markdownSettings(config);
  assert.deepEqual(settings.overrides, { 'md/test': false });
  assert.equal(markdownAutoCover({}, settings), true);
  assert.equal(markdownAutoCover({ articleId: 'md/test' }, settings), false);
  assert.equal(markdownAutoCover({ articleId: 'md/test', display: { autoCover: true } }, settings), true);
});

test('正文图片保留显式加载和解码属性，跳过 pre 内图片', async () => {
  for (const lazyImages of [true, false]) {
    const settings = { ...render, lazyImages };
    const processor = await createMarkdownProcessor({
      syntaxHighlight: false,
      rehypePlugins: [rehypeRaw, () => rehypeArticleMedia(undefined, settings)],
    });
    const { code } = await processor.render(
      '<img src="/first" loading="eager" decoding="sync"><img src="/second"><pre><img src="/sample"></pre>',
    );
    assert.match(code, /src="\/first" loading="eager" decoding="sync"/);
    assert.ok(code.includes('src="/second" loading="' + (lazyImages ? 'lazy' : 'eager') + '" decoding="async"'));
    assert.match(code, /<pre><img src="\/sample"><\/pre>/);
  }
});

test('公开目录保留富文本、忽略隐藏标题，重复和手写锚点与最终 HTML 一一对应', async (t) => {
  const env = await testEnvironment();
  t.after(() => env.close());
  await env.init();
  const { markdownConfig } = await env.runner.import('./integrations/markdown.ts');
  const options = await markdownConfig(defaults);
  const processor = await options.processor.createRenderer(options);
  const { code, metadata } = await processor.render([
    '## A', '<h2 data-argon-ignore>A</h2>', '## A',
    '<h3 id="custom" class="original"><em>指定</em></h3>', '## Final <img src="/image.jpg"> text',
  ].join('\n\n'));
  const slugs = ['a', 'a-1', 'custom', 'final--text'];
  assert.deepEqual(metadata.headings.map(({ slug }) => slug), slugs);
  assert.deepEqual([...code.matchAll(/<h\d [^>]*id="([^"]+)"/g)].map((match) => match[1]), slugs);
  assert.match(code, /<h2 data-argon-ignore="">A<\/h2>/);
  assert.match(code, /class="original"><em>指定<\/em>/);
  assert.match(code, /Final <img src="\/image.jpg"[^>]*> text/);

  const example = [
    '## A', '<h3 id="a">指定</h3>', '## A', '<div id="a-1"></div>', '<a name="a-3"></a>',
    '<div hidden><h2 id="a-4">隐藏</h2></div>', '## B <span hidden>隐藏</span>',
    '## !!!', '## !!!',
  ];
  for (const lines of [example, example.toReversed()]) {
    const result = await processor.render(lines.join('\n\n'));
    const headings = result.metadata.headings;
    assert.deepEqual(headings.filter(({ text }) => text === 'A').map(({ slug }) => slug), ['a-2', 'a-5']);
    assert.equal(headings.find(({ text }) => text === '指定').slug, 'a');
    assert.equal(headings.find(({ text }) => text === 'B').slug, 'b');
    assert.deepEqual(headings.filter(({ text }) => text === '!!!').map(({ slug }) => slug), ['section', 'section-1']);
    assert.equal(headings.length, 6);
    const ids = [...result.code.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
    assert.equal(new Set(ids).size, ids.length);
    for (const { slug } of headings) assert.ok(ids.includes(slug));
  }

  const repeated = await processor.render([
    '## Note', '<h2 id="note">同名标题</h2>', '<h3 id="note">同名子标题</h3>',
    '<span id="note">正文目标</span>', '<h3 id="note-1">预留后缀</h3>',
    '<h2 id="intro">前言</h2>', '<h2 id="intro">后记</h2>',
  ].join('\n\n'));
  const unique = ['note-4', 'note-2', 'note-3', 'note-1', 'intro', 'intro-1'];
  assert.deepEqual(repeated.metadata.headings.map(({ slug }) => slug), unique);
  assert.deepEqual([...repeated.code.matchAll(/<h\d id="([^"]+)"/g)].map((match) => match[1]), unique);
  assert.match(repeated.code, /<span id="note">正文目标<\/span>/);
});

test('同一进程并发渲染两套设置，日期、译文、脚注、代码配色与图片各自生效', async (t) => {
  const env = await testEnvironment();
  t.after(() => env.close());
  await env.init();
  const { markdownConfig } = await env.runner.import('./integrations/markdown.ts');
  async function processor(config) {
    const options = await markdownConfig(config);
    return options.processor.createRenderer(options);
  }
  const english = structuredClone(defaults);
  Object.assign(english.site, { lang: 'en', timeZone: 'UTC' });
  Object.assign(english.posts, { referenceTitle: 'REQ TITLE', lazyImages: false });
  english.posts.codePalettes.light.colors.background = '#123456';
  const [en, zh] = await Promise.all([processor(english), processor(defaults)]);
  const frontmatter = Object.freeze({ publishedAt: '2026-01-01T00:00:00Z' });
  const source = [
    '[post_time format="H:i:s"] [ref]A[/ref] [^1]', '[warning]B[/warning]',
    '[friend name="C" url="https://example.com"/]', '[sfriendlinks]link|https://example.net|D[/sfriendlinks]',
    '![test](/image.jpg)', '```js\nconst value = 1;\n```', '<pre><code class="language-js">const x = 2;</code></pre>',
    '[^1]: common',
  ].join('\n\n');
  const [{ code: a }, { code: b }] = await Promise.all([en.render(source, { frontmatter }), zh.render(source, { frontmatter })]);
  assert.match(a, />00:00:00<\/time>/);
  assert.match(a, />REQ TITLE<\/div>/);
  assert.match(a, />Footnotes<\/h2>/);
  assert.match(a, /aria-label="Back to reference 1"/);
  assert.match(a, />Warning<\/div>/);
  assert.match(a, /aria-label="Visit C"/);
  assert.match(a, />Blogroll<\/h3>/);
  assert.match(a, /loading="eager"/);
  assert.equal(a.match(/title="Copy code"/g)?.length, 2);
  assert.equal(a.match(/--shiki-light-bg:#123456/g)?.length, 2);
  assert.match(b, />08:00:00<\/time>/);
  assert.match(b, />参考<\/div>/);
  assert.match(b, />脚注<\/h2>/);
  assert.match(b, /aria-label="返回脚注引用 1"/);
  assert.match(b, /loading="lazy"/);
  assert.equal(b.match(/title="复制代码"/g)?.length, 2);
  assert.doesNotMatch(b, /#123456|REQ TITLE/);
  // Shiki 对单行分词有时限。并行负载下分段数量可能不同，逐块比较源码、配色和工具栏。
  function withoutTokenBoundaries(html) {
    const tree = fromHtml(html, { fragment: true });
    const blocks = [];
    visit(tree, 'element', (node) => {
      if (node.tagName !== 'code') return;
      const source = toText(node);
      blocks.push(source);
      node.children = [{ type: 'text', value: source }];
    });
    assert.deepEqual(blocks, ['const value = 1;', 'const x = 2;']);
    return toHtml(tree);
  }
  assert.equal(withoutTokenBoundaries((await en.render(source, { frontmatter })).code), withoutTokenBoundaries(a));
});

test('摘要的速度与短代码策略只取本次传入的选项', () => {
  const root = fromHtml('<p>正文</p><div class="argon-alert">提示</div>', { fragment: true });
  const settings = { readingSpeed: { han: 200, words: 100, lines: 10 }, excerptShortcodes: 'omit' };
  const a = articleSummary(root, settings);
  const b = articleSummary(root, defaults.posts);
  assert.equal(a.excerptText, '正文');
  assert.equal(b.excerptText, '正文 提示');
  assert.equal(a.metrics.readingMinutes, 4 / 200);
  assert.equal(b.metrics.readingMinutes, 4 / defaults.posts.readingSpeed.han);
  assert.deepEqual(articleSummary(root, settings), a);
});

test('预渲染摘要、检索和阅读统计与最终正文一致，集合缓存不保留另一份完整摘要原文', async (t) => {
  const env = await testEnvironment();
  t.after(() => env.close());
  await env.init();
  const { markdownConfig } = await env.runner.import('./integrations/markdown.ts');
  const source = [
    '正文😀前言 `inlineCode` 和公式 $x^2$。', '[warning]提示[/warning]',
    '[hidden]不可检索[/hidden] [hide_reading_time][/hide_reading_time]',
    '脚注[^1]', '[^1]: 可见脚注',
    '```js\nconst value = 1;\n```', '<pre><code class="language-js">let sample = 2;</code></pre>',
  ].join('\n\n');
  for (const [excerptLength, excerptShortcodes] of [[0, 'text'], [3, 'text'], [175, 'omit']]) {
    const config = structuredClone(defaults);
    Object.assign(config.posts, { excerptLength, excerptShortcodes, readingSpeed: { han: 90, words: 50, lines: 12 } });
    const options = await markdownConfig(config);
    const processor = await options.processor.createRenderer(options);
    const { code, metadata } = await processor.render(source);
    const { excerptText, plainText, metrics } = articleSummary(fromHtml(code, { fragment: true }), config.posts, true);
    const cached = readArticleMetadata(JSON.parse(JSON.stringify(metadata)));
    assert.deepEqual(cached, { excerpt: buildExcerptFromPlain(excerptText, excerptLength), plainText, metrics });
    assert.equal(metrics.hideReadingTime, true);
    assert.match(plainText, /inlineCode.*可见脚注.*const value.*let sample/);
    assert.doesNotMatch(plainText, /不可检索/);
    if (excerptShortcodes === 'omit') assert.doesNotMatch(cached.excerpt, /提示/);
  }
});

test('可见与遮罩段落共用脚注仍可检索，仅在遮罩内引用的脚注保持隐藏', async () => {
  const processor = await createMarkdownProcessor({
    remarkPlugins: [shortcodes.remarkArgonShortcodes],
    rehypePlugins: [rehypeRaw, () => rehypeArticle(render), () => rehypeArticleMetadata(render)],
  });
  const { code, metadata } = await processor.render([
    '公开[^share]', '[hidden]剧透[^secret][^share][/hidden]',
    '[^share]: 共用注释', '[^secret]: 隐藏注释', '![正文](./first.png)',
  ].join('\n\n'), { fileURL: new URL('sample.md', import.meta.url) });
  assert.match(code, /<li id="user-content-fn-secret"><argon-hidden [^>]*data-revealed="false"/);
  const { plainText, hasSpoiler } = articleSummary(fromHtml(code, { fragment: true }), defaults.posts);
  assert.equal(hasSpoiler, true);
  assert.match(plainText, /共用注释/);
  assert.doesNotMatch(plainText, /剧透|隐藏注释/);
  const restored = readArticleMetadata(JSON.parse(JSON.stringify(metadata)));
  assert.equal(restored.firstImage, './first.png');
});

test('Markdown 独立页缓存封面候选，搜索和详情仅为生效封面处理本地尺寸', async (t) => {
  const modules = {
    'astro:assets': `
      export const resized = [];
      export function getImage({ src }) {
        resized.push(src.src);
        return { src: src.src, srcSet: { attribute: 'cover 480w' } };
      }`,
    'astro:content': `
      export const entries = new Map();
      export const defineCollection = (options) => options;
      export const getEntry = (_, id) => entries.get(id);
      export function render() { return { headings: [] }; }
      export function getCollection() { return []; }`,
    'virtual:loaders': 'export function glob() { return { load: ({ store }) => store.set(store.entry) }; }',
  };
  const env = await testEnvironment({
    resolve: { alias: { ...testAliases, 'astro/loaders': 'virtual:loaders' } },
    define: { 'import.meta.env.WORDPRESS': 'false' },
    plugins: [{
      name: 'markdown-covers', enforce: 'pre',
      resolveId(id) { if (Object.hasOwn(modules, id)) return '\0' + id; },
      load(id) { if (id.startsWith('\0')) return modules[id.slice(1)]; },
    }],
  });
  t.after(() => env.close());
  await env.init();
  const { collections } = await env.runner.import('./src/content.config.ts');
  const { entries } = await env.runner.import('astro:content');
  const { resized } = await env.runner.import('astro:assets');
  const { default: config } = await env.runner.import('./src/config/index.ts');
  const { renderPage, loadSearchPages } = await env.runner.import('./src/content-sources/markdown.ts');
  config.posts.autoCover = true;
  const processor = await createMarkdownProcessor({
    syntaxHighlight: false,
    rehypePlugins: [rehypeRaw, () => rehypeArticle(render), () => rehypeArticleMetadata(render)],
  });
  const { metadata } = await processor.render('正文 ![图片](./cover.png)', {
    fileURL: new URL('sample.md', import.meta.url),
  });
  for (const [id, display] of Object.entries({
    normal: {}, enabled: { cover: 'detail' }, hidden: { cover: 'none' }, noAuto: { cover: 'detail', autoCover: false },
  })) {
    // 正文替换成不同的文字，确保详情和检索读取缓存字段，而非重新解析 HTML。
    const entry = {
      id, data: { title: id, display, excerpt: id === 'enabled' ? '手写简介' : undefined },
      assetImports: metadata.localImagePaths,
      rendered: { html: '<p>不应重新解析</p>', metadata: JSON.parse(JSON.stringify(metadata)) },
    };
    await collections.pages.loader.load({
      watcher: {}, config: { root: import.meta.url }, meta: new Map(), generateDigest: JSON.stringify,
      store: { entry, clear() {}, set: (item) => entries.set(id, item) },
    });
    const { data, imageImports } = entries.get(id);
    if (id === 'noAuto') assert.equal(data.cover, undefined);
    else {
      assert.equal(data.cover, './cover.png');
      assert.deepEqual(imageImports, [['cover']]);
      data.cover = { src: '/' + id + '.png' };
    }
  }
  for (const showCover of [false, true]) {
    config.pages.showCover = showCover;
    for (const id of entries.keys()) {
      resized.length = 0;
      const expected = (id === 'normal' && showCover) || id === 'enabled' ? '/' + id + '.png' : undefined;
      const page = await renderPage(id, { posts: [] });
      const [hit] = await loadSearchPages([{ id, href: '/' + id }]);
      assert.equal(page.metrics.wordCount, 2);
      assert.equal(page.excerpt, id === 'enabled' ? '手写简介' : '正文');
      assert.equal(hit.excerpt, page.excerpt);
      assert.equal(hit.plainText, '正文');
      assert.equal(page.cover, expected);
      assert.equal(hit.cover, expected);
      assert.deepEqual(resized, expected ? [expected, expected] : []);
    }
  }
});
