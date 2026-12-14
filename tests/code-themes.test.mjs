import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import rehypeRaw from 'rehype-raw';
import { runnerImport } from 'vite';
import { siteConfigPlugin } from '../integrations/site-config.ts';
import { codePreview } from '../scripts/config/code-preview.mjs';
import { resolveCodeThemes } from '../src/config/code-themes.ts';
import { codeThemeOptions } from '../src/config/code-theme-catalog.ts';
import { codePalettes, legacyCodeThemes, legacyPalettes } from '../src/config/code-theme-settings.ts';
import { siteConfigSchema } from '../src/config/schema.ts';
import defaults from '../src/config/site.defaults.json' with { type: 'json' };
import { testAliases, wordpressOrigin } from './fixtures/config.mjs';

const colors = {
  foreground: '#aa0011', background: '#aa0022', keyword: '#aa0033', string: '#aa0044',
  variable: '#aa0055', function: '#aa0066', comment: '#aa0077', commentStyle: 'italic',
};

test('旧预设迁移成独立亮暗两侧，保留原来的换行和行号设置', () => {
  const posts = siteConfigSchema.shape.posts;
  for (const [codeTheme, [light, dark]] of Object.entries(legacyCodeThemes)) {
    const migrated = posts.parse({ codeTheme, codeWrap: 'mobile', codeLineNumbers: false });
    assert.equal(migrated.codePalettes.light.theme, light);
    assert.equal(migrated.codePalettes.dark.theme, dark);
    assert.ok(!('codeTheme' in migrated));
    assert.equal(migrated.codeWrap, 'mobile');
    assert.equal(migrated.codeLineNumbers, false);
    assert.deepEqual(posts.parse(migrated), migrated);
  }
  assert.deepEqual(posts.parse({}).codePalettes, defaults.posts.codePalettes);
  assert.equal(posts.parse({}).codeThemeMode, 'auto');
  assert.equal(posts.parse({}).codeTransparent, false);
  assert.equal(defaults.posts.codeTransparentNumbers, true);
  assert.equal(posts.parse({}).codeTransparentNumbers, true);
  assert.equal(posts.parse({ codeTransparentNumbers: false }).codeTransparentNumbers, false);
});

test('真实 Vite 插件接收 5 组旧预设的原始、混合与已迁移配置，不会用选中主题反向校验原始输入', async () => {
  for (const codeTheme of Object.keys(legacyCodeThemes)) {
    const legacy = { codeTheme };
    const expected = legacyPalettes(codeTheme);
    const themes = await resolveCodeThemes(expected);
    for (const posts of [legacy, { ...defaults.posts, codeTheme }, { codePalettes: expected }]) {
      const config = siteConfigSchema.parse({ ...defaults, posts });
      const { module, dependencies } = await runnerImport('./src/config/index.ts', {
        configFile: false, envDir: false, plugins: [siteConfigPlugin(config, themes)],
      });
      assert.deepEqual(module.siteConfig.posts.codePalettes, expected);
      assert.ok(!('codeTheme' in module.siteConfig.posts));
      assert.ok(!dependencies.some((file) => /\/(?:schema|site-input|code-theme-catalog)\.ts$/.test(file)));
    }
    const { module, dependencies } = await runnerImport('./src/content-sources/pipeline/highlight.ts', {
      configFile: false, envDir: false, plugins: [siteConfigPlugin(siteConfigSchema.parse({ ...defaults, posts: legacy }), themes)],
    });
    assert.deepEqual(module.codeThemes, JSON.parse(JSON.stringify(themes)));
    assert.ok(!dependencies.some((file) => file.endsWith('/code-theme-catalog.ts')));
  }
});

test('内置和 Darcula 主题都能预览，细分语法规则尊重全部自定义色与斜体', async () => {
  assert.ok(codeThemeOptions.some((t) => t.id === 'darcula'));
  assert.ok(codeThemeOptions.some((t) => t.id === 'dracula'));
  for (const { type, id } of codeThemeOptions) {
    const { tokens, swatches } = await codePreview(type, { theme: id, colors });
    for (const [key, value] of Object.entries(swatches)) assert.equal(value.toLowerCase(), colors[key], id + ' ' + key);
    assert.equal(tokens[0][0].fontStyle & 1, 1, id);
  }
  const restored = await codePreview('dark', { theme: 'darcula', colors: {} });
  assert.equal(restored.bg, '#2b2b2b');
  assert.equal(restored.swatches.keyword.toLowerCase(), '#cb7832');
  assert.equal(restored.tokens[0][0].fontStyle & 1, 0);
});

test('自定义主题拒绝错误明暗、缺失主题、外部引用和非法色值', () => {
  const { dark } = codePalettes.shape;
  const tokenColors = [{ scope: 'string', settings: { foreground: '#abcdef' } }];
  for (const input of [
    { theme: 'github-light' }, { theme: 'missing' }, { theme: 'custom' },
    { theme: 'custom', custom: { include: './other.json', tokenColors } },
    { theme: 'custom', custom: { tokenColors: [{ settings: { foreground: 'red' } }] } },
    { theme: 'dark-plus', colors: { background: '#fff' } },
  ]) assert.equal(dark.safeParse(input).success, false);
  const imported = dark.parse({ theme: 'custom', custom: { tokenColors, ignored: 'unrelated' } });
  assert.deepEqual(imported.custom, { tokenColors });
});

test('Markdown 围栏、WordPress 与手写 HTML 共用自选主题、导入规则和未标注语言的底色', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'argon-themes-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'settings.json');
  const palettes = legacyPalettes();
  palettes.light = { theme: 'ayu-light', colors };
  palettes.dark = { theme: 'custom', colors: {}, custom: {
    colors: { 'editor.foreground': '#ccddee', 'editor.background': '#102030' },
    tokenColors: [{ scope: 'string', settings: { foreground: '#ddee99' } }],
  } };
  writeFileSync(file, JSON.stringify({ ...defaults, posts: { ...defaults.posts, codePalettes: palettes, codeStyle: false } }));
  const load = async (path) => (await runnerImport('./src/content-sources/' + path + '.ts', {
    configFile: false, envDir: false, resolve: { alias: { ...testAliases, '#argon/site-input': file } },
  })).module;
  const { highlight, codeThemes } = await load('pipeline/highlight');
  const { parseArticle } = await load('wordpress/html');
  const { rehypeArticleMedia } = await load('pipeline/rehype-codeblock');
  const processor = await createMarkdownProcessor({
    shikiConfig: { themes: codeThemes, defaultColor: false },
    rehypePlugins: [rehypeRaw, () => rehypeArticleMedia(highlight)],
  });
  for (const lang of ['js', '']) {
    const code = 'const name = "Hello";\n\n// note';
    const body = '<pre class="wp-block-code"><code' + (lang ? ' class="language-js"' : '') + '>' + code + '</code></pre>';
    const md = (await processor.render('```' + lang + '\n' + code + '\n```')).code;
    const hand = (await processor.render(body)).code;
    const wp = parseArticle(body, wordpressOrigin + '/post/', { publishedAt: new Date() }, { posts: [] }, undefined, highlight).html;
    for (const output of [md, hand, wp]) {
      assert.doesNotMatch(output, /argon-codeblock/);
      assert.match(output, /--shiki-light-bg:#aa0022/i);
      assert.match(output, /--shiki-dark-bg:#102030/i);
      assert.equal(output.match(/class="line"/g)?.length, 3);
      if (lang) {
        assert.match(output, /--shiki-light:#aa0044/i);
        assert.match(output, /--shiki-dark:#ddee99/i);
        assert.match(output, /--shiki-light-font-style:italic/i);
      }
    }
  }
});

test('原版配色目录和 JetBrains 明暗色保留原名，不覆盖同名 Shiki 配色', async () => {
  const original = codeThemeOptions.filter(({ group }) => group !== 'Shiki');
  assert.equal(original.length, 285);
  assert.equal(original.filter(({ displayName }) => displayName.startsWith('base16/')).length, 176);
  assert.equal(new Set(codeThemeOptions.map(({ id }) => id)).size, codeThemeOptions.length);
  assert.deepEqual(original.filter(({ group }) => group === 'JetBrains').map(({ displayName }) => displayName),
    ['darcula', 'idea', 'intellij-light', 'base16/darcula']);
  for (const { type, id, displayName } of original) {
    assert.equal(id.replace(/^argon:/, ''), displayName);
    assert.ok(codePalettes.shape[type].safeParse({ theme: id }).success, id);
  }
  for (const [type, theme, keyword, comment, bg] of [
    ['light', 'intellij-light', '#0033b3', '#8c8c8c', '#ffffff'],
    ['light', 'idea', '#000080', '#808080', '#ffffff'],
    ['dark', 'darcula', '#cb7832', '#7f7f7f', '#2b2b2b'],
    ['dark', 'base16/darcula', '#cc7832', '#606366', '#2b2b2b'],
  ]) {
    const { swatches } = await codePreview(type, { theme, colors: {} });
    assert.equal(swatches.keyword.toLowerCase(), keyword);
    assert.equal(swatches.comment.toLowerCase(), comment);
    assert.equal(swatches.background.toLowerCase(), bg);
  }
  assert.ok(codeThemeOptions.some(({ id, group }) => id === 'github-dark' && group === 'Shiki'));
  assert.ok(original.some(({ id, displayName }) => id === 'argon:github-dark' && displayName === 'github-dark'));
  const texture = await codePreview('dark', { theme: 'pojoaque.jpg', colors: {} });
  assert.equal(texture.image, 'url("/api/images/code-textures/pojoaque.jpg")');
  assert.equal((await codePreview('dark', { theme: 'gradient-dark', colors: { background: '#233445' } })).image, undefined);
});
