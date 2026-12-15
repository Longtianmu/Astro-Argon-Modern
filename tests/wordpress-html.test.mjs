import assert from 'node:assert/strict';
import test from 'node:test';

import { runnerImport } from 'vite';

import { testAliases, wordpressOrigin } from './fixtures/config.mjs';

const config = { configFile: false, envDir: false, resolve: { alias: testAliases } };
const { module: text } = await runnerImport('./src/content-sources/wordpress/text.ts', config);
const { module: wordpress } = await runnerImport('./src/content-sources/wordpress/html.ts', config);
const dates = { publishedAt: new Date('2026-01-01T00:00:00Z') };

function render(html) {
  const card = text.parsePreview(html, dates);
  const search = text.searchFields(html, dates);
  const detail = wordpress.parseArticle(html, wordpressOrigin + '/post/', dates, { posts: [] });
  assert.equal(card.excerpt, detail.excerpt);
  assert.equal(search.excerpt, detail.excerpt);
  assert.deepEqual(search.metrics, card.metrics);
  assert.deepEqual(card.metrics, detail.metrics);
  return { ...detail, plainText: search.plainText };
}

test('WordPress 识别旧版 pre.code、Gutenberg 代码与标准 HTML 代码，保留普通排版和禁用高亮的块', () => {
  const { html, plainText } = render(
    '<pre id="old" class="code">old &lt; 5<br>next</pre>' +
    '<pre id="editor" class="wp-block-code">gutenberg()</pre>' +
    '<pre><code class="language-js">newCode()</code></pre>' +
    '<pre class="wp-block-preformatted">  列一    列二</pre>' +
    '<pre class="code no-hljs">原文</pre>' +
    '<pre><code class="language-js no-hljs">asText()</code></pre>',
  );
  assert.equal(html.match(/data-code-action=/g)?.length, 15);
  assert.equal(html.match(/class="argon-codeblock wrap-lines"/g)?.length, 3);
  assert.match(html, /data-code-lang="TEXT".*id="wp-old"/s);
  assert.match(html, /data-code-lang="TEXT".*id="wp-editor"/s);
  assert.match(html, /data-code-lang="JS"/);
  assert.match(html, /<pre class="wp-block-preformatted">  列一    列二<\/pre>/);
  assert.match(html, /<pre class="code no-hljs">原文<\/pre>/);
  assert.match(html, /<pre><code class="language-js no-hljs">asText\(\)<\/code><\/pre>/);
  assert.equal(plainText, 'old < 5 next gutenberg() newCode() 列一 列二 原文 asText()');
});

test('Gutenberg 表格沿用原有滚动容器，普通表格仅包装一次', () => {
  const table = '<table><tbody><tr><td>一</td></tr></tbody></table>';
  const { html } = render('<figure class="wp-block-table">' + table + '</figure>' + table);
  assert.equal(html, '<figure class="wp-block-table argon-table-scroll">' + table + '</figure>' +
    '<div class="argon-table-scroll">' + table + '</div>');
});

test('原主题已渲染和未展开的进度条使用相同的百分比、宽度与读屏数值', () => {
  const legacy = (value) => '<div class="progress-wrapper">' +
    '<div class="progress-info"><div class="progress-label">完成</div>' +
    '<div class="progress-percentage"><span>' + value + '%</span></div></div>' +
    '<div class="progress"><div class="progress-bar bg-success" style="width:75%"></div></div></div>';
  const { html } = render(legacy('100') + legacy('12.3') +
    '<p>[progressbar]完成[/progressbar]</p><p>[progressbar progress="12.3"]进度[/progressbar]</p>');
  for (const pattern of [/aria-valuenow="([\d.]+)"/g, /style="width: ([\d.]+)%"/g, /class="argon-progressbar-value">([\d.]+)%/g]) {
    assert.deepEqual(Array.from(html.matchAll(pattern), (match) => match[1]), ['100', '12.3', '100', '12.3']);
  }
});

test('Gutenberg 封面优先保留已有背景媒体，旧版 section 只补背景图且不带入远程样式', () => {
  const { html } = render(
    '<div class="wp-block-cover" style="background-image:url(/old.jpg)">' +
      '<img class="wp-block-cover__image-background" data-src="/current.jpg" width="480">' +
      '<div class="wp-block-cover__inner-container"><img src="/article.jpg"></div></div>' +
    '<figure class="wp-block-cover" data-bg="/poster.jpg">' +
      '<video class="wp-block-cover__video-background" src="/clip.mp4"></video></figure>' +
    '<section class="wp-block-cover" style="color:red;background-image:url(/section.jpg)">封面</section>',
  );
  assert.equal(html.match(/wp-block-cover__image-background/g)?.length, 2);
  assert.match(html, /current\.jpg/);
  assert.match(html, /width="480"/);
  assert.match(html, /article\.jpg/);
  assert.match(html, /clip\.mp4/);
  assert.match(html, /<section class="wp-block-cover"><img [^>]*section\.jpg/);
  assert.doesNotMatch(html, /old\.jpg|poster\.jpg|style=/);
});

test('WordPress 正文图片保留显式解码和首屏加载指令', () => {
  const { html } = render('<img src="/first.jpg" loading="eager" decoding="sync"><img src="/second.jpg">');
  assert.match(html, /first\.jpg" loading="eager" decoding="sync"/);
  assert.match(html, /second\.jpg" loading="lazy" decoding="async"/);
});

test('原生 hidden 在组件重排前移除，同时保留可展开的 Argon 剧透', () => {
  const result = render(
    '<p>导言<span hidden>备注</span><custom-tag HIDDEN="false">备注</custom-tag></p>' +
    '<div hidden><h2>备注</h2>[ref]备注[/ref]</div><pre><code hidden>备注</code></pre>' +
    '<span class="badge badge-success" hidden>备注</span><argon-hidden>剧透</argon-hidden>',
  );
  assert.doesNotMatch(result.html, /备注|argon-references/);
  assert.match(result.html, /<argon-hidden\b.*剧透/);
  assert.deepEqual(result.headings, []);
  assert.equal(result.metrics.wordCount, 2);
  assert.equal(result.plainText, '导言');
  assert.equal(result.excerpt, '导言');
  assert.equal(text.renderedExcerpt('<p>导言<span hidden>备注</span></p>', dates), '导言');
});

test('远程遮罩保留清理后的富文本，忽略预设交互状态和隐藏标题', () => {
  const result = render('<p>导言</p><argon-hidden data-argon-ignore data-revealed="true" tabindex="3">' +
    '<h2>答案</h2><em>谜底</em></argon-hidden>');
  assert.match(result.html, /<argon-hidden [^>]*data-revealed="false"[^>]*><h2>答案<\/h2><em>谜底<\/em>/);
  assert.doesNotMatch(result.html, /tabindex="3"|data-revealed="true"/);
  assert.deepEqual(result.headings, []);
  assert.equal(result.excerpt, '导言');
  assert.equal(result.plainText, '导言');
});

test('旧主题的遮罩在摘要、搜索、标题、字数和首图提取前生效，表情也不作封面', () => {
  const body = '<p>导言</p><div class="argon-hidden-text argon-hidden-text-background" title="提示">' +
    '<h2>谜底</h2><img src="/secret.jpg">[ref]注释[/ref]</div>' +
    '<img class="wp-smiley" src="/emoji.png"><img src="/article.jpg">';
  const info = { ...dates, excerpt: '导言谜底…' };
  const card = text.parsePreview(body, info);
  const search = text.searchFields(body, info);
  const detail = wordpress.parseArticle(body, wordpressOrigin + '/post/', info, { posts: [] },
    undefined, undefined, undefined, true);
  for (const result of [card, search, detail]) {
    assert.equal(result.excerpt, '导言');
    assert.equal(result.metrics.wordCount, 2);
  }
  assert.equal(card.firstImage, '/article.jpg');
  assert.equal(text.parsePreview(body, info, false).firstImage, undefined);
  assert.equal(search.firstImage, card.firstImage);
  assert.equal(detail.firstImage, wordpressOrigin + card.firstImage);
  assert.equal(search.plainText, '导言');
  assert.deepEqual(detail.headings, []);
  assert.match(detail.html, /<argon-hidden [^>]*argon-hidden-background[^>]*title="提示"/);
  assert.doesNotMatch(detail.html, /argon-references/);
});

test('截断的剧透和附加的阅读全文链接不进入列表、详情或搜索，普通手写摘要保留', () => {
  const body = '<p>开头[hidden]谜底是海鸥[/hidden]</p>';
  for (const [source, expected] of [
    ['开头谜底是海… <a href="/post/">阅读全文</a>', '开头'],
    ['导读谜底是', '开头'],
    ['简介谜… <a href="/post/">Read more →</a>', '开头'],
    ['猜一猜谜底', '猜一猜谜底'],
    ['手写简介', '手写简介'],
  ]) {
    const info = { ...dates, excerpt: text.renderedExcerpt(source, dates) };
    assert.equal(text.parsePreview(body, info).excerpt, expected);
    assert.equal(wordpress.parseArticle(body, wordpressOrigin + '/post/', info, { posts: [] }).excerpt, expected);
    const { metrics, ...fields } = text.searchFields(body, info);
    assert.deepEqual(fields, { excerpt: expected, plainText: '开头' });
    assert.deepEqual(metrics, text.parsePreview(body, info).metrics);
  }
});

test('检索排除标记保留可见文字，排除标题、组件、脚注与未知容器中的文字', () => {
  const result = render(
    '<p>导言<span data-argon-ignore>备注</span></p>' +
    '<aside data-pagefind-ignore="all"><h2>旁注</h2>[ref]注释[/ref]</aside>' +
    '<span class="badge badge-info" data-argon-ignore>标签</span>' +
    '<p data-argon-ignore>[alert]不计入统计[/alert]</p>',
  );
  assert.match(result.html, /备注.*旁注.*注释.*标签.*不计入统计/s);
  assert.match(result.html, /data-argon-ignore="all"/);
  assert.doesNotMatch(result.html, /data-pagefind-ignore|argon-references/);
  assert.deepEqual(result.headings, []);
  assert.equal(result.metrics.wordCount, 2);
  assert.equal(result.plainText, '导言');
  assert.equal(result.excerpt, '导言');
});

test('REST 上标和已渲染的完整脚注均只统计一次脚注文字', () => {
  const marker = '<sup class="reference" id="ref_1_1" data-content="脚注&lt;span hidden&gt;备注&lt;/span&gt;">' +
    '<a class="reference-link" href="#ref_1">[1]</a></sup>';
  const list = '<ol class="reference-list"><li id="ref_1">' +
    '<a class="reference-list-backlink" href="#ref_1_1">返回</a>脚注</li></ol>';
  for (const suffix of ['', list]) {
    const result = render('<p>导言' + marker + '</p>' + suffix);
    assert.equal(result.metrics.wordCount, 4);
    assert.equal(result.plainText, '导言 脚注');
    assert.doesNotMatch(result.html, /备注/);
    assert.equal(result.html.match(/脚注/g)?.length, 1);
  }
});

test('手写片段可指向本篇生成的脚注与重复引用位置，不改变缺失目标和外链的规则', () => {
  const { html } = render(
    '<p><a href="#argon-ref-1">脚注</a><a href="#argon-ref-src-1-2">第二处</a>' +
    '<a href="#argon-ref-%31">编码脚注</a>' +
    '<a href="#argon-ref-2">没有这条</a><a href="https://example.org/#argon-ref-1">外链</a>' +
    '[ref id="a"]注释[/ref]和[ref id="a"][/ref]</p>',
  );
  assert.match(html, /href="#argon-ref-1">脚注/);
  assert.match(html, /href="#argon-ref-src-1-2">第二处/);
  assert.match(html, /href="#argon-ref-%31">编码脚注/);
  assert.match(html, /id="argon-ref-src-1-2"/);
  assert.match(html, /id="argon-ref-1"/);
  assert.match(html, /href="#wp-argon-ref-2">没有这条/);
  assert.ok(html.includes('href="https://example.org/#argon-ref-1">外链'));
});

test('手写片段优先采用作者同名锚点，自动生成的脚注链接与回链仍互相指向', () => {
  const { html } = render(
    '<p><a href="#argon-ref-1">标题</a><a href="#argon-ref-src-1-1">段落</a>[ref]注释[/ref]</p>' +
    '<h2 id="argon-ref-1">章节</h2><p id="argon-ref-src-1-1">正文</p>' +
    '<p><a href="#argon-ref-2">具名锚点</a><a name="argon-ref-2"></a>[ref]另一条[/ref]</p>',
  );
  assert.match(html, /href="#wp-argon-ref-1">标题/);
  assert.match(html, /href="#wp-argon-ref-src-1-1">段落/);
  assert.match(html, /href="#wp-argon-ref-2">具名锚点/);
  assert.match(html, /class="argon-ref-link" href="#argon-ref-1"/);
  assert.match(html, /class="argon-ref-back" href="#argon-ref-src-1-1"/);
});

test('脚注中的富文本和代码保留可见部分，子节点的排除标记不影响旁边的文字', () => {
  const note = '&lt;strong&gt;脚注&lt;/strong&gt;&lt;span data-argon-ignore&gt;备注&lt;/span&gt;' +
    '&lt;code&gt;sampleId&lt;/code&gt;&lt;span hidden&gt;隐藏的脚注&lt;/span&gt;';
  const result = render('<p>导言<sup class="reference" id="ref_1_1" data-content="' + note + '">' +
    '<a class="reference-link" href="#ref_1">[1]</a></sup></p>' +
    '<pre><code data-argon-ignore>备注</code></pre>' +
    '<pre><code><span hidden>隐藏的代码</span>run()<br>return <span data-argon-ignore>备注</span>42</code></pre>');
  assert.equal(result.metrics.wordCount, 8);
  assert.equal(result.plainText, '导言 脚注 sampleId run() return 42');
  assert.match(result.html, /<strong>脚注<\/strong>.*备注.*<code>sampleId<\/code>/s);
  assert.doesNotMatch(result.html, /隐藏的脚注|隐藏的代码/);
  assert.doesNotMatch(result.excerpt, /备注|sampleId|run\(\)/);
});

test('Gutenberg 视频只保留已知播放地址，链接文案不参与检索或阅读时长', () => {
  const result = render(`<figure class="wp-block-embed"><div class="wp-block-embed__wrapper">
    <iframe src="https://www.youtube-nocookie.com/embed/Ab_cd-12345?autoplay=1" onload="bad()"></iframe>
    <iframe data-src="//player.bilibili.com/player.html?bvid=BV1xx411c7mD&amp;autoplay=1"></iframe>
    <iframe src="https://player.vimeo.com/video/123"></iframe>
    <iframe src="https://player.vimeo.com.invalid/video/123"></iframe>
    <iframe src="https://user@www.youtube.com/embed/123"></iframe>
    <iframe src="javascript:bad()">未知</iframe>
  </div><figcaption>说明</figcaption></figure>`);
  assert.equal(result.html.match(/<a /g)?.length, 3);
  assert.equal(result.html.match(/rel="noopener noreferrer"/g)?.length, 3);
  assert.match(result.html, /href="https:\/\/www.youtube.com\/watch\?v=Ab_cd-12345"/);
  assert.match(result.html, /href="https:\/\/www.bilibili.com\/video\/BV1xx411c7mD"/);
  assert.match(result.html, /href="https:\/\/vimeo.com\/123"/);
  assert.doesNotMatch(result.html, /iframe|autoplay|bad\(|未知|\.invalid|user@/);
  assert.equal(result.metrics.wordCount, 2);
  assert.equal(result.plainText, '说明');
  assert.equal(result.excerpt, '说明');
});
