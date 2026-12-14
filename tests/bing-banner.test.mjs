import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { runnerImport } from 'vite';
import { siteConfigPlugin } from '../integrations/site-config.ts';
import { bingInitScript } from '../integrations/theme-init.ts';
import { bingUrl, createBingSource, requestBingImage } from '../src/utils/bing.js';

const config = {
  configFile: false, envDir: false, base: '/blog/',
  plugins: [siteConfigPlugin({ site: { lang: 'zh-CN', timeZone: 'Asia/Kathmandu' } }, {})],
};

const wallpaper = (name) => Response.json({
  images: [{ urlbase: 'https://www.bing.com/th?id=OHR.' + name + '_UHD.jpg&w=3840&h=2400' }],
});

test('首帧脚本只恢复合法的旧图，无网络请求和轮询，已显示的图片保持不变', async () => {
  const { code, watchFiles } = await bingInitScript();
  assert.ok(watchFiles.some((file) => file.endsWith('/utils/bing.js')));
  assert.ok(watchFiles.some((file) => file.endsWith('/core/bing-cache.ts')));
  assert.ok(!watchFiles.some((file) => /\/src\/(?:scripts\/features\/|config\/|utils\/url\.ts|routes\.ts)/.test(file)));
  assert.doesNotMatch(code, /<\/script|fetch\(|setInterval|bingwallpaper|HPImageArchive/i);
  const image = { hidden: true, hasAttribute: (name) => name === 'src' && Boolean(image.src) };
  const storage = new Map();
  const context = {
    document: { querySelector: () => image },
    sessionStorage: { getItem: (key) => storage.get(key) },
  };
  runInNewContext(code, { document: context.document });
  for (const value of [null, 'invalid', '{"id":1}', '{"id":"OHR.A&extra=1"}', '{"id":"https://example.invalid/"}']) {
    storage.set('argon-bing-wallpaper', value);
    runInNewContext(code, context);
    assert.equal(image.src, undefined);
    assert.equal(image.onload, undefined);
  }
  storage.set('argon-bing-wallpaper', JSON.stringify({ id: 'OHR.Cached_ZH-CN1234' }));
  runInNewContext(code, context);
  assert.equal(image.src, bingUrl('OHR.Cached_ZH-CN1234'));
  assert.equal(image.hidden, true);
  image.onload();
  assert.equal(image.hidden, false);
  storage.set('argon-bing-wallpaper', JSON.stringify({ id: 'OHR.New' }));
  runInNewContext(code, context);
  assert.equal(image.src, bingUrl('OHR.Cached_ZH-CN1234'));
});

test('未启用必应横幅时跳过页面初始化', async () => {
  const { module: { initBingBanner } } = await runnerImport('./src/scripts/features/bing-banner.ts', {
    ...config, define: { 'import.meta.env.BING_BANNER': 'false' },
  });
  initBingBanner();
});

test('站内切页共用请求，跨站点午夜立即失效，整页刷新即使同一小时也会重新核对', async (t) => {
  let now = Date.parse('2026-12-13T15:59:59Z');
  t.mock.method(Date, 'now', () => now);
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://bingwallpaper.microsoft.com/api/BWC/getHPImages');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
    assert.equal(options.cache, 'no-store');
    return wallpaper('Pic' + (++calls));
  });
  const current = createBingSource('Asia/Shanghai');
  assert.deepEqual(await Promise.all([current(), current()]), ['OHR.Pic1', 'OHR.Pic1']);
  assert.equal(await current(), 'OHR.Pic1');
  assert.equal(calls, 1);
  now += 1000;
  assert.equal(await current(), 'OHR.Pic2');
  assert.equal(await createBingSource('Asia/Shanghai')(), 'OHR.Pic3');
  assert.equal(calls, 3);
});

test('动态站按配置语言请求必应主页，图片 ID 经校验后才交给浏览器', async (t) => {
  const seen = [];
  t.mock.method(globalThis, 'fetch', async (value) => {
    seen.push(value);
    if (value === '/blog/_argon/bing.json') return Response.json({ id: await requestBingImage('zh-CN') });
    return Response.json({ images: [{ urlbase: '/th?id=OHR.Winter_ZH-CN1234' }] });
  });
  const current = createBingSource('Asia/Shanghai', '/blog/_argon/bing.json');
  assert.equal(bingUrl(await current()), 'https://www.bing.com/th?id=OHR.Winter_ZH-CN1234_1920x1080.jpg');
  assert.deepEqual(seen, ['/blog/_argon/bing.json', 'https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=zh-CN']);
  for (const id of ['OHR.Untrusted&extra=1', 'https://example.org/p.png', '', undefined, {}]) assert.equal(bingUrl(id), '');
});

test('每日一图遇到断网、错误响应或非必应地址时不缓存失败，下次可以重试', async (t) => {
  const results = [
    () => { throw new Error('offline'); },
    () => new Response(null, { status: 503 }),
    () => new Response('invalid JSON'),
    () => Response.json({ images: [] }),
    () => Response.json({ images: [{ urlbase: 'https://invalid.example/th?id=OHR.Other_UHD.jpg' }] }),
    () => wallpaper('Retry'),
  ];
  t.mock.method(globalThis, 'fetch', async () => results.shift()());
  const current = createBingSource('Asia/Taipei');
  for (let i = 0; i < 5; i++) assert.equal(await current(), '');
  assert.equal(await current(), 'OHR.Retry');
});

test('子目录横幅按站点时区跨日换图，解码失败保留旧图，离开页面停止检查', async (t) => {
  const { module: { initBingBanner } } = await runnerImport('./src/scripts/features/bing-banner.ts', {
    ...config, define: { 'import.meta.env.BING_BANNER': 'true', 'import.meta.env.WORDPRESS': 'true' },
  });
  // 加德满都比 UTC 早 5 小时 45 分钟。此时切换站点日期，UTC 和出厂时区仍在同一小时。
  t.mock.timers.enable({ apis: ['setInterval', 'Date'], now: Date.parse('2026-12-13T18:14:30Z') });
  const first = bingUrl('OHR.First');
  const image = {
    parentElement: { dataset: { bing: 'true' } }, isConnected: true,
    hasAttribute: (key) => key === 'src', src: first, hidden: false,
  };
  let calls = 0;
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    requests.push(url);
    return Response.json({ id: 'OHR.' + ['First', 'Second', 'Broken'][calls++] });
  });
  const ready = Promise.withResolvers();
  const flush = () => new Promise((resolve) => setImmediate(resolve));
  globalThis.Image = class {
    decode() {
      return this.src.includes('Broken') ? Promise.reject(new Error('broken')) : ready.promise;
    }
  };
  globalThis.window = Object.assign(new EventTarget(), { setInterval, clearInterval });
  globalThis.document = Object.assign(new EventTarget(), { hidden: false, querySelector: () => image });
  const storage = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    setItem: (key, value) => storage.set(key, value),
  } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'sessionStorage', original);
    else delete globalThis.sessionStorage;
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.Image;
  });
  initBingBanner();
  await flush();
  assert.deepEqual(requests, ['/blog/_argon/bing.json']);
  assert.equal(calls, 1);
  t.mock.timers.tick(60_000);
  await flush();
  assert.equal(calls, 2);
  assert.equal(image.src, first);
  assert.equal(storage.size, 0);
  ready.resolve();
  await flush();
  assert.equal(image.src, bingUrl('OHR.Second'));
  assert.deepEqual(JSON.parse(storage.get('argon-bing-wallpaper')), { id: 'OHR.Second' });
  document.hidden = true;
  t.mock.timers.tick(3600_000);
  await flush();
  assert.equal(calls, 2);
  document.hidden = false;
  document.dispatchEvent(new Event('visibilitychange'));
  await flush();
  assert.equal(calls, 3);
  assert.equal(image.src, bingUrl('OHR.Second'));
  assert.deepEqual(JSON.parse(storage.get('argon-bing-wallpaper')), { id: 'OHR.Second' });
  assert.equal(image.hidden, false);
  document.dispatchEvent(new Event('astro:before-swap'));
  t.mock.timers.tick(3600_000);
  window.dispatchEvent(new Event('pageshow'));
  await flush();
  assert.equal(calls, 3);
});
