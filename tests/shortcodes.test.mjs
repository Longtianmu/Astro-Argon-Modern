import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';

import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { fromHtml } from 'hast-util-from-html';
import rehypeRaw from 'rehype-raw';
import { runnerImport } from 'vite';

import { siteTimeZone } from '../src/config/site.config.ts';

const config = { configFile: false, resolve: { alias: { '@': resolve('src') } } };
const { module: shortcodes } = await runnerImport('./src/content-sources/pipeline/shortcodes/index.ts', config);
const { module: wordpress } = await runnerImport('./src/content-sources/wordpress/html.ts', config);
const { module: summary } = await runnerImport('./src/content-sources/pipeline/summary.ts', config);
const markdown = await createMarkdownProcessor({
  smartypants: false,
  remarkPlugins: [shortcodes.remarkArgonShortcodes],
  rehypePlugins: [rehypeRaw, shortcodes.rehypeArgonShortcodes],
});
const dates = { publishedAt: new Date('2025-12-31T16:00:00Z') };

const sources = {
  Markdown: async (input) => (await markdown.render(input, { frontmatter: dates })).code,
  WordPress: (input) => wordpress.parseArticle(input, 'https://example.org/post/', dates, { posts: [] }).html,
};

for (const [name, render] of Object.entries(sources)) {
  test(name + ' 保留属性内的右方括号、同名嵌套和结尾正文', async () => {
    const html = await render('[collapse title="说明 [1]"]前[collapse]内[/collapse]后[/collapse]尾');
    assert.match(html, /说明 \[1\]/);
    assert.match(html, /<argon-collapse\b.*前.*<argon-collapse\b.*内.*<\/argon-collapse>.*后.*<\/argon-collapse>.*尾/s);
    assert.doesNotMatch(html, /\[\/?collapse/);
  });

  test(name + ' 在不同段落配对容器并保护代码、原文和重复脚注', async () => {
    const html = await render([
      '<p>[alert]前</p>',
      '<p>[alert]内部[/alert]</p>',
      '<p><code>[hr]</code>[noshortcode][hr][/noshortcode]</p>',
      '<p>后[/alert]尾[ref id="a"]注释[/ref][ref id="a"][/ref]</p>',
    ].join(''));
    assert.equal(html.match(/class="argon-alert /g)?.length, 2);
    assert.equal(html.match(/\[hr\]/g)?.length, 2);
    assert.match(html, /后.*尾/s);
    assert.match(html, /href="#argon-ref-src-1-2"/);
    assert.equal(html.match(/class="argon-reference-item"/g)?.length, 1);
  });

  test(name + ' 处理时间轴、友链分隔符、媒体协议与跨年时间', async () => {
    const html = await render([
      '[timeline]2026 | 发布 | 内容[/timeline]',
      '[sfriendlinks]',
      'link|https://example.net|项目主页|简介|ftp://example.net/avatar.png',
      'link|ftp://example.net|无链接|说明',
      '[/sfriendlinks]',
      '[video url="/media/sample.mp4" poster="ftp://example.net/poster.jpg"]',
      '[audio url="ftp://example.net/audio.mp3"]',
      '[post_time format="Y-m-d H:i"]',
    ].join('\n'));
    assert.match(html, /class="argon-timeline-title">发布/);
    assert.match(html, /href="https:\/\/example\.net\/?"/);
    assert.match(html, /class="argon-friend-name">项目主页/);
    assert.match(html, /<div class="argon-friend-card">.*无链接/s);
    assert.match(html, /src="[^"]*\/media\/sample\.mp4"/);
    assert.doesNotMatch(html, /(?:href|src|poster)="ftp:/);
    const expected = new Intl.DateTimeFormat('sv-SE', {
      timeZone: siteTimeZone, dateStyle: 'short', timeStyle: 'short',
    }).format(dates.publishedAt);
    assert.ok(html.includes(expected));
  });
}

test('检索可收录行内代码和整段代码，摘要和阅读统计保持不变', () => {
  const html = '<p>正文 <code>sampleId</code></p><pre><code>runExample()</code></pre><script>ignore()</script>';
  const tree = fromHtml(html, { fragment: true });
  const result = summary.articleSummary(tree, true);
  assert.equal(result.plainText, '正文 sampleId runExample()');
  assert.equal(result.text, '正文');
  assert.deepEqual(result.metrics, summary.articleSummary(tree).metrics);
});

test('Markdown 不跨引用或列表边界吞掉正文', async () => {
  for (const [prefix, tag] of [['> ', 'blockquote'], ['- ', 'ul']]) {
    const html = await sources.Markdown('[alert]开头\n\n' + prefix + '正文[/alert]尾巴\n\n下一段');
    assert.ok(html.includes('<' + tag + '>'));
    assert.match(html, /\[alert\]开头.*正文\[\/alert\]尾巴.*下一段/s);
  }
});

test('WordPress 保留旧折叠框交互和 wpautop 分段的隐藏内容', () => {
  const html = sources.WordPress(
    '<div class="collapse-block collapsed"><div class="collapse-block-title">标题</div>' +
    '<div class="collapse-block-body"><p>[hidden]</p><p>内容</p><p>[/hidden]</p></div></div>',
  );
  assert.match(html, /<details class="collapse-block"><summary[^>]*>标题<\/summary>/);
  assert.match(html, /<argon-hidden[^>]*><p>内容<\/p><\/argon-hidden>/);
});
