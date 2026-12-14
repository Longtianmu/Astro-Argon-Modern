import assert from 'node:assert/strict';
import test from 'node:test';
import { createMarkdownProcessor, rehypeHeadingIds } from '@astrojs/markdown-remark';
import { fromHtml } from 'hast-util-from-html';
import { toHtml } from 'hast-util-to-html';
import { toText } from 'hast-util-to-text';
import { visit } from 'unist-util-visit';
import rehypeRaw from 'rehype-raw';
import { runnerImport } from 'vite';
import { wrapTables } from '../src/content-sources/pipeline/hast.ts';
import { rehypeHeadingOutline, rehypeRestoreArticle } from '../src/content-sources/pipeline/rehype-headings.ts';
import { createRenderContext, markdownAutoCover, markdownSettings, renderSettings } from '../src/content-sources/pipeline/render-settings.ts';
import { rehypeArticleMedia } from '../src/content-sources/pipeline/rehype-media.ts';
import { readArticleMetadata } from '../src/content-sources/pipeline/article-metadata.ts';
import { articleSummary } from '../src/content-sources/pipeline/summary.ts';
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
      () => rehypeArticleMedia(undefined, render),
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
    rehypePlugins: [rehypeRaw, () => rehypeArticle(render)],
  });
  const frontmatter = Object.freeze({ title: '原文', __argon: Object.freeze({ firstImage: '/fake.png' }) });
  const { metadata } = await processor.render('正文', { frontmatter });
  assert.deepEqual(Object.keys(metadata.frontmatter).sort(), ['__argon', 'title']);
  assert.equal(metadata.frontmatter.title, '原文');
  assert.equal(readArticleMetadata(metadata).firstImage, undefined);
  assert.equal(readArticleMetadata(metadata).sourceCounts.han, 2);
  assert.deepEqual(frontmatter, { title: '原文', __argon: { firstImage: '/fake.png' } });
});

test('Markdown 渲染树排除 hidden 和忽略区域中的脚注', () => {
  const root = fromHtml('<p>导言<span hidden>备注[ref]隐藏脚注[/ref]</span></p>' +
    '<p data-pagefind-ignore>旁注[ref]忽略脚注[/ref]</p>', { fragment: true });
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
    'codeLineNumbers', 'codeTransparentNumbers', 'lazyImages', 'referenceTitle', 'autoCover']) {
    const next = structuredClone(config);
    const section = ['timeZone', 'lang'].includes(key) ? next.site : next.posts;
    section[key] = typeof section[key] === 'boolean' ? !section[key] : 'changed';
    assert.notDeepEqual(markdownSettings(next), original, key);
  }
  config.posts.excerptLength = 123;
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

test('大纲属性替换后仍将 Astro 生成的唯一锚点写回原始富文本标题', async () => {
  const replaceProperties = () => (outline) => {
    for (const heading of outline.children) heading.properties = { ...heading.properties };
  };
  const processor = await createMarkdownProcessor({
    syntaxHighlight: false,
    rehypePlugins: [rehypeRaw, rehypeHeadingOutline, replaceProperties, rehypeHeadingIds, rehypeRestoreArticle],
  });
  const { code, metadata } = await processor.render([
    '## A', '<h2 data-pagefind-ignore>A</h2>', '## A',
    '<h3 id="custom" class="original"><em>指定</em></h3>', '## Final <img src="/image.jpg"> text',
  ].join('\n\n'));
  const slugs = ['a', 'a-1', 'custom', 'final--text'];
  assert.deepEqual(metadata.headings.map(({ slug }) => slug), slugs);
  assert.deepEqual([...code.matchAll(/<h\d [^>]*id="([^"]+)"/g)].map((match) => match[1]), slugs);
  assert.match(code, /<h2 data-pagefind-ignore="">A<\/h2>/);
  assert.match(code, /class="original"><em>指定<\/em>/);
  assert.match(code, /Final <img src="\/image.jpg"> text/);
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

test('摘要的速度、短代码策略和原版口径只取本次传入的选项', () => {
  const root = fromHtml('<p>正文</p><div class="argon-alert">提示</div>', { fragment: true });
  const settings = { readingSpeed: { han: 200, words: 100, lines: 10 }, argonCounting: false, excerptShortcodes: 'omit' };
  const a = articleSummary(root, settings);
  const b = articleSummary(root, defaults.posts);
  assert.equal(a.excerptText, '正文');
  assert.equal(b.excerptText, '正文 提示');
  assert.equal(a.metrics.readingMinutes, 4 / 200);
  assert.equal(b.metrics.readingMinutes, 4 / defaults.posts.readingSpeed.han);
  assert.equal(a.metrics.argon, undefined);
  assert.equal(b.metrics.argon.list.han, 4);
  assert.deepEqual(articleSummary(root, settings), a);
});

test('可见与遮罩段落共用脚注仍可检索，仅在遮罩内引用的脚注保持隐藏', async () => {
  const processor = await createMarkdownProcessor({
    remarkPlugins: [shortcodes.remarkArgonShortcodes],
    rehypePlugins: [rehypeRaw, () => rehypeArticle(render)],
  });
  const { code, metadata } = await processor.render([
    '公开[^share]', '[hidden]剧透[^secret][^share][/hidden]',
    '[^share]: 共用注释', '[^secret]: 隐藏注释', '![正文](./first.png)',
  ].join('\n\n'), { fileURL: new URL('sample.md', import.meta.url) });
  assert.match(code, /<li id="user-content-fn-secret"><argon-hidden [^>]*data-pagefind-ignore/);
  const { plainText, hasSpoiler } = articleSummary(fromHtml(code, { fragment: true }), defaults.posts);
  assert.equal(hasSpoiler, true);
  assert.match(plainText, /共用注释/);
  assert.doesNotMatch(plainText, /剧透|隐藏注释/);
  const restored = readArticleMetadata(JSON.parse(JSON.stringify(metadata)));
  assert.equal(restored.firstImage, './first.png');
  assert.equal(restored.sourceCounts.han, 4);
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
    rehypePlugins: [rehypeRaw, () => rehypeArticle(render)],
  });
  const { code, metadata } = await processor.render('正文 ![图片](./cover.png)', {
    fileURL: new URL('sample.md', import.meta.url),
  });
  for (const [id, display] of Object.entries({
    normal: {}, enabled: { cover: 'detail' }, hidden: { cover: 'none' }, noAuto: { cover: 'detail', autoCover: false },
  })) {
    const entry = {
      id, data: { title: id, display }, assetImports: metadata.localImagePaths,
      rendered: { html: code, metadata: JSON.parse(JSON.stringify(metadata)) },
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
      assert.deepEqual(page.metrics.argon.source, readArticleMetadata(metadata).sourceCounts);
      assert.equal(page.cover, expected);
      assert.equal(hit.cover, expected);
      assert.deepEqual(resized, expected ? [expected, expected] : []);
    }
  }
});
