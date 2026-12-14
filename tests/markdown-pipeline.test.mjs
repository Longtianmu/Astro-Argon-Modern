import assert from 'node:assert/strict';
import test from 'node:test';
import { createMarkdownProcessor, rehypeHeadingIds } from '@astrojs/markdown-remark';
import rehypeRaw from 'rehype-raw';
import { rehypeHeadingOutline, rehypeRestoreArticle } from '../src/content-sources/pipeline/rehype-headings.ts';
import { markdownSettings, renderSettings } from '../src/content-sources/pipeline/render-settings.ts';
import { rehypeArticleMedia } from '../src/content-sources/pipeline/rehype-codeblock.ts';
import defaults from '../src/config/site.defaults.json' with { type: 'json' };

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
