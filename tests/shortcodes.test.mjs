import assert from 'node:assert/strict';
import test from 'node:test';

import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { fromHtml } from 'hast-util-from-html';
import rehypeRaw from 'rehype-raw';
import { runnerImport } from 'vite';

import siteConfig from '../src/config/index.ts';
import { readArticleMetadata, rehypeArticleMetadata } from '../src/content-sources/pipeline/article-metadata.ts';
import { createRenderContext } from '../src/content-sources/pipeline/render-settings.ts';
import { articleSummary } from '../src/content-sources/pipeline/summary.ts';
import { siteTimeZone } from '../src/config/site.config.ts';
import { buildExcerptFromPlain, readingMetrics } from '../src/utils/text.ts';
import { testAliases, wordpressOrigin } from './fixtures/config.mjs';

const config = { configFile: false, envDir: false, resolve: { alias: testAliases } };
const { module: shortcodes } = await runnerImport('./src/content-sources/pipeline/shortcodes/index.ts', config);
const { module: wordpress } = await runnerImport('./src/content-sources/wordpress/html.ts', config);
const { module: { rehypeArticle } } = await runnerImport('./src/content-sources/pipeline/rehype-article.ts', config);
const render = createRenderContext(siteConfig);
const markdown = await createMarkdownProcessor({
  smartypants: false,
  remarkPlugins: [shortcodes.remarkArgonShortcodes],
  rehypePlugins: [rehypeRaw, () => rehypeArticle(render), () => rehypeArticleMetadata(render)],
});
const nativeMarkdown = await createMarkdownProcessor({ smartypants: false, rehypePlugins: [rehypeRaw] });
const dates = { publishedAt: new Date('2025-12-31T16:00:00Z') };

test('同名短代码图标可独立修改，别名共享解析结果且未知名称保留原回退', async () => {
  const { module: { createIconNode } } = await runnerImport('./src/content-sources/pipeline/shortcodes/renderers.ts', config);
  const first = createIconNode('fa fa-heart');
  const original = structuredClone(first);
  first.properties.fill = 'red';
  first.children.length = 0;
  assert.deepEqual(createIconNode('fa-heart'), original);
  const next = createIconNode('fa fa-heart');
  next.children[0].properties.d = 'changed';
  assert.deepEqual(createIconNode('fa-heart'), original);
  assert.equal(createIconNode('fa-unknown-argon-icon'), null);
});

const sources = {
  Markdown: async (input) => (await markdown.render(input, { frontmatter: dates })).code,
  WordPress: (input) => wordpress.parseArticle(input, wordpressOrigin + '/post/', dates, { posts: [] }).html,
};

test('Markdown 未配对的结束行、链接、代码和手写 HTML 按原生解析器输出', async () => {
  for (const source of [
    '> 引用\n[/hidden]\n仍是引用',
    '- 第一行\n[/fold]\n第二行',
    '| 表头 |\n| --- |\n| 单元格 |\n[/alert]\n下一行',
    'https://example.com/abc[/hidden]def',
    '[ref]注释\n\nhttps://example.com/abc[/ref]def',
    '<span>[hidden]</span>\n\nhttps://example.com/abc[/hidden]def',
    '[https://example.com/abc[/hidden]def](https://example.com/abc[/hidden]def)',
    '[标题 [ref]注[/ref]](/a) ![说明 [br]](/image.png)',
    '[hidden](/a) [br][site]\n\n[site]: /post',
    '## 标题[hr]x',
    '<div class="collapse-block"><span class="collapse-block-title">[br]</span></div>',
    '<span class="argon-hidden-text">[label]内容[/label]</span>',
    '<ol class="reference-list"><li>[ref]原文[/ref]</li></ol>',
    '<textarea>[hr]</textarea>',
    '<code><span class="argon-hidden-text">示例</span></code>',
    '`[alert]`\n\n> 内容\n[/alert]\n结尾',
    '```txt\n[collapse]\n```\n\n- 行\n[/collapse]\n续行',
  ]) {
    assert.equal(await sources.Markdown(source), (await nativeMarkdown.render(source)).code, source);
  }
});

test('Markdown 视频可紧跟正文、放在遮罩里，或写在两个手写标签之间', async () => {
  const video = '[video url="https://example.org/1.mp4"/]';
  const html = await sources.Markdown('<span>前</span> ' + video + '中文 <span>后</span>\n\n[hidden]' + video + '[/hidden]');
  assert.match(html, /<span>前<\/span>.*<video .*中文.*<span>后<\/span>/s);
  assert.match(html, /<argon-hidden .*<video .*<\/argon-hidden>/s);
  assert.doesNotMatch(html, /\[video|<a /);
});

test('Markdown 配对遮罩能包住列表、引用、GFM 表格和网址，结尾不吞掉后文', async () => {
  for (const block of ['- 列表', '> 引用', '| 表头 |\n| --- |\n| 表格 |', 'https://example.com']) {
    const html = await sources.Markdown('[spoiler]\n\n' + block + '\n[/spoiler]\n后文');
    assert.match(html, /<argon-hidden [^>]*data-revealed="false".*<\/(?:ul|blockquote|table|p)>.*<\/argon-hidden>\s*<p>后文<\/p>/s);
    assert.equal(articleSummary(fromHtml(html, { fragment: true }), siteConfig.posts, true).plainText, '后文');
  }
});

for (const [name, render] of Object.entries(sources)) {
  const paragraphs = (...items) => name === 'Markdown' ? items.join('\n\n') : items.map((s) => '<p>' + s + '</p>').join('');
  test(name + ' 遮罩保留背景、提示及键盘交互属性', async () => {
    const inputs = ['[hidden type="background" tip="提示"]谜底[/hidden]'];
    if (name === 'WordPress') inputs.push(
      '<span class="argon-hidden-text argon-hidden-text-background" title="提示">谜底</span>',
      '<argon-hidden class="argon-hidden-background" title="提示">谜底</argon-hidden>',
    );
    for (const source of inputs) {
      const html = await render(source);
      assert.match(html, /<argon-hidden [^>]*class="argon-hidden argon-hidden-background"/);
      for (const attr of ['data-revealed="false"', 'role="button"', 'aria-pressed="false"', 'tabindex="0"', 'title="提示"']) {
        assert.ok(html.includes(attr), html);
      }
      assert.doesNotMatch(html, /data-(?:argon|pagefind)-ignore/);
      assert.match(html, /<span>谜底<\/span><\/argon-hidden>/);
    }
  });

  test(name + ' 别名与标准写法输出一致，开始和结束标签须同名', async () => {
    for (const [alias, tag] of [['todo', 'checkbox'], ['hide', 'hidden'], ['spoiler', 'hidden'], ['fold', 'collapse']]) {
      const paired = (key) => '[' + key + ']示例[/' + key + ']';
      assert.equal(await render(paired(alias)), await render(paired(tag)));
      const mixed = '[' + alias + ']示例[/' + tag + ']';
      assert.ok((await render(mixed)).includes(mixed));
    }
  });

  test(name + ' 连写多个媒体短码仍保留各自的网址和属性', async () => {
    const urls = [1, 2, 3].map((n) => 'https://example.org/' + n + '.mp4');
    const html = await render('[/hidden]\n\n' + urls.map((url) => '[video url="' + url + '" width="320"/]').join('\n'));
    assert.deepEqual([...html.matchAll(/<video [^>]*src="([^"]+)"/g)].map((m) => m[1]), urls);
    assert.equal(html.match(/width="320"/g)?.length, 3);
    assert.doesNotMatch(html, /\[video|<a /);
  });

  test(name + ' 进度值缺省为 100，保留小数且限定范围，时间线分行与星期格式一致', async () => {
    for (const [attr, expected] of [['', '100'], [' progress="12.3"', '12.3'], [' value="-3"', '0'], [' progress="140"', '100']]) {
      const html = await render('[progressbar' + attr + ']进度[/progressbar]');
      assert.ok(html.includes('aria-valuenow="' + expected + '"'));
      assert.ok(html.includes('width: ' + expected + '%'));
      assert.ok(html.includes('>' + expected + '%</span>'));
    }
    const html = await render('[timeline]2025/11|第一站|渡轮|栈桥[/timeline]\n\n[post_time format="Y D"][/post_time]');
    assert.match(html, /2025<br>11/);
    assert.match(html, /渡轮<br>栈桥/);
    assert.match(html, /2026 Thu/);
  });

  test(name + ' 保留属性内的右方括号、同名嵌套和结尾正文', async () => {
    const html = await render('[collapse title="说明 [1]"]前[collapse]内[/collapse]后[/collapse]尾');
    assert.match(html, /说明 \[1\]/);
    assert.match(html, /<argon-collapse\b.*前.*<argon-collapse\b.*内.*<\/argon-collapse>.*后.*<\/argon-collapse>.*尾/s);
    assert.doesNotMatch(html, /\[\/?collapse/);
  });

  test(name + ' 折叠面板支持原版灰色、透明和左边框设置，保留展开简写', async () => {
    const grey = await render('[fold color="grey" collapsed="false" showleftborder="true"]正文[/fold]');
    assert.match(grey, /class="argon-collapse argon-sc-grey argon-collapse-bordered" data-open="true"/);
    const plain = await render('[collapse color="none" open showleftborder="false"]正文[/collapse]');
    assert.match(plain, /class="argon-collapse argon-sc-none" data-open="true"/);
    assert.match(await render('[collapse]内容[/collapse]'), /class="argon-collapse argon-sc-indigo" data-open="false"/);
  });

  test(name + ' 在不同段落配对容器并保护代码、原文和重复脚注', async () => {
    const html = await render(paragraphs(
      '[alert]前',
      '[alert]内部[/alert]',
      '<code>[hr]</code>[noshortcode][hr][/noshortcode]',
      '后[/alert]尾[ref id="a"]注释[/ref][ref id="a"][/ref]',
    ));
    assert.equal(html.match(/class="argon-alert /g)?.length, 2);
    assert.equal(html.match(/\[hr\]/g)?.length, 2);
    assert.match(html, /后.*尾/s);
    assert.match(html, /href="#argon-ref-src-1-2"/);
    assert.equal(html.match(/class="argon-reference-item"/g)?.length, 1);
  });

  test(name + ' 强调框按需显示标题和图标，保留提示框、警告框和正文结构', async () => {
    const html = await render(paragraphs(
      '开始[admonition]<strong>重点</strong>[/admonition]',
      '[admonition type="info" title="说明" icon="fa fa-bell"]第一段',
      '第二段[alert color="green"]嵌套[/alert][/admonition]结束',
      '[warning]注意[/warning]',
    ));
    assert.match(html, /<p>开始<\/p><div class="admonition admonition-primary argon-admonition" role="note"><div class="admonition-body"><p><strong>重点<\/strong><\/p>/);
    assert.match(html, /admonition-info argon-admonition" role="note"><div class="admonition-title"><i><svg[^>]*aria-hidden="true".*?<\/i>说明<\/div>/s);
    assert.match(html, /<p>第一段<\/p>\s*<p>第二段<\/p>\s*<div class="argon-alert argon-sc-green".*嵌套.*<p>结束<\/p>/s);
    assert.match(html, /class="argon-alert argon-sc-orange".*argon-alert-title.*注意/s);
    assert.equal(html.match(/class="admonition-title"/g)?.length, 1);
    assert.doesNotMatch(html, /\[\/?(?:admonition|alert|warning)\b/);
  });

  test(name + ' 强调框兼容短代码颜色和 Argon 语义配色，未知颜色回退到主色', async () => {
    for (const [color, expected] of [
      ['indigo', 'primary'], ['green', 'success'], ['red', 'danger'], ['blue', 'info'],
      ['orange', 'warning'], ['black', 'default'], ['grey', 'grey'], ['default', 'default'],
      ['DANGER', 'danger'], ['invalid extra-class', 'primary'],
    ]) {
      const html = await render('[admonition color="' + color + '" type="success"]正文[/admonition]');
      assert.ok(html.includes('class="admonition admonition-' + expected + ' argon-admonition"'));
      assert.doesNotMatch(html, /extra-class|argon-alert|admonition-title|<svg/);
    }
  });

  test(name + ' 合并相同的匿名脚注，保留每个回链和内容相似的独立脚注', async () => {
    const html = await render('甲[ref]<b>注释</b>[/ref]乙[ref]<b>注释</b>[/ref]丙[ref]注释[/ref]');
    assert.equal(html.match(/class="argon-reference-item"/g)?.length, 2);
    assert.equal(html.match(/href="#argon-ref-1"/g)?.length, 2);
    assert.match(html, /href="#argon-ref-src-1-2"/);
    assert.match(html, /href="#argon-ref-src-2-1"/);
    assert.match(html, /class="argon-references-title"[^>]*role="heading"/);
    assert.doesNotMatch(html, /<h[1-6][^>]+argon-references-title/);
    assert.ok(html.indexOf('href="#argon-ref-src-1-2"') < html.indexOf('class="argon-reference-text"'));
  });

  test(name + ' 略过短代码只影响自动摘要，搜索文字和阅读统计不变', async () => {
    const html = await render('首段\n\n[alert]提示内容[/alert]\n\n[admonition]重点内容[/admonition]\n\n末段 <code>demo</code>');
    const tree = fromHtml(html, { fragment: true });
    const full = articleSummary(tree, { ...siteConfig.posts, excerptShortcodes: 'text' }, true);
    const omit = articleSummary(tree, { ...siteConfig.posts, excerptShortcodes: 'omit' }, true);
    assert.match(full.excerptText, /提示内容.*重点内容/);
    assert.equal(omit.excerptText, '首段 末段');
    assert.match(omit.plainText, /提示内容.*重点内容.*demo/);
    assert.deepEqual(omit.metrics, full.metrics);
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

test('首图按实际展开的正文选择，忽略遮罩、头像与脚注，并保留 Astro 的本地资源路径', async () => {
  const { metadata } = await markdown.render([
    '[hidden]<img src="/secret.png">[/hidden]',
    '<img class="argon-friend-avatar" src="/avatar.png">',
    '[ref]<img src="/ref.png">[/ref]',
    '![正文](./first.png)',
    '![随后](/later.png)',
  ].join('\n\n'), { frontmatter: {}, fileURL: new URL('sample.md', import.meta.url) });
  assert.equal(readArticleMetadata(metadata).firstImage, './first.png');
  assert.ok(metadata.localImagePaths.includes('./first.png'));
});

test('自动摘要按码点截取，不拆分非 BMP 文字', () => {
  assert.equal(buildExcerptFromPlain('甲😀乙', 2), '甲😀...');
  assert.equal(buildExcerptFromPlain('甲😀', 2), '甲😀');
});

test('检索可收录行内代码和整段代码，摘要和阅读统计保持不变', () => {
  const html = '<p>正文 <code>sampleId</code></p><pre><code>runExample()</code></pre><script>ignore()</script>';
  const tree = fromHtml(html, { fragment: true });
  const result = articleSummary(tree, siteConfig.posts, true);
  assert.equal(result.plainText, '正文 sampleId runExample()');
  assert.equal(result.text, '正文 sampleId');
  assert.equal(result.excerptText, '正文');
  assert.deepEqual(result.metrics, articleSummary(tree, siteConfig.posts).metrics);
});

test('展开后的脚注去重计数，上标、回链和参考标题不计入阅读字数', async () => {
  const { code, metadata } = await markdown.render('前[ref id="n"]一<strong>二</strong>[/ref]中[ref id="n"][/ref]后', { frontmatter: {} });
  const { metrics, plainText } = articleSummary(fromHtml(code, { fragment: true }), siteConfig.posts);
  assert.equal('sourceCounts' in (readArticleMetadata(metadata) ?? {}), false);
  assert.equal('argon' in metrics, false);
  assert.equal(plainText, '前 中 后 一二');
  assert.equal(metrics.wordCount, 5);
});

test('汉字、单词和代码块分别统计词元与代码行阅读时长', () => {
  const text = '文'.repeat(120) + ' example'.repeat(20);
  const code = 'const total = compute(1, 2);\n'.repeat(4);
  const tree = fromHtml(`<p>${text}</p><pre><code>${code}</code></pre>`, { fragment: true });
  const { metrics } = articleSummary(tree, siteConfig.posts);
  assert.equal('argon' in metrics, false);
  assert.deepEqual(metrics, readingMetrics(text, [code], siteConfig.posts.readingSpeed));
  assert.equal(metrics.wordCount, 160);
  assert.deepEqual(readingMetrics(text, [code], { han: 240, words: 80, lines: 32 }), {
    wordCount: 160,
    readingMinutes: 0.5 + 0.25 + 0.125,
  });
});

test('Markdown 按实际转义的方括号保留字面短代码，未转义的标记仍能跨段配对', async () => {
  const html = await sources.Markdown(String.raw`\[br\] \[br] [br\] \\[br] 中文[br]下一行

\[alert\]原文\[/alert\] **\[hr\]**

[collapse]

\[/collapse\] 仍在里面

[/collapse]`);
  assert.equal(html.match(/class="argon-sc-br"/g)?.length, 2);
  assert.match(html, /\[br\] \[br\] \[br\] \\<br/);
  assert.match(html, /\[alert\]原文\[\/alert\] <strong>\[hr\]<\/strong>/);
  assert.match(html, /<argon-collapse\b.*\[\/collapse\] 仍在里面.*<\/argon-collapse>/s);
  assert.doesNotMatch(html, /argon-escaped-bracket|argon-alert/);
});

test('Markdown 转义不改变链接地址、图片说明、代码和 GFM 表格中的字面值', async () => {
  const html = await sources.Markdown([
    String.raw`[文字 \[br\]](/a\[b\] "标题 \[br\]") ![图\[br\]](/a.jpg)`,
    '', '`[br]`', '', '| 语法 |', '| --- |', String.raw`| \[br\] |`,
  ].join('\n'));
  assert.match(html, /href="\/a%5Bb%5D" title="标题 \[br\]">文字 \[br\]<\/a>/);
  assert.match(html, /alt="图\[br\]"/);
  assert.match(html, /<code>\[br\]<\/code>/);
  assert.match(html, /<td>\[br\]<\/td>/);
  assert.doesNotMatch(html, /argon-escaped-bracket|argon-sc-br/);
});

test('Markdown 同段的链接或裸网址不会使已转义的短代码重新生效', async () => {
  const html = await sources.Markdown([
    String.raw`\[br\] [链接](/post) \[br] [br\] [br] \\[br]`,
    '', String.raw`https://example.org \[br\]`,
    '', String.raw`## \[hr\] [链接](/post)`,
    '', '| 示例 |', '| --- |', String.raw`| \[br\] https://example.org |`,
  ].join('\n'));
  assert.match(html, /\[br\] <a href="\/post">链接<\/a> \[br\] \[br\] <br class="argon-sc-br"> \\<br/);
  assert.match(html, /<a href="https:\/\/example.org">https:\/\/example.org<\/a> \[br\]<\/p>/);
  assert.match(html, /<h2[^>]*>\[hr\] <a href="\/post">链接<\/a><\/h2>/);
  assert.match(html, /<td>\[br\] <a href="https:\/\/example.org"/);
  assert.equal(html.match(/class="argon-sc-br"/g)?.length, 2);
  assert.doesNotMatch(html, /argon-escaped-bracket|argon-sc-hr/);
});

test('Markdown 仍能重组被裸网址拆开的短代码属性和闭合标记', async () => {
  const html = await sources.Markdown([
    String.raw`\[br\] [video url= https://example.org/watch.mp4 poster="/pic"] \[br\]`,
    '', String.raw`[hide]https://example.org[/hide] \[/hide\]`,
  ].join('\n'));
  assert.match(html, /<video [^>]*src="https:\/\/example.org\/watch.mp4"[^>]*poster="\/pic"/);
  assert.match(html, /<argon-hidden [^>]*><a href="https:\/\/example.org">https:\/\/example.org<\/a><\/argon-hidden> \[\/hide\]/);
  assert.equal(html.match(/\[br\]/g)?.length, 2);
  assert.doesNotMatch(html, /argon-escaped-bracket|argon-sc-br/);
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

test('WordPress 源站 HTML 的链接文字仍可包含行内徽章', () => {
  const html = sources.WordPress('<p><a href="/notes">[label]说明[/label]</a></p>');
  assert.match(html, /<a href="\/notes"><span class="argon-label [^"]*">说明<\/span><\/a>/);
});

test('WordPress 保留 Argon 已渲染的友链、懒加载头像和附加链接，过滤无关类和远程样式', () => {
  const html = wordpress.parseArticle(`
    <div class="wp-block-column"><div class="friend-links friend-links-style1 friend-links-style1-square">
      <div class="row"><div class="link col-md-6"><div class="card friend-link-container">
        <img class="friend-link-avatar bg-gradient-secondary" src="data:image/gif;base64,AA==" data-src="/avatar.jpg" onerror="bad()">
        <div class="friend-link-content">
          <div class="friend-link-title title"><a target="_blank" href="https://blog.invalid/">博客</a></div>
          <div class="friend-link-description">简介</div>
          <div class="friend-link-links">
            <a href="https://code.invalid/"><i class="fa fa-github"></i></a>
            <a href="https://blog.invalid/" style="float:right"><i class="fa fa-angle-right"></i></a>
          </div>
        </div>
      </div></div></div>
    </div></div>`, wordpressOrigin + '/friends/', dates, { posts: [] }, {
    origin: new URL(wordpressOrigin), href: (url) => '/proxy' + url.pathname,
  }).html;
  assert.match(html, /class="friend-links friend-links-style1 friend-links-style1-square"/);
  assert.match(html, /class="friend-link-container"/);
  assert.match(html, /<img class="friend-link-avatar" src="\/proxy\/avatar.jpg"[^>]*data-no-preview/);
  assert.match(html, /class="friend-link-content"/);
  assert.match(html, /class="friend-link-title"><a [^>]*rel="noopener noreferrer">博客/);
  assert.match(html, /class="friend-link-description">简介/);
  assert.match(html, /class="friend-link-links".*href="https:\/\/code.invalid\/"[^>]*aria-label="博客 · github"/s);
  assert.match(html, /aria-label="前往博客"><i class="fa-angle-right"><svg/);
  assert.doesNotMatch(html, /class="(?:row|card|link)"|col-md|bg-gradient|onerror|style=|data-src|base64/);
});

test('WordPress 兼容无头像、封面和分组简易友链，不保留任意友链类或危险地址', () => {
  const html = sources.WordPress(`
    <div class="friend-links friend-links-style2 friend-links-style2-big friend-links-extra">
      <div class="row"><div class="link"><div class="friend-link-container no-avatar">
        <div class="friend-link-content"><div class="friend-link-title"><a href="javascript:bad()">无头像</a></div></div>
      </div></div></div>
    </div>
    <div class="friend-links-simple">
      <div class="friend-category-title">分组</div>
      <div class="row"><div class="link"><div class="card"><div class="d-flex">
        <div class="friend-link-avatar"><a href="/"><div class="icon">新</div></a></div>
        <div><div class="friend-link-title"><a href="/">新站</a></div><p class="friend-link-description">简介</p></div>
      </div></div></div></div>
    </div>`);
  assert.match(html, /class="friend-links friend-links-style2 friend-links-style2-big"/);
  assert.match(html, /class="friend-link-container".*<a>无头像<\/a>/s);
  assert.match(html, /class="friend-links-simple".*class="friend-category-title">分组.*class="friend-link-avatar".*新站/s);
  assert.match(html, /<p class="friend-link-description">简介<\/p>/);
  assert.doesNotMatch(html, /friend-links-extra|javascript:|<img/);
});

for (const [name, render] of Object.entries(sources)) {
  test(name + ' 支持单张友链与四种分组样式，保留原有紧凑网格', async () => {
    const single = await render('[friend name="示例" url="https://example.org" desc="介绍" avatar="/icon.jpg" /]');
    assert.match(single, /class="friend-links friend-links-style1"/);
    assert.match(single, /<img [^>]*src="[^"]*\/icon.jpg"[^>]*data-no-preview/);
    assert.match(single, /<a [^>]*href="https:\/\/example.org\/?"[^>]*>示例<\/a>/);
    assert.match(single, /aria-label="前往示例"/);
    assert.doesNotMatch(single, /<h3|\[friend/);
    for (const style of ['1', '1-square', '2', '2-big']) {
      const html = await render([
        '[friendlinks style="' + style + '"]',
        'category|推荐',
        'link|https://blog.invalid|博客|测试||fa-github|https://code.invalid',
        'link|https://other.invalid|另一站|一句话|/pic.png',
        '[/friendlinks]',
      ].join('\n'));
      assert.ok(html.includes('friend-links-style' + style));
      assert.equal(html.match(/class="friend-link-container"/g)?.length, 2);
      assert.equal(html.match(/class="friend-link-avatar"/g)?.length, 1);
      assert.match(html, /href="https:\/\/code.invalid\/?"[^>]*aria-label="博客 · github"/);
      assert.match(html, />推荐<\/h3>/);
    }
    assert.match(await render('[friendlinks]link|/|首页[/friendlinks]'), /class="argon-friend-card"/);
    const invalid = await render('[friendlinks style="2"]link|ftp://bad.invalid|名称|简介|javascript:bad|fa-link|javascript:bad[/friendlinks]');
    assert.doesNotMatch(invalid, /href=|src=|javascript:|ftp:/);
  });
}

test('原版 Argon 已展开的时间轴、徽章、任务和进度条复用本地组件', () => {
  const html = sources.WordPress(`
    <div class="argon-timeline"><div class="argon-timeline-node">
      <div class="argon-timeline-time">2026<br>12</div>
      <div class="argon-timeline-card card shadow-sm">
        <div class="argon-timeline-title">项目</div>
        <div class="argon-timeline-content"><a href="/docs">文档</a>
          <span class="badge badge-success badge-pill"><strong onclick="bad()">完成</strong></span>
        </div>
      </div>
    </div></div>
    <div class="shortcode-todo custom-checkbox inline">
      <input type="checkbox" checked class="custom-control-input">
      <label class="custom-control-label"><span>检查</span></label>
    </div>
    <div class="progress-wrapper" id="p">
      <div class="progress-info"><div class="progress-label"><span>进度</span></div>
      <div class="progress-percentage"><span>60%</span></div></div>
      <div class="progress"><div class="progress-bar bg-danger" style="width:99%;position:fixed"></div></div>
    </div>`);
  assert.match(html, /class="argon-timeline-item"><div class="argon-timeline-dot"/);
  assert.match(html, /class="argon-timeline-time">2026<br>12/);
  assert.match(html, /class="argon-timeline-content"><a href="\/docs">文档/);
  assert.match(html, /class="argon-label argon-sc-green argon-label-pill"><strong>完成/);
  assert.match(html, /class="argon-checkbox is-checked is-inline" role="checkbox" aria-checked="true".*检查/s);
  assert.match(html, /class="argon-progressbar argon-sc-red" role="progressbar" aria-valuenow="60"[^>]*id="wp-p"/);
  assert.match(html, /style="width: 60%"/);
  assert.doesNotMatch(html, /onclick|fixed|99%|custom-control|badge-success/);
});

test('Gutenberg、已展开组件与文本短码共存，清洗后保留富文本与内部链接', () => {
  const html = sources.WordPress(`
    <div class="wp-block-columns"><div class="wp-block-column">
      <p class="wp-block-paragraph">普通段落 [label color="green"]文本[/label]</p>
      <div class="wp-block-argon-progressbar progress-wrapper">
        <div class="progress-info"><div class="progress-label"><span><a href="#p">详情</a><script>bad()</script></span></div>
          <div class="progress-percentage"><span>120%</span></div></div>
        <div class="progress"><div class="progress-bar" style="width:120%;background-color:#12abef;position:fixed"></div></div>
      </div>
      <p>[timeline]<br>2026|标题|内容<br>[/timeline]</p>
    </div></div>`);
  assert.match(html, /class="wp-block-paragraph">普通段落 <span class="argon-label argon-sc-green">文本/);
  assert.match(html, /class="argon-progressbar argon-sc-indigo wp-block-argon-progressbar".*aria-valuenow="100"/);
  assert.match(html, /style="--sc-color: #12abef"/);
  assert.match(html, /href="#wp-p">详情/);
  assert.match(html, /class="argon-timeline-title">标题/);
  assert.doesNotMatch(html, /bad\(|position:|120%|script>/);
});

test('普通 WordPress 无需主题信息，未知结构和示例代码保留内容', () => {
  const result = sources.WordPress(`
    <figure class="wp-block-image"><img src="/pic.jpg" onerror="bad()"></figure>
    <div class="progress-wrapper"><p>普通内容</p></div>
    <span class="badge">作者</span><div data-argon-component="label">文本</div>
    <code><span class="badge badge-info">示例</span>[friend url="/"]</code>
    <p>[unknown]其他插件[/unknown]</p><script>bad()</script>`);
  assert.match(result, /wp-block-image.*src="https:\/\/wordpress.invalid\/pic.jpg"/);
  assert.match(result, /普通内容.*作者.*文本.*示例.*\[friend url="\/"\].*\[unknown\]其他插件/s);
  assert.doesNotMatch(result, /argon-|friend-links|onerror|<script|bad\(/);
});

for (const [name, render] of Object.entries(sources)) {
  test(name + ' 选项卡支持跨段正文、默认项、嵌套短码和禁用脚本时阅读', async () => {
    const html = await render([
      '[tabs]', '[tab title="甲"]第一段', '', '第二段[/tab]',
      '[tab title="乙" active][label]徽章[/label][/tab]', '[/tabs]',
    ].join('\n'));
    assert.match(html, /class="argon-tabs".*class="argon-tab-title">甲.*第一段.*第二段/s);
    assert.match(html, /class="argon-tab argon-tab-selected".*乙.*class="argon-label .*徽章/s);
    assert.doesNotMatch(html, /\[\/?tabs?| hidden/);
  });

  test(name + ' hide_reading_time 只隐藏阅读时间，代码示例不生效', async () => {
    const html = await render('测试[hide_reading_time][/hide_reading_time]');
    const result = articleSummary(fromHtml(html, { fragment: true }), siteConfig.posts);
    assert.equal(result.metrics.hideReadingTime, true);
    assert.equal(result.metrics.wordCount, 2);
    assert.doesNotMatch(html, /\[hide_reading_time/);
    const code = await render('<code>[hide_reading_time]</code>');
    assert.doesNotMatch(code, /data-hide-reading-time/);
  });
}

test('Gutenberg 选项卡按链接配对，保留活动项、原始锚点、子区块和正文清洗', () => {
  const input = `<div class="wp-block-argon-tabpanel argon-tabpanel">
    <div class="tabpanel-header nav-wrapper"><ul class="nav nav-pills nav-fill">
      <li class="nav-item"><a class="nav-link" id="a-tab" href="#a">说明</a></li>
      <li class="nav-item"><a class="nav-link active" id="b-tab" href="#b">示例</a></li>
    </ul></div>
    <div class="tabpanel-body card"><div class="tab-content">
      <div class="tab-pane active show" id="b"><p>[label color="red"]示例内容[/label]</p></div>
      <div class="tab-pane" id="a"><a href="#b" onclick="bad()">查看</a><script>bad()</script></div>
    </div></div></div>`;
  const html = sources.WordPress(input);
  assert.match(html, /class="wp-block-argon-tabpanel argon-tabs"/);
  assert.match(html, /class="argon-tab" id="wp-a".*id="wp-a-tab">说明.*href="#wp-b">查看/s);
  assert.match(html, /class="argon-tab argon-tab-selected" id="wp-b".*示例.*argon-sc-red.*示例内容/s);
  assert.doesNotMatch(html, /bad\(|onclick|<script/);
  const broken = sources.WordPress(input.replace('href="#a"', 'href="#missing"'));
  assert.doesNotMatch(broken, /class="argon-tab"/);
  assert.match(broken, /示例内容.*查看/s);
});

test('Argon REST 脚注从属性恢复富文本，过滤不受信任的内容，与手写脚注各自去重', () => {
  const note = `&lt;strong onclick='bad()'&gt;注释&lt;/strong&gt;&lt;a href='/docs'&gt;说明&lt;/a&gt;&lt;script&gt;bad()&lt;/script&gt;`;
  const marker = (n) => `<sup class="reference" id="ref_8_${n}" data-content="${note}"><a class="reference-link" href="#ref_8">[8]</a></sup>`;
  const html = sources.WordPress(`<p>甲${marker(1)}乙[ref id="ref_8"]手写[/ref]丙${marker(2)}</p>`);
  assert.equal(html.match(/class="argon-reference-item"/g)?.length, 2);
  assert.equal(html.match(/<strong>注释<\/strong>/g)?.length, 1);
  assert.match(html, /href="\/docs">说明/);
  assert.match(html, /href="#argon-ref-src-1-2"/);
  assert.match(html, /id="argon-ref-2".*手写/s);
  assert.doesNotMatch(html, /onclick|<script|bad\(|data-content/);
  const hidden = sources.WordPress(`<span class="argon-hidden-text">${marker(1)}</span>`);
  assert.doesNotMatch(hidden, /class="argon-references"/);
});

test('源站已有完整脚注列表时仅调整链接和样式，不重复输出', () => {
  const html = sources.WordPress(`
    <sup class="reference" id="ref_1_1" data-content="冗余"><a class="reference-link" href="#ref_1">[1]</a></sup>
    <div class="reference-list-container"><ol class="reference-list"><li id="ref_1">
      <a class="reference-list-backlink" href="#ref_1_1">^</a>现有注释
    </li></ol></div>`);
  assert.match(html, /argon-ref-link" href="#wp-ref_1"/);
  assert.match(html, /argon-ref-back" href="#wp-ref_1_1"/);
  assert.match(html, /id="wp-ref_1".*现有注释/s);
  assert.doesNotMatch(html, /冗余|argon-ref-src/);
});

test('原版警示框、提示块、剧透、GitHub 后端信息和视频属性经过清洗仍可用', () => {
  const html = sources.WordPress(`
    <div class="alert alert-danger"><span class="alert-inner--icon"><i class="fa fa-bell"></i></span><span class="alert-inner--text">错误</span></div>
    <div class="admonition admonition-info"><div class="admonition-title" style="background-color:#11223333">标题</div><div class="admonition-body">正文</div></div>
    <span class="argon-hidden-text argon-hidden-text-background" title="提示">剧透</span>
    <div class="github-info-card github-info-card-mini" data-author="user" data-project="repo" data-getdata="backend" data-stars="45"><span class="github-info-card-stars"></span></div>
    <video width="640" autoplay controls><source src="/sample.mp4"></video>`);
  assert.match(html, /class="alert alert-danger".*fa-bell"><svg.*错误/s);
  assert.match(html, /class="admonition-title" style="background-color:#11223333"/);
  assert.match(html, /<argon-hidden class="argon-hidden argon-hidden-background"[^>]+title="提示"/);
  assert.match(html, /<argon-github class="github-info-card github-info-card-mini".*data-stars="45"/);
  assert.match(html, /<video width="640" autoplay controls muted playsinline><source src="https:\/\/wordpress.invalid\/sample.mp4"/);
});
