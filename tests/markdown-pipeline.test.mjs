import assert from 'node:assert/strict';
import test from 'node:test';
import { createMarkdownProcessor, rehypeHeadingIds } from '@astrojs/markdown-remark';
import rehypeRaw from 'rehype-raw';
import { rehypeHeadingOutline, rehypeRestoreArticle } from '../src/content-sources/pipeline/rehype-headings.ts';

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
