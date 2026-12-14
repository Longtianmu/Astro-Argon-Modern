import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { renderToString } from 'katex';
import { runnerImport } from 'vite';
import defaults from '../src/config/site.defaults.json' with { type: 'json' };
import { createRenderContext } from '../src/content-sources/pipeline/render-settings.ts';
import { testAliases, wordpressOrigin } from './fixtures/config.mjs';

const dates = { publishedAt: new Date('2026-01-01T00:00:00Z') };
const html = '<pre><code class="language-js">const value = 1;</code></pre><span class="katex">x^2</span>';

for (const [codeHighlight, codeStyle, math, light, dark] of [
  [false, false, false, 'github-light', 'github-dark'],
  [false, true, true, 'vitesse-light', 'vitesse-dark'],
  [true, false, true, 'one-light', 'one-dark-pro'],
  [true, true, false, 'rose-pine-dawn', 'rose-pine'],
  [true, true, true, 'catppuccin-latte', 'catppuccin-mocha'],
]) {
  test('两种内容源独立控制高亮、代码工具栏与公式 · ' + light + ' / ' + dark, async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'argon-render-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const file = join(dir, 'site.json');
    const codePalettes = { light: { theme: light }, dark: { theme: dark } };
    const posts = { ...defaults.posts, codeHighlight, codeStyle, math, codePalettes };
    writeFileSync(file, JSON.stringify({ ...defaults, posts }));
    const load = async (path) => (await runnerImport('./src/content-sources/' + path + '.ts', {
      configFile: false, envDir: false, resolve: { alias: { ...testAliases, '#argon/site-input': file } },
    })).module;
    const { parseArticle } = await load('wordpress/html');
    const { codeThemes, highlight } = await load('pipeline/highlight');
    const render = createRenderContext({ ...defaults, posts });
    const { argonCodeblockTransformer } = await load('pipeline/rehype-codeblock');
    const { rehypeArticleMedia } = await load('pipeline/rehype-media');
    const renderWP = (body) => parseArticle(body, wordpressOrigin + '/post/', dates, { posts: [] }, undefined, highlight, renderToString);
    const { html: wp, hasMath } = renderWP(html);
    assert.equal(hasMath, math);
    assert.equal(renderWP('<span class="katex-display">y^2</span>').hasMath, math);
    assert.equal(renderWP('<p>KaTeX</p><code>&lt;span class="katex"&gt;</code>').hasMath, false);
    assert.equal(wp.includes('katex-html'), math);
    if (!math) assert.match(wp, />x\^2<\/span>/);
    const processor = await createMarkdownProcessor({
      syntaxHighlight: codeHighlight ? 'shiki' : false,
      shikiConfig: { themes: codeThemes, defaultColor: false, transformers: codeStyle ? [argonCodeblockTransformer(render)] : [] },
      rehypePlugins: [() => rehypeArticleMedia(highlight, render)],
    });
    const md = (await processor.render('```js\nconst value = 1;\n```')).code;
    for (const result of [md, wp]) {
      assert.equal(result.includes('--shiki-light'), codeHighlight);
      assert.equal(result.includes('--shiki-dark'), codeHighlight);
      assert.equal(result.includes('argon-codeblock'), codeStyle);
      if (codeStyle) assert.equal(result.match(/class="line"/g)?.length, 1);
      assert.match(result.replace(/<[^>]+>/g, ''), /const value = 1;/);
    }
  });
}

test('零长度关闭两种自动摘要，保留手写摘要和检索文本', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'argon-excerpt-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const excerptShortcodes of ['text', 'omit']) {
    const file = join(dir, excerptShortcodes + '.json');
    const posts = { ...defaults.posts, excerptLength: 0, excerptShortcodes };
    writeFileSync(file, JSON.stringify({ ...defaults, posts }));
    const { module: { searchFields } } = await runnerImport('./src/content-sources/wordpress/text.ts', {
      configFile: false, envDir: false, resolve: { alias: { ...testAliases, '#argon/site-input': file } },
    });
    const auto = searchFields('<p>正文</p>', dates);
    assert.equal(auto.excerpt, '');
    assert.equal(auto.plainText, '正文');
    assert.equal(searchFields('<p>正文</p>', { ...dates, excerpt: '简介' }).excerpt, '简介');
  }
});
