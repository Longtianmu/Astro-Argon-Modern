import assert from 'node:assert/strict';
import test from 'node:test';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { fromHtml } from 'hast-util-from-html';
import rehypeKatex from 'rehype-katex';
import rehypeRaw from 'rehype-raw';
import remarkMath from 'remark-math';
import { runnerImport } from 'vite';

import siteConfig from '../src/config/index.ts';
import { createRenderContext } from '../src/content-sources/pipeline/render-settings.ts';
import { articleSummary } from '../src/content-sources/pipeline/summary.ts';
import { countCodeLines, countWords, readingMetrics } from '../src/utils/text.ts';
import { testAliases } from './fixtures/config.mjs';

const vite = { configFile: false, envDir: false, resolve: { alias: testAliases } };
const { module: shortcodes } = await runnerImport('./src/content-sources/pipeline/shortcodes/index.ts', vite);
const { module: { rehypeArticle } } = await runnerImport('./src/content-sources/pipeline/rehype-article.ts', vite);
const { module: wpText } = await runnerImport('./src/content-sources/wordpress/text.ts', vite);
const { module: { postOptions } } = await runnerImport('./src/content-sources/display.ts', vite);
const { module: { postMeta, searchCard } } = await runnerImport('./src/content-sources/post-meta.ts', vite);

const render = createRenderContext(siteConfig);
const markdown = await createMarkdownProcessor({
  smartypants: false,
  remarkPlugins: [shortcodes.remarkArgonShortcodes, remarkMath],
  rehypePlugins: [rehypeKatex, rehypeRaw, () => rehypeArticle(render)],
});
const summary = (html, includeCode = false) =>
  articleSummary(fromHtml(html, { fragment: true }), siteConfig.posts, includeCode);

test('汉字（含扩展区）、平片假名与注音逐字计数，不按连续片段双重计入外文词数', () => {
  assert.deepEqual(countWords('连续汉字不再双重计费'), { han: 10, words: 0 });
  assert.deepEqual(countWords('𠮷𠀀'), { han: 2, words: 0 });
  assert.deepEqual(countWords('こんにちは世界 カタカナ ㄅㄆㄇ'), { han: 14, words: 0 });
  assert.deepEqual(countWords('使用React和Vue构建第1章'), { han: 7, words: 3 });
});

test('多语种单词、撇号缩略词、数字版本与代码标识符按词计数并排除纯下划线', () => {
  assert.deepEqual(countWords('café naïve über hànzì cafe\u0301'), { han: 0, words: 5 });
  assert.deepEqual(countWords('Привет мир αβγ δεζ 한국어 단어 مرحبا بالعالم'), { han: 0, words: 8 });
  assert.deepEqual(countWords("don't it’s Long's 'quoted' 'a' 'b'"), { han: 0, words: 6 });
  assert.deepEqual(countWords('3.14159 1,000,000.50 v2.4.0 22.23.4'), { han: 0, words: 4 });
  assert.deepEqual(countWords('(1,2) [1,2,3] 1,2345'), { han: 0, words: 7 });
  assert.deepEqual(countWords('sampleId foo_bar __init__ _x ___ _____'), { han: 0, words: 4 });
  assert.deepEqual(countWords('Array.prototype.map src/config/site.settings.json'), { han: 0, words: 8 });
});

test('行内 code、kbd、samp 纳入字数与时长并保持分词边界，自动摘要仍跳过行内 code', () => {
  for (const html of [
    '甲<code>x</code>乙',
    '<strong>甲</strong><code>x</code>乙',
    '甲<code>x</code><strong>乙</strong>',
    '<p>甲<code>x</code></p><p>乙</p>',
    '甲<kbd>x</kbd>乙',
    '甲<samp>x</samp>乙',
  ]) {
    const result = summary(html, true);
    assert.equal(result.metrics.wordCount, 3, html);
    assert.equal(result.plainText, '甲 x 乙', html);
  }
  assert.equal(summary('<code>foo</code><code>bar</code>').metrics.wordCount, 2);

  const inline = summary('<p>前文<code>getPostDetail</code>中段<code>site.settings.json</code>后文</p>', true);
  // 前文(2) + getPostDetail(1) + 中段(2) + site/settings/json(3) + 后文(2) = 10
  assert.equal(inline.metrics.wordCount, 10);
  assert.equal(inline.metrics.readingMinutes, 6 / 300 + 4 / 160);
  assert.equal(inline.plainText, '前文 getPostDetail 中段 site.settings.json 后文');
  assert.equal(inline.excerptText, '前文 中段 后文');
});

test('pre 代码块词元与中文注释计入总字数，非空代码行单独估算时长，空代码块计零', () => {
  assert.equal(countCodeLines(''), 0);
  assert.equal(countCodeLines(' \n\t\r\n  '), 0);
  assert.equal(countCodeLines('\nconst a = 1;\n\n// 注释\nreturn a;\n'), 3);

  const empty = summary('<p>甲乙</p><pre><code>\n   \n</code></pre>', true);
  assert.equal(empty.metrics.wordCount, 2);
  assert.equal(empty.metrics.readingMinutes, 2 / 300);

  const html = [
    '<p>导言</p>',
    '<figure class="argon-codeblock">',
    '<figcaption class="argon-code-header" data-pagefind-ignore>JS 复制代码</figcaption>',
    '<pre><code>// 计算结果\nconst result = add(1, 2);\n\nreturn result;\n</code></pre>',
    '</figure>',
  ].join('');
  const block = summary(html, true);
  // 导言(2) + 注释“计算结果”(4) + 代码词元(const, result, add, 1, 2, return, result = 7) = 13
  assert.equal(block.metrics.wordCount, 13);
  // 阅读时长：正文 2 汉字按 han 计，代码块仅按 3 个非空行计
  assert.equal(block.metrics.readingMinutes, 2 / 300 + 3 / 20);
  assert.deepEqual(
    readingMetrics('导言', ['// 计算结果\nconst result = add(1, 2);\n\nreturn result;\n'], { han: 200, words: 100, lines: 15 }),
    { wordCount: 13, readingMinutes: 2 / 200 + 3 / 15 },
  );
});

test('KaTeX 公式在 Markdown 与 WordPress 双形态下防粘连、剥离注释与纯排版指令且不重复统计', async () => {
  const tex = String.raw`\begin{aligned} x &= \textcolor{red}{\text{均值}} + \frac{\mathbf{a} + b}{2} + \alpha % 隐藏注释
  \end{aligned}`;
  const mdSource = ['word$x$word', '$$', tex, '$$', '$100\\%$'].join('\n\n');
  const { code: mdHtml } = await markdown.render(mdSource, { frontmatter: {} });
  const mdResult = summary(mdHtml, true);

  // WordPress 预渲染 KaTeX 压平为 <span class="katex">tex</span> 形态
  const dates = { publishedAt: new Date('2026-01-01T00:00:00Z') };
  const wpFromKatex = wpText.searchFields(mdHtml, dates);
  const wpFromRawSpan = summary(
    `<p>word<span class="katex">x</span>word <span class="katex-display">${tex}</span> <span class="katex">100\\%</span></p>`,
    true,
  );

  // word(1) + x(1) + word(1) + x(1) + 均值(2) + a(1) + b(1) + 2(1) + alpha(1) + 100(1) = 11
  assert.equal(mdResult.metrics.wordCount, 11);
  assert.deepEqual(wpFromKatex.metrics, mdResult.metrics);
  assert.deepEqual(wpFromRawSpan.metrics, mdResult.metrics);
  assert.doesNotMatch(mdResult.plainText, /隐藏注释/);
  assert.match(mdResult.plainText, /\\alpha/);
  assert.match(mdResult.plainText, /100\\%/);
});

test('遮罩、hidden、检索忽略区与脚注上标回链不计字数，可见脚注仅统计一次', async () => {
  const { code } = await markdown.render([
    '正文[hidden]剧透内容[/hidden]<span hidden>原生隐藏</span><span data-pagefind-ignore>检索排除</span>',
    '引用甲[ref id="r"]共享脚注[/ref]引用乙[ref id="r"][/ref]说明[^gfm]',
    '[hide_reading_time][/hide_reading_time]',
    '[^gfm]: 标准脚注',
  ].join('\n\n'), { frontmatter: {} });
  const result = summary(code, true);
  assert.equal(result.hasSpoiler, true);
  assert.equal(result.metrics.hideReadingTime, true);
  assert.doesNotMatch(result.plainText, /剧透内容|原生隐藏|检索排除|参考/);
  // 正文(2) + 引用甲(3) + 引用乙(3) + 说明(2) + 共享脚注(4) + 标准脚注(4) = 18
  assert.equal(result.metrics.wordCount, 18);
});

test('列表卡片 searchCard 与详情页 postMeta 共用完全一致的字数与阅读时长', async () => {
  const { code } = await markdown.render('前文 `inlineCode` [ref]脚注内容[/ref]\n\n```js\nconst total = 1 + 2;\n```', {
    frontmatter: {},
  });
  const { metrics } = summary(code, true);
  const post = {
    id: '1',
    articleId: 'md/1',
    dateSegment: '2026-01-01',
    publishedAt: new Date('2026-01-01T00:00:00Z'),
    author: 'Tester',
    title: '统一口径',
    href: '/unified',
    categories: [{ name: '技术', slug: 'tech', href: '/categories/tech' }],
    tags: [],
    display: { simpleMeta: true },
    metrics,
  };
  const listCard = searchCard(post);
  const detailMeta = postMeta(post, postOptions(post), true);
  assert.deepEqual(listCard.visible, detailMeta.visible);
  // 前文(2) + inlineCode(1) + 脚注内容(4) + const/total/1/2(4) = 11 字
  assert.equal(listCard.visible[0].text, '11 字');
});
