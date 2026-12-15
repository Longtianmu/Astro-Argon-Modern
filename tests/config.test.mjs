import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fromHtml } from 'hast-util-from-html';
import { visit } from 'unist-util-visit';
import { configDiff, editorPayload, loadConfig, validateConfig } from '../scripts/config/config-data.mjs';
import { readingOptions } from '../src/config/reading-options.ts';
import { displaySchema, siteConfigSchema } from '../src/config/schema.ts';
import { resolveSiteConfig, siteConfigPlugin } from '../integrations/site-config.ts';
import { defaultMessages } from '../src/utils/default-messages.ts';
import { themeMessages } from '../src/utils/i18n-messages.ts';
import rawSiteConfig from '../src/config/site.defaults.json' with { type: 'json' };

test('局部配置按字段继承，菜单整组替换，关闭、清空和逐篇规则可往返', () => {
  const patch = {
    site: { title: '测试站', subtitle: '', author: { name: '作者' } },
    theme: { cardRadius: 0, enableAmoledDark: false, presetColors: ['#345678'] },
    navbar: { menus: [{ label: '目录', children: [{ label: '笔记', href: '/notes' }] }] },
    leftbar: { menus: [] },
    posts: {
      readingSpeed: { words: 180 }, showShare: false,
      codePalettes: { dark: { colors: { comment: '#abc123' } } },
    },
    articleOverrides: { 'wp/42': { showToc: false, footerNote: '', outdatedDays: 0 }, 'md/example': {} },
  };
  const original = structuredClone(rawSiteConfig);
  const defaults = siteConfigSchema.parse(rawSiteConfig);
  const { config, storage, warnings } = loadConfig(patch);
  assert.deepEqual(warnings, []);
  assert.equal(storage, 'overrides');
  assert.deepEqual(config.site.author, { ...defaults.site.author, name: '作者' });
  assert.deepEqual(config.posts.readingSpeed, { ...defaults.posts.readingSpeed, words: 180 });
  assert.equal(config.posts.codePalettes.dark.theme, defaults.posts.codePalettes.dark.theme);
  assert.deepEqual(config.posts.codePalettes.light, defaults.posts.codePalettes.light);
  assert.deepEqual(config.navbar.menus, patch.navbar.menus);
  assert.deepEqual(config.leftbar.menus, []);
  assert.deepEqual(configDiff(config, defaults), patch);
  assert.deepEqual(configDiff(defaults, defaults), {});
  config.site.author.avatar = '/new.svg';
  config.posts.codePalettes.light.colors.keyword = '#555555';
  assert.deepEqual(rawSiteConfig, original);
});

test('读取旧文件自动忽略已移除的字段，包括嵌套设置和逐篇规则', () => {
  const input = {
    oldSection: { old: true },
    theme: { primaryColour: '#123456', cardRadius: 7 },
    posts: {
      argonCounting: 1, readingSpeed: { words: 170, old: 100 },
      codePalettes: { dark: { colors: { old: '#abc', keyword: '#123456' } } },
    },
    articleOverrides: { 'wp/42': { old: true, showToc: false } },
  };
  const { config, warnings } = loadConfig(input);
  assert.deepEqual(warnings, [
    'oldSection', 'theme.primaryColour', 'posts.argonCounting', 'posts.readingSpeed.old',
    'posts.codePalettes.dark.colors.old', 'articleOverrides.wp/42.old',
  ].map((path) => `未识别字段 ${path}，已忽略。`));
  assert.deepEqual(configDiff(config, rawSiteConfig), {
    theme: { cardRadius: 7 },
    posts: { readingSpeed: { words: 170 }, codePalettes: { dark: { colors: { keyword: '#123456' } } } },
    articleOverrides: { 'wp/42': { showToc: false } },
  });
  const extra = JSON.parse('{"theme":{"__proto__":{"enabled":true}}}');
  assert.deepEqual(loadConfig(extra).config.theme, rawSiteConfig.theme);
  assert.ok(validateConfig({ ...config, ...extra }).error);
});

test('忽略旧菜单属性时保留分组链接和子项，仍拒绝目标冲突及无效子项', () => {
  const group = { label: '分组', href: '/group', old: true };
  const child = { label: '文章', post: 'wp/42', obsolete: 1 };
  const load = (item) => loadConfig({ navbar: { menus: [{ ...group, children: [item] }] } });
  const { config, warnings } = load(child);
  assert.deepEqual(warnings, [
    '未识别字段 navbar.menus[0].old，已忽略。', '未识别字段 navbar.menus[0].children[0].obsolete，已忽略。',
  ]);
  assert.deepEqual(config.navbar.menus, [
    { label: '分组', href: '/group', children: [{ label: '文章', post: 'wp/42' }] },
  ]);
  assert.ok(load({ ...child, href: '/' }).error);
  assert.ok(load({ ...child, post: 'wp/0' }).error);
});

test('局部覆盖仍须通过对象类型、当前值和合并后的联动校验', () => {
  for (const [input, path] of [
    [null, ''], [[], ''], [{ theme: [] }, 'theme'], [{ site: { author: null } }, 'site.author'],
    [{ posts: { old: 1, readingSpeed: { han: 0 } } }, 'posts.readingSpeed.han'],
    [{ theme: { nightStart: rawSiteConfig.theme.nightEnd } }, 'theme.nightEnd'],
    [{ posts: { codePalettes: { dark: { theme: 'custom' } } } }, 'posts.codePalettes.dark.theme'],
  ]) {
    const result = loadConfig(input);
    assert.ok(result.error);
    assert.equal(result.path, path);
  }
});

test('只读迁移历史滚动模式与字数选项，新提交仍按当前规则校验', () => {
  for (const smoothScroll of ['pulse', 'ease']) {
    const input = structuredClone(rawSiteConfig);
    input.theme.smoothScroll = smoothScroll;
    input.posts.argonCounting = false;
    const { config, storage, warnings } = loadConfig(input);
    assert.ok(warnings.some((text) => text.includes('theme.smoothScroll') && text.includes('native')));
    assert.equal(storage, 'full');
    assert.equal(config.theme.smoothScroll, 'native');
    assert.ok(!('argonCounting' in config.posts));
    assert.equal(input.theme.smoothScroll, smoothScroll);
    assert.equal(input.posts.argonCounting, false);
    assert.ok(validateConfig(input).error);
  }
  assert.ok(loadConfig({ theme: { smoothScroll: 'typo' } }).error);
});

test('正常的路径规范化和导入配色中的额外元数据不会触发配置警告', () => {
  const custom = {
    name: 'Example', type: 'dark', colors: { 'editor.background': '#112233', 'activityBar.background': '#223344' },
    tokenColors: [{ name: 'Example', scope: 'string', settings: { foreground: '#abc' } }],
  };
  const result = loadConfig({
    site: { author: { avatar: 'photo.jpg' } },
    posts: { codePalettes: { dark: { theme: 'custom', custom } } },
  });
  assert.equal(result.config.site.author.avatar, '/photo.jpg');
  assert.deepEqual(result.warnings, []);
  const { warnings } = loadConfig({ 'removed\nfield': { key: 'sensitive-value' } });
  assert.equal(warnings.length, 1);
  assert.doesNotMatch(warnings[0], /sensitive-value|\n/);
});

test('构建采用环境覆盖后的完整地址与内容源，客户端仅获区域设置，文件值保持不变', async () => {
  const file = siteConfigSchema.parse(rawSiteConfig);
  const env = { SITE_URL: 'https://example.invalid/blog/', CONTENT_SOURCE: 'wordpress' };
  const site = resolveSiteConfig(file, env);
  const plugin = siteConfigPlugin(site, {});
  const id = plugin.resolveId('#argon/site-config');
  const load = (ssr) => import('data:text/javascript,' + encodeURIComponent(plugin.load(id, { ssr })));
  const { siteConfig } = await load(true);
  assert.equal(siteConfig.contentSource, 'wordpress');
  assert.equal(siteConfig.site.url, env.SITE_URL);
  assert.deepEqual(Object.keys(await load(false)), ['siteLanguage', 'siteTimeZone']);
  assert.deepEqual(resolveSiteConfig(file, {}), siteConfigSchema.parse(rawSiteConfig));
  assert.throws(() => resolveSiteConfig(file, { CONTENT_SOURCE: 'unknown' }));
  assert.throws(() => resolveSiteConfig(file, { SITE_URL: 'https://example.invalid/?q=1' }));
});

test('Worker 和浏览器都只接收当前站点选定的译文', async () => {
  const config = siteConfigSchema.parse(rawSiteConfig);
  for (const lang of ['zh-CN', 'zh-TW', 'en', 'ru']) {
    config.site.lang = lang;
    const plugin = siteConfigPlugin(config, {});
    const id = plugin.resolveId('#argon/site-messages');
    for (const ssr of [true, false]) {
      const source = plugin.load(id, { ssr });
      const messages = await import('data:text/javascript,' + encodeURIComponent(source));
      assert.deepEqual(Object.keys(messages), ['siteMessages']);
      assert.deepEqual(messages.siteMessages, themeMessages(lang));
    }
  }
});

test('顶栏和侧栏的文章项使用与逐篇设置相同的永久 ID 格式，普通链接仍可直接填写', () => {
  for (const key of ['navbar', 'leftbar']) {
    function parse(post) {
      const menus = [{ label: '分组', children: [{ label: '文章', post }, { label: '地址', href: '/notes' }] }];
      return siteConfigSchema.shape[key].safeParse({ ...rawSiteConfig[key], menus });
    }
    for (const id of ['md/welcome', 'wp/42']) {
      assert.equal(parse(' ' + id + ' ').data.menus[0].children[0].post, id);
    }
    for (const target of ['welcome', 'notes/file', '42', 'wp/0', 'md/']) {
      assert.equal(parse(target).success, false, target);
    }
  }
});

test('自定义 HTML 默认不附带正文样式，站长可以按需开启', () => {
  const site = { ...rawSiteConfig.site, headHtml: '<meta name="example">' };
  assert.equal(site.customHtmlArticleStyles, false);
  delete site.customHtmlArticleStyles;
  assert.equal(siteConfigSchema.shape.site.parse(site).customHtmlArticleStyles, false);
  site.customHtmlArticleStyles = true;
  assert.equal(siteConfigSchema.shape.site.parse(site).customHtmlArticleStyles, true);
});

test('出厂文案与字段回退保持一致，自定义内容不参与默认翻译', () => {
  const { navbar, leftbar, rightbar, posts } = rawSiteConfig;
  const fallback = siteConfigSchema.shape.posts.parse({});
  assert.equal(navbar.searchPlaceholder, defaultMessages.search);
  assert.equal(leftbar.searchPlaceholder, defaultMessages.search);
  assert.equal(rightbar.announcement.title, defaultMessages.announcement);
  for (const config of [posts, fallback]) {
    assert.equal(config.outdatedMessage, defaultMessages.outdated);
    assert.equal(config.donation.message, defaultMessages.donation);
  }
});

test('无须监听端口即可校验配置、定位错项并组装编辑器数据', () => {
  const { config } = validateConfig(rawSiteConfig);
  assert.deepEqual(config, siteConfigSchema.parse(rawSiteConfig));
  const extra = validateConfig({ ...config, extra: true });
  assert.equal(extra.path, '');
  assert.match(extra.error, /无法识别/);
  const invalid = validateConfig({ ...config, site: { ...config.site, url: '' } });
  assert.equal(invalid.path, 'site.url');
  const payload = editorPayload(config, { CONTENT_SOURCE: 'other', WP_CACHE_TTL: '0' });
  assert.equal(payload.apiVersion, 1);
  assert.deepEqual(payload.overrides, { source: 'invalid', cacheTtl: true });
  assert.deepEqual(payload.readingOptions, readingOptions);
  assert.equal(config.contentSource, rawSiteConfig.contentSource);
});

test('阅读编辑器无遗漏或多余的覆盖项，顺序、枚举与范围均与校验规则一致', () => {
  const { metadata, channels, switches, choices, minOutdatedDays, maxExcerptLines, maxTocDepth } = readingOptions;
  const fields = [...Object.keys(switches), ...Object.keys(choices), 'outdatedDays', 'footerNote'];
  assert.deepEqual(fields.sort(), Object.keys(displaySchema.shape).sort());
  for (const [name, values] of Object.entries(choices)) {
    assert.deepEqual(displaySchema.shape[name].unwrap().options, Object.keys(values));
  }
  for (const name of Object.keys(switches)) {
    assert.equal(displaySchema.shape[name].unwrap().type, 'boolean');
  }
  const posts = siteConfigSchema.shape.posts.parse({});
  assert.deepEqual(posts.metaOrder, Object.keys(metadata));
  assert.deepEqual(posts.shareChannels, Object.keys(channels));
  assert.equal(displaySchema.shape.outdatedDays.unwrap().minValue, minOutdatedDays);
  for (const [name, max] of [['tocDepth', maxTocDepth], ['excerptLines', maxExcerptLines]]) {
    assert.equal(siteConfigSchema.shape.posts.safeParse({ [name]: max }).success, true);
    assert.equal(siteConfigSchema.shape.posts.safeParse({ [name]: max + 1 }).success, false);
  }
});

test('配置表单覆盖站点选项，联动条件及下拉选项与校验规则一致', () => {
  const tree = fromHtml(readFileSync(new URL('../scripts/config/index.html', import.meta.url), 'utf8'));
  const { numberLimits, shadowOptions } = editorPayload(rawSiteConfig, {});
  assert.deepEqual(shadowOptions.map(({ value }) => value), siteConfigSchema.shape.theme.shape.cardShadow.unwrap().options);
  const fields = new Map();
  const containers = new Set();
  function schemaAt(path) {
    let field = siteConfigSchema;
    for (const key of path.split('.')) {
      field = field.shape[key];
      assert.ok(field, path);
      while (field.unwrap) field = field.unwrap();
    }
    return field;
  }
  visit(tree, 'element', (node) => {
    const { id, name, dataWhen, dataIs } = node.properties;
    if (id) containers.add(id);
    if (dataWhen) {
      const field = schemaAt(dataWhen);
      for (const value of dataIs?.split(' ') ?? []) assert.ok(field.safeParse(value).success, dataWhen + '=' + value);
    }
    if (!name || !['input', 'textarea', 'select'].includes(node.tagName)) return;
    const field = schemaAt(name);
    fields.set(name, node);
    if (['number', 'range'].includes(node.properties.type)) {
      const { min, max, step } = numberLimits[name];
      assert.equal(node.properties.min, undefined, name);
      assert.equal(node.properties.max, undefined, name);
      assert.equal(field.safeParse(min).success, true, name);
      assert.equal(field.safeParse(min - 1).success, false, name);
      assert.equal(field.safeParse(max).success, true, name);
      assert.equal(field.safeParse(max + 1).success, false, name);
      if (step !== 'any') {
        assert.equal(field.safeParse(min + step).success, true, name);
        assert.equal(field.safeParse(min + step / 2).success, false, name);
      }
    }
    if ('dataReadingChoice' in node.properties) {
      assert.deepEqual(Object.keys(readingOptions.choices[name.split('.')[1]]), field.options, name);
      assert.equal(node.children.length, 0);
    } else if (node.tagName === 'select' && field.options) {
      const values = node.children.filter((child) => child.tagName === 'option').map((option) => option.properties.value);
      assert.deepEqual(values.sort(), [...field.options].sort(), name);
    }
  });
  // 可增删的列表和由服务端下发选项的控件单独绘制。
  const dynamic = {
    'posts.codePalettes': 'code-palettes', 'layout.mode': 'layouts', 'layout.postListColumns': 'post-lists', 'theme.defaultColorMode': 'color-modes',
    'theme.cardShadow': 'card-shadows', 'theme.presetColors': 'palette', 'banner.subtitles': 'banner-subtitle', 'posts.metaOrder': 'meta-order',
    'posts.shareChannels': 'share-order', articleOverrides: 'article-rules', 'navbar.menus': 'navbar-menus',
    'leftbar.menus': 'leftbar-menus', 'leftbar.socialLinks': 'social-links',
    'leftbar.friendLinks': 'friend-links', 'leftbar.tools': 'sidebar-tools',
  };
  function check(value, path) {
    if (dynamic[path]) return assert.ok(containers.has(dynamic[path]), path);
    if (typeof value === 'object' && !Array.isArray(value)) {
      for (const [key, child] of Object.entries(value)) check(child, path ? path + '.' + key : key);
      return;
    }
    const input = fields.get(path);
    assert.ok(input, path);
    if (Array.isArray(value)) assert.ok('dataTerms' in input.properties, path);
    if (path === 'posts.codeWrap') {
      assert.equal(input.tagName, 'select');
      assert.deepEqual(input.children.filter((item) => item.tagName === 'option')
        .map((option) => option.properties.value).sort(), ['false', 'mobile', 'true']);
    } else if (typeof value === 'boolean') assert.equal(input.properties.type, 'checkbox', path);
    if (typeof value === 'number') assert.ok(input.properties.type === 'number' || 'dataNumber' in input.properties, path);
  }
  check(siteConfigSchema.parse(rawSiteConfig), '');
});

test('站长预置颜色和横幅样式保留 Argon 原名、顺序与取值', () => {
  const tree = fromHtml(readFileSync(new URL('../scripts/config/index.html', import.meta.url), 'utf8'));
  const presets = [];
  const gradients = [];
  visit(tree, 'element', (node, _index, parent) => {
    if (parent?.properties?.id === 'theme-presets') {
      assert.equal(node.tagName, 'button');
      assert.equal(node.properties.type, 'button');
      presets.push([node.children[0].value, node.properties.value]);
    }
    if (node.properties.name === 'banner.gradient') {
      const label = parent.children.find((child) => child.tagName === 'span');
      gradients.push([node.properties.value, label.children[0].value]);
    }
  });
  assert.deepEqual(presets.map(([name]) => name),
    ['Argon (默认)', '粉', '水鸭青', '蓝灰', '天蓝', '靛蓝', '橙', '绿', '红', '紫', '黑', '棕']);
  assert.deepEqual(presets.map(([, color]) => color), rawSiteConfig.theme.presetColors);
  assert.deepEqual(gradients, ['primary', 'default', 'dark', 'success', 'info', 'warning', 'danger']
    .map((value, index) => [value, '样式 ' + (index + 1)]));
});

test('代码换行区分全部屏幕、仅窄屏和不换行', () => {
  const posts = siteConfigSchema.shape.posts;
  assert.equal(posts.parse({}).codeWrap, true);
  assert.equal(rawSiteConfig.posts.codeWrap, true);
  for (const codeWrap of [true, false, 'mobile']) {
    assert.equal(posts.parse({ codeWrap }).codeWrap, codeWrap);
  }
  assert.equal(posts.safeParse({ codeWrap: 'false' }).success, false);
});

test('站点图片只接受站内路径和网络地址，路径可以含引号和括号', () => {
  const { site, theme, banner, navbar } = siteConfigSchema.shape;
  const fields = [site.shape.author.shape.avatar, navbar.shape.logo, theme.shape.dayBgImage, theme.shape.nightBgImage, banner.shape.coverImage];
  for (const field of fields) {
    assert.equal(field.parse("covers/O'Brien (1).jpg"), "/covers/O'Brien (1).jpg");
    assert.equal(field.parse('https://example.org/a.png'), 'https://example.org/a.png');
    for (const src of ['ftp://example.org/a.png', 'mailto:avatar', 'data:image/png;base64,AA==', 'data:text/plain,test', 'javascript:']) {
      assert.equal(field.safeParse(src).success, false);
    }
  }
  assert.equal(site.shape.author.shape.avatar.safeParse('').success, false);
  assert.equal(banner.shape.coverImage.parse(''), '');
});

test('限制自定义缓动的横坐标并拒绝非 CSS 曲线', () => {
  const posts = siteConfigSchema.shape.posts;
  for (const value of ['linear', 'ease-in', 'argon', 'cubic-bezier(0, -1, .5, 2)']) {
    assert.equal(posts.parse({ zoomEasing: value }).zoomEasing, value);
  }
  for (const value of ['ease; color: red', 'cubic-bezier(1.2,0,1,0)', 'cubic-bezier(0,0,1)', 'cubic-bezier(0,,1,1)']) {
    assert.equal(posts.safeParse({ zoomEasing: value }).success, false);
  }
});
