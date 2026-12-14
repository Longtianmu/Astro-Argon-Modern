import assert from 'node:assert/strict';
import test from 'node:test';
import { createMarkdownProcessor, rehypeHeadingIds } from '@astrojs/markdown-remark';
import { fromHtml } from 'hast-util-from-html';
import rehypeRaw from 'rehype-raw';
import { runnerImport } from 'vite';
import { wrapTables } from '../src/content-sources/pipeline/hast.ts';
import { rehypeHeadingOutline, rehypeRestoreArticle } from '../src/content-sources/pipeline/rehype-headings.ts';
import { markdownSettings, renderSettings } from '../src/content-sources/pipeline/render-settings.ts';
import { rehypeArticleMedia } from '../src/content-sources/pipeline/rehype-codeblock.ts';
import defaults from '../src/config/site.defaults.json' with { type: 'json' };
import { testAliases } from './fixtures/config.mjs';

const vite = { configFile: false, envDir: false, resolve: { alias: testAliases } };
const { module: shortcodes } = await runnerImport('./src/content-sources/pipeline/shortcodes/index.ts', vite);
const { module: summary } = await runnerImport('./src/content-sources/pipeline/summary.ts', vite);

test('Markdown 将旧主题和 Gutenberg 类名当作普通 HTML，保留文字和首图', async () => {
  const processor = await createMarkdownProcessor({
    syntaxHighlight: false,
    remarkPlugins: [shortcodes.remarkArgonShortcodes],
    rehypePlugins: [
      rehypeRaw, shortcodes.rehypeArgonShortcodes, () => wrapTables,
      () => rehypeArticleMedia(undefined, renderSettings(defaults)),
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
  assert.equal(metadata.frontmatter.argonFirstImage, '/mark.jpg');
  assert.match(summary.articleSummary(fromHtml(code, { fragment: true })).plainText, /文字/);
});

test('Markdown 渲染树排除 hidden 和忽略区域中的脚注', () => {
  const root = fromHtml('<p>导言<span hidden>备注[ref]隐藏脚注[/ref]</span></p>' +
    '<p data-pagefind-ignore>旁注[ref]忽略脚注[/ref]</p>', { fragment: true });
  shortcodes.rehypeArgonShortcodes()(root);
  const { metrics, plainText } = summary.articleSummary(root, true);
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
  assert.deepEqual(markdownSettings(config).overrides, { 'md/test': false });
});

test('正文图片保留显式加载和解码属性，跳过 pre 内图片', async () => {
  for (const lazyImages of [true, false]) {
    const settings = { ...renderSettings(defaults), lazyImages };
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
