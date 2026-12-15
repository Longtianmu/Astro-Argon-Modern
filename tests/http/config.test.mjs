import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { runnerImport } from 'vite';

import { createConfigServer } from '../../scripts/config/server.mjs';
import { readingOptions } from '../../src/config/reading-options.ts';
import { siteConfigSchema, siteFileSchema } from '../../src/config/schema.ts';
import { defaultsFile, readSiteFile } from '../../src/config/site-files.ts';
import rawSiteConfig from '../../src/config/site.defaults.json' with { type: 'json' };
import { appPassword, wordpressOrigin } from '../fixtures/config.mjs';

async function setup(t, { readEnv, initial = rawSiteConfig, fresh = false, baseFile } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'argon-config-'));
  const file = join(dir, 'site.settings.json');
  if (!fresh) writeFileSync(file, JSON.stringify(initial));
  const server = createConfigServer({ file, baseFile, readEnv });
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    rmSync(dir, { recursive: true, force: true });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  const origin = `http://127.0.0.1:${server.address().port}`;
  const url = origin + '/api/config';
  const read = () => readFileSync(file, 'utf8');
  const response = await fetch(url);
  assert.equal(response.status, 200);
  const etag = response.headers.get('etag');
  assert.ok(etag);
  const { config, storage, apiVersion, placeholders, readingOptions: options } = await response.json();
  assert.deepEqual(options, readingOptions);
  assert.equal(apiVersion, 1);
  assert.deepEqual(placeholders, { bing: '--bing--', hitokoto: '--hitokoto--' });
  assert.deepEqual(config, siteFileSchema.parse(initial));
  if (fresh) assert.equal(existsSync(file), false);
  else assert.equal(read(), JSON.stringify(initial));
  const save = (value, headers = {}) => fetch(url, {
    method: 'PUT',
    headers: { origin, 'content-type': 'application/json', 'if-match': etag, ...headers },
    body: typeof value === 'string' ? value : JSON.stringify(value),
  });
  return { origin, url, dir, file, read, etag, config, storage, save };
}

test('首次只存差异，编辑器与构建入口读取同一份局部配置，恢复默认后清除差异', async (t) => {
  const { file, config, storage, save, read, url } = await setup(t, { fresh: true });
  assert.equal(storage, 'overrides');
  const next = structuredClone(config);
  next.site.author.name = '新作者';
  next.posts.showToc = false;
  next.navbar.menus = [];
  const response = await save(next, { 'x-config-storage': 'overrides' });
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(read()), {
    site: { author: { name: '新作者' } }, posts: { showToc: false }, navbar: { menus: [] },
  });
  const reopened = await fetch(url);
  assert.equal(reopened.headers.get('etag'), response.headers.get('etag'));
  const data = await reopened.json();
  assert.equal(data.storage, 'overrides');
  assert.deepEqual(data.config, next);
  const { module: blog } = await runnerImport('./src/config/index.ts', {
    configFile: false, envDir: false, resolve: { alias: { '#argon/site-input': file } },
  });
  assert.deepEqual(blog.default, next);
  const restored = await save(config, { 'if-match': reopened.headers.get('etag') });
  assert.equal(restored.status, 200);
  assert.deepEqual(JSON.parse(read()), {});
  assert.deepEqual((await (await fetch(url)).json()).config, config);
});

test('可在完整文件与差异文件之间切换，清空可选字段和删除逐篇规则不会复活旧值', async (t) => {
  const initial = structuredClone(rawSiteConfig);
  initial.navbar.brandText = '旧导航';
  initial.rightbar.announcement.icon = 'fa fa-home';
  initial.articleOverrides = { 'wp/12': { showToc: false } };
  const { config, storage, save, read, url } = await setup(t, { initial });
  assert.equal(storage, 'full');
  assert.equal((await save(config, { 'x-config-storage': 'bad' })).status, 400);
  assert.deepEqual(JSON.parse(read()), initial);
  delete config.navbar.brandText;
  delete config.rightbar.announcement.icon;
  delete config.articleOverrides['wp/12'];
  const compact = await save(config, { 'x-config-storage': 'overrides' });
  assert.equal(compact.status, 200);
  assert.deepEqual(JSON.parse(read()), {});
  assert.deepEqual((await (await fetch(url)).json()).config, config);
  const full = await save(config, { 'x-config-storage': 'full', 'if-match': compact.headers.get('etag') });
  assert.equal(full.status, 200);
  assert.deepEqual(JSON.parse(read()), config);
  assert.equal((await (await fetch(url)).json()).storage, 'full');
});

test('默认文件改动会更新继承值，并阻止旧标签页固化过期的默认设置', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'argon-defaults-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const baseFile = join(dir, 'site.defaults.json');
  const base = structuredClone(rawSiteConfig);
  writeFileSync(baseFile, JSON.stringify(base));
  const { config, save, file, read, url } = await setup(t, { baseFile, fresh: true });
  const overrides = { theme: { cardRadius: 0 } };
  writeFileSync(file, JSON.stringify(overrides));
  const previous = await fetch(url);
  const draft = (await previous.json()).config;
  assert.equal(draft.site.title, config.site.title);
  base.site.title = '改动后的默认名称';
  base.theme.cardRadius = 10;
  writeFileSync(baseFile, JSON.stringify(base));
  const result = await save(draft, { 'if-match': previous.headers.get('etag'), 'x-config-storage': 'overrides' });
  assert.equal(result.status, 412);
  assert.deepEqual(JSON.parse(read()), overrides);
  const changed = (await (await fetch(url)).json()).config;
  assert.equal(changed.site.title, base.site.title);
  assert.equal(changed.theme.cardRadius, 0);
});

test('首次读取仓库默认值，保存时才生成个人设置，不改动默认文件', async (t) => {
  const defaults = readFileSync(defaultsFile, 'utf8');
  const { file, config, save, url } = await setup(t, { fresh: true });
  assert.equal(readSiteFile(file).path, defaultsFile);
  assert.equal((await save(config)).status, 200);
  assert.equal(readSiteFile(file).path, file);
  const next = { ...config, site: { ...config.site, title: '个人设置' } };
  writeFileSync(file, JSON.stringify(next));
  assert.equal((await save(config)).status, 412);
  assert.deepEqual((await (await fetch(url)).json()).config, next);
  assert.equal(readFileSync(defaultsFile, 'utf8'), defaults);
});

test('只有横幅背景图保留每日一图占位符，保存后仍可再次读取', async (t) => {
  const { config, save, url, read } = await setup(t);
  config.banner.coverImage = '  --bing--  ';
  config.theme.dayBgImage = '--bing--';
  config.theme.nightBgImage = '--bing--';
  const response = await save(config);
  assert.equal(response.status, 200);
  const saved = (await (await fetch(url)).json()).config;
  assert.equal(saved.banner.coverImage, '--bing--');
  assert.equal(JSON.parse(read()).banner.coverImage, '--bing--');
  // 页面背景仍按普通站内相对路径处理，不调用必应。
  assert.equal(saved.theme.dayBgImage, '/--bing--');
  assert.equal(saved.theme.nightBgImage, '/--bing--');
  assert.equal(siteConfigSchema.shape.banner.shape.coverImage.parse('/--bing--'), '/--bing--');
});

test('已有个人配置损坏时提示错误，不用默认值覆盖', async (t) => {
  const { file, url, read, save, config } = await setup(t, { fresh: true });
  writeFileSync(file, '{');
  assert.equal((await fetch(url)).status, 500);
  assert.equal((await save(config)).status, 412);
  assert.equal(read(), '{');
});

test('编辑 WordPress 读取方式时只写 Astro 站点配置，不连接源站或修改环境文件', async (t) => {
  const request = globalThis.fetch;
  const calls = [];
  t.mock.method(globalThis, 'fetch', (url, init) => {
    calls.push([init?.method ?? 'GET', url]);
    assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/api\/config$/);
    return request(url, init);
  });
  const { url, dir, config, save, read } = await setup(t, {
    readEnv: () => ({ CONTENT_SOURCE: 'wordpress', WP_ORIGIN: wordpressOrigin }),
  });
  const envFile = join(dir, '.env');
  const original = `CONTENT_SOURCE=wordpress\nWP_ORIGIN=${wordpressOrigin}\n`;
  writeFileSync(envFile, original);
  const next = structuredClone(config);
  next.wordpress.navigation = 'local';
  next.wordpress.media = 'proxy';
  next.wordpress.homepage = 'posts';
  next.search.includePages = false;
  next.navbar.menus = [{ label: '本地页面', href: '/about' }];
  assert.equal((await save(next)).status, 200);
  assert.deepEqual(calls, [['GET', url], ['PUT', url]]);
  assert.deepEqual(JSON.parse(read()), next);
  assert.equal(readFileSync(envFile, 'utf8'), original);
  assert.deepEqual(readdirSync(dir).sort(), ['.env', 'site.settings.json']);
});

test('配置服务保存的文件能由博客的实际配置入口读取，环境覆盖不写入文件', async (t) => {
  const { file, config, save } = await setup(t, {
    readEnv: () => ({ CONTENT_SOURCE: 'wordpress', WP_CACHE_TTL: '0' }),
  });
  config.contentSource = 'markdown';
  config.site.title = '配置页验收';
  config.theme.primaryColor = '#414dc3';
  config.layout.mode = 'triple';
  config.posts.footerNote = '本地测试附言';
  config.wordpress.cacheTtl = 95;
  const response = await save(config);
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).overrides, { source: 'wordpress', cacheTtl: true });

  // 只替换 JSON 路径。让 Vite 重新加载正式入口、读取文件并执行站点校验。
  const { module: blog } = await runnerImport('./src/config/index.ts', {
    configFile: false,
    envDir: false,
    resolve: { alias: { '#argon/site-input': file } },
  });
  assert.deepEqual(blog.default, config);
});

test('可选设置省略时与首次启动一致，保存指定的文章选项后其余仍用默认值', async (t) => {
  const initial = structuredClone(rawSiteConfig);
  delete initial.posts;
  delete initial.pages;
  delete initial.articleOverrides;
  delete initial.theme.nightStart;
  delete initial.theme.nightEnd;
  delete initial.navbar.mode;
  delete initial.search;
  delete initial.wordpress.homepage;
  delete initial.theme.defaultFont;
  delete initial.theme.cardShadow;
  delete initial.leftbar.enableSearch;
  delete initial.leftbar.showStats;
  delete initial.footer.text;
  delete initial.rightbar.showAnnouncement;
  delete initial.rightbar.recentPostsCount;
  const { config, save, read, url } = await setup(t, { initial });
  assert.deepEqual(config, siteConfigSchema.parse(rawSiteConfig));

  const posts = { cover: 'detail', showListTags: false, tocDepth: 3, readingSpeed: { han: 420 } };
  const saved = await save({ ...initial, posts });
  assert.equal(saved.status, 200);
  const expected = {
    ...config,
    posts: { ...config.posts, ...posts, readingSpeed: { han: 420, words: 160, lines: 20 } },
  };
  assert.deepEqual((await saved.json()).config, expected);
  assert.deepEqual(JSON.parse(read()), expected);
  assert.deepEqual((await (await fetch(url)).json()).config, expected);
});

test('保存后可重新读取配置，旧标签页不能覆盖新版本', async (t) => {
  const { url, read, etag, config, save } = await setup(t);
  const next = structuredClone(config);
  next.site.title += ' · 本地测试';
  next.navbar.menus.push({ label: '专题', children: [{ label: '归档', href: '/archives' }] });
  const saved = await save(next);
  assert.equal(saved.status, 200);
  assert.deepEqual((await saved.json()).config, next);
  const updated = saved.headers.get('etag');
  assert.ok(updated && updated !== etag);
  const text = read();
  assert.deepEqual(JSON.parse(text), next);
  assert.equal((await save(config)).status, 412);
  assert.equal(read(), text);
  const reopened = await fetch(url);
  assert.equal(reopened.headers.get('etag'), updated);
  assert.deepEqual((await reopened.json()).config, next);
});

test('旧完整配置中的废弃字段不阻断站点和配置页，只有保存时才清理原文件', async (t) => {
  const initial = structuredClone(rawSiteConfig);
  initial.dev = { enableTestSwitcher: true };
  initial.posts.entryAnimation = true;
  initial.posts.readingSpeed.oldSpeed = 100;
  initial.removed = { ignored: '旧数据' };
  initial.theme.smoothScroll = 'pulse';
  const { config, storage, file, save, read, url } = await setup(t, { initial });
  assert.equal(storage, 'full');
  assert.deepEqual(config, siteConfigSchema.parse(rawSiteConfig));
  const { warnings } = await (await fetch(url)).json();
  assert.equal(warnings.length, 5);
  assert.ok(warnings.some((message) => message.includes('posts.readingSpeed.oldSpeed')));
  assert.doesNotMatch(warnings.join(' '), /旧数据/);
  const log = t.mock.method(console, 'warn', () => {});
  const { module: blog } = await runnerImport('./src/config/index.ts', {
    configFile: false, envDir: false, resolve: { alias: { '#argon/site-input': file } },
  });
  assert.deepEqual(blog.default, config);
  assert.equal(log.mock.callCount(), 1);
  const [message] = log.mock.calls[0].arguments;
  assert.match(message, /配置警告.*site\.settings\.json/);
  for (const warning of warnings) assert.ok(message.includes(warning));
  assert.doesNotMatch(message, /旧数据/);
  assert.deepEqual(JSON.parse(read()), initial);
  assert.equal((await save({ ...config, removed: true })).status, 422);
  assert.deepEqual(JSON.parse(read()), initial);
  const updated = await save(config);
  assert.equal(updated.status, 200);
  assert.deepEqual((await updated.json()).warnings, []);
  assert.deepEqual((await (await fetch(url)).json()).warnings, []);
  assert.deepEqual(JSON.parse(read()), config);
});

test('保存未启用的功能时保留其参数、首页排除项和逐篇偏好', async (t) => {
  const { config, read, save, url } = await setup(t);
  Object.assign(config.theme, { clientNavigation: false, pageAnimation: false, smoothScroll: 'instant' });
  Object.assign(config.banner, { size: 'hide', height: 477, enableTyping: false, typingInterval: 175 });
  Object.assign(config.navbar, { mask: true, enableSearch: false, collapseSearch: false });
  Object.assign(config.layout, { postListColumns: 'masonry-auto', masonryGap: 0, wideWidth: 1800 });
  Object.assign(config.posts, {
    simpleMeta: false, simpleMetaScope: 'detail', relatedCount: 0, relatedOrder: 'asc',
    imageViewer: false, imageMode: 'zoom', imageIdle: 0, imageZoom: 'double', zoomScale: 0.875,
    lazyImages: false, lazyPlaceholder: 'pulse', lazyThreshold: 0, pangu: true,
    excludeCategories: ['生活', 'photo, notes'], excludeTags: ['demo'], archiveView: 'cards',
  });
  Object.assign(config.rightbar, { showAnnouncement: false, announcementPosition: 'left' });
  config.articleOverrides = { 'md/example': { simpleMetaScope: 'both', hideReadingScope: 'time' } };
  assert.equal((await save(config)).status, 200);
  assert.deepEqual(JSON.parse(read()), config);
  assert.deepEqual((await (await fetch(url)).json()).config, config);
});

test('拒绝无效配置和格式错误的请求，保留原文件', async (t) => {
  const { read, config, save } = await setup(t);
  const original = read();
  assert.equal((await save({ ...config, pagination: { pageSize: 0 } })).status, 422);
  assert.equal((await save({ ...config, theme: { ...config.theme, smoothScroll: 'pulse' } })).status, 422);
  assert.equal((await save({ ...config, site: { ...config.site, timeZone: 'Mars/Olympus' } })).status, 422);
  assert.equal((await save({ ...config, leftbar: { ...config.leftbar, archiveUrl: 'file:///tmp/' } })).status, 422);
  assert.equal((await save({ ...config, unknown: true })).status, 422);
  assert.equal((await save({ ...config, wordpress: { ...config.wordpress, origin: wordpressOrigin } })).status, 422);
  const menus = [{ label: '分组', children: [{ label: '无效链接', href: 'file:///tmp/example' }] }];
  assert.equal((await save({ ...config, navbar: { ...config.navbar, menus } })).status, 422);
  assert.equal((await save(config, { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await save('{')).status, 400);
  assert.equal(read(), original);
});

test('保存按永久 ID 的关闭选项、定时时间、信息顺序和分享子集', async (t) => {
  const { config, read, save } = await setup(t);
  const next = structuredClone(config);
  next.theme.defaultColorMode = 'schedule';
  next.theme.nightStart = '21:30';
  assert.equal(next.posts.imageWheel, 'navigate');
  next.posts.imageWheel = 'zoom';
  next.posts.outdatedDays = 30;
  next.posts.metaOrder.reverse();
  next.posts.shareChannels = ['copy', 'qq'];
  next.pages.showShare = true;
  next.articleOverrides = {
    'wp/42': { cover: 'none', showToc: false, footerNote: '', outdatedDays: 0, outdatedMode: 'always' },
    'md/example': { showShare: true, autoCover: true, coverPosition: 'banner' },
  };
  assert.equal((await save(next)).status, 200);
  assert.deepEqual(JSON.parse(read()), next);
});

test('拒绝嵌套字段错误和关闭 AMOLED 时的纯黑默认模式', async (t) => {
  const { config, read, save } = await setup(t);
  const original = read();
  const theme = { ...config.theme, defaultColorMode: 'amoled', enableAmoledDark: false };
  for (const [patch, path] of [
    [{ posts: { readingSpeed: { words: 0 } } }, 'posts.readingSpeed.words'],
    [{ posts: { readingSpeed: { unknown: 10 } } }, 'posts.readingSpeed'],
    [{ posts: { tocDepth: 7 } }, 'posts.tocDepth'],
    [{ posts: { excerptLines: -1 } }, 'posts.excerptLines'],
    [{ posts: { excerptLength: -1 } }, 'posts.excerptLength'],
    [{ posts: { shareChannels: [] } }, 'posts.shareChannels'],
    [{ posts: { shareChannels: ['copy', 'copy'] } }, 'posts.shareChannels'],
    [{ posts: { metaOrder: Array(6).fill('author') } }, 'posts.metaOrder'],
    [{ theme: { ...config.theme, nightStart: '24:00' } }, 'theme.nightStart'],
    [{ theme: { ...config.theme, nightEnd: config.theme.nightStart } }, 'theme.nightEnd'],
    [{ posts: { entryAnimation: 1 } }, 'posts'],
    [{ posts: { argonCounting: true } }, 'posts'],
    [{ posts: { imageWheel: 'invalid' } }, 'posts.imageWheel'],
    [{ articleOverrides: { 'wp/1': { outdatedDays: -1 } } }, 'articleOverrides.wp/1.outdatedDays'],
    [{ articleOverrides: { 'wp/1': { outdatedMode: 'no' } } }, 'articleOverrides.wp/1.outdatedMode'],
    [{ articleOverrides: { 'md/test': { articleId: 'md/other' } } }, 'articleOverrides.md/test'],
    [{ rightbar: { ...config.rightbar, recentPostsCount: 21 } }, 'rightbar.recentPostsCount'],
    [{ theme }, 'theme.defaultColorMode'],
  ]) {
    const response = await save({ ...config, ...patch });
    assert.equal(response.status, 422, path);
    assert.equal((await response.json()).path, path);
    assert.equal(read(), original);
  }
  const valid = await save({ ...config, theme: { ...theme, enableAmoledDark: true } });
  assert.equal(valid.status, 200);
  assert.equal(JSON.parse(read()).theme.defaultColorMode, 'amoled');
});

test('只显示开发环境的覆盖状态，不把凭据或非法变量值传给浏览器', async (t) => {
  const env = { CONTENT_SOURCE: 'wordpress', WP_CACHE_TTL: '0', WP_APP_PASSWORD: appPassword };
  const { url } = await setup(t, { readEnv: () => env });
  for (const value of ['wordpress', appPassword]) {
    env.CONTENT_SOURCE = value;
    const data = await (await fetch(url)).json();
    assert.deepEqual(data.overrides, { source: value === 'wordpress' ? value : 'invalid', cacheTtl: true });
    assert.ok(!JSON.stringify(data).includes(appPassword));
  }
});

test('仅允许本机同源保存，不提供任意项目文件', async (t) => {
  const { origin, url, read, config, save } = await setup(t);
  const original = read();
  config.site.title += ' · 跨站请求';
  assert.equal((await save(config, { origin: 'https://example.org' })).status, 403);
  assert.equal((await save(config, { origin: '' })).status, 403);
  assert.equal(read(), original);
  const [response] = await once(get(url, { headers: { host: 'example.org' } }), 'response');
  response.resume();
  assert.equal(response.statusCode, 403);
  for (const path of ['/shared/appearance.js', '/shared/layout.js', '/shared/viewport.js']) {
    const helper = await fetch(origin + path);
    assert.equal(helper.status, 200);
    assert.match(helper.headers.get('content-type'), /javascript/);
  }
  for (const path of ['/.env', '/package.json', '/src/config/site.settings.json']) {
    assert.equal((await fetch(origin + path)).status, 404);
  }
});

test('扩展外观、搜索与文章配置可以保存并重读，脚本和 HTML 仅允许站点配置提供', async (t) => {
  const { config, save, url } = await setup(t);
  assert.equal(config.site.customHtmlArticleStyles, false);
  Object.assign(config.site, {
    keywords: '示例,博客', headHtml: '<meta name="test">', bodyEndHtml: '<div>尾部</div>', customHtmlArticleStyles: true,
  });
  Object.assign(config.theme, { backgroundOpacity: 0, defaultAmoled: true, scrollAfterNavigation: true });
  Object.assign(config.navbar, { brandDisplay: 'both', brandLink: '', blur: false });
  Object.assign(config.search, { showFilters: false, pageFirst: true, defaultType: 'page' });
  Object.assign(config.banner, { title: '', transparent: true, textShadow: true, gradient: 'warning', typingInterval: 10000 });
  Object.assign(config.posts, {
    zoomEasing: 'cubic-bezier(.1, -1, 1, 2)', zoomDuration: 10000, relatedCount: 100, excerptLength: 0,
    lazyEffect: 'slideDown', lazyPlaceholder: 'loader11', footerHtml: '<b>%title%</b>',
  });
  config.leftbar.authorName = '侧栏作者';
  config.rightbar.announcement.html = true;
  assert.equal((await save(config)).status, 200);
  assert.deepEqual((await (await fetch(url)).json()).config, config);
  const rule = siteConfigSchema.shape.articleOverrides;
  assert.ok(rule.safeParse({ 'md/demo': { footerNote: '文字' } }).success);
  assert.ok(!rule.safeParse({ 'md/demo': { footerHtml: '<script></script>' } }).success);
});

test('代码预览只读取配色，导入文件先校验，保存刷新后仍然保持独立主题', async (t) => {
  const { config, origin, save, read, url } = await setup(t);
  const before = read();
  const preview = (palette) => fetch(origin + '/api/code-preview', {
    method: 'POST', headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'dark', palette }),
  });
  const dark = { theme: 'darcula', colors: { comment: '#abcdef' } };
  const response = await preview(dark);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).bg, '#2b2b2b');
  assert.equal((await preview({ theme: 'custom' })).status, 422);
  assert.equal(read(), before);
  config.posts.codePalettes.dark = dark;
  config.posts.codeThemeMode = 'dark';
  config.posts.codeTransparent = true;
  assert.equal((await save(config)).status, 200);
  const data = await (await fetch(url)).json();
  assert.deepEqual(data.config.posts, config.posts);
  assert.equal(data.codeThemeOptions.find(({ id }) => id === 'darcula')?.displayName, 'darcula');
});

test('友链和功能栏默认留空，作者与友链独立保存，功能可排序且不得重复', async (t) => {
  const { config, save, url } = await setup(t);
  assert.deepEqual(config.leftbar.friendLinks, []);
  assert.deepEqual(config.leftbar.tools, []);
  const left = config.leftbar;
  left.socialLinks = [{ label: '邮件', href: 'mailto:author@example.com' }];
  left.friendLinks = [{ label: '友站', href: 'https://example.org', icon: 'fa fa-link' }];
  left.tools = ['tags', 'recentPosts', 'categories'];
  const update = (diff) => save({ ...config, leftbar: { ...left, ...diff } });
  assert.equal((await update({ tools: ['tags', 'tags'] })).status, 422);
  assert.equal((await update({ tools: ['unknown'] })).status, 422);
  assert.equal((await update({ friendLinks: [{ label: '无效', href: 'file:///tmp/' }] })).status, 422);
  assert.equal((await save(config)).status, 200);
  const { config: next } = await (await fetch(url)).json();
  assert.deepEqual(next.leftbar, left);
});
