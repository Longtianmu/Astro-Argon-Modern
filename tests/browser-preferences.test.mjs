import assert from 'node:assert/strict';
import test from 'node:test';
import { hexToRgb, isNightTime } from '../src/utils/color.js';

test('颜色与夜间模式按本地分钟判断，起止边界、当日和跨午夜一致', () => {
  assert.equal(hexToRgb('#00aBff'), '0, 171, 255');
  const times = ['00:00', '06:59', '07:00', '21:59', '22:00', '23:59'];
  assert.deepEqual(times.map((time) => isNightTime(time, '22:00', '07:00')), [true, true, false, false, true, true]);
  assert.deepEqual(times.map((time) => isNightTime(time, '07:00', '22:00')), [false, false, true, true, false, false]);
});

test('访客设置只在开发模式读取和清理对应的测试覆盖项', async (t) => {
  const { runnerImport } = await import('vite');
  const { testAliases } = await import('./fixtures/config.mjs');
  const reads = [];
  const writes = [];
  globalThis.sessionStorage = {
    getItem(key) { reads.push(key); return JSON.stringify({ font: 'serif', cardRadius: 10 }); },
    setItem(key, value) { writes.push([key, JSON.parse(value)]); },
  };
  globalThis.localStorage = { setItem() {} };
  globalThis.document = { getElementById: () => null };
  globalThis.window = {};
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.sessionStorage;
    delete globalThis.localStorage;
  });
  for (const development of [false, true]) {
    const { module: { handleSettingsClick } } = await runnerImport('./src/scripts/features/theme.ts', {
      configFile: false, envDir: false, resolve: { alias: testAliases },
      define: { 'import.meta.env.DEV_SERVER': String(development) },
    });
    const target = { closest: (selector) => selector === '[data-setting-font]' ? { getAttribute: () => 'sans' } : null };
    assert.equal(handleSettingsClick(target), true);
    assert.deepEqual(reads, development ? ['argon-dev-test-overrides'] : []);
    assert.deepEqual(writes, development ? [['argon-dev-test-overrides', { cardRadius: 10 }]] : []);
  }
});

test('首屏脚本同步设置主题、跨午夜恢复、换页前应用且不重复绑定', async () => {
  const { runInNewContext } = await import('node:vm');
  const { themeInitScript } = await import('../integrations/theme-init.ts');
  const { default: defaults } = await import('../src/config/site.defaults.json', { with: { type: 'json' } });
  const nodeEnv = process.env.NODE_ENV;
  const { code, watchFiles } = await themeInitScript(false);
  assert.ok(watchFiles.some((file) => file.endsWith('theme-init.ts')));
  assert.ok(watchFiles.some((file) => file.endsWith('preferences.ts')));
  assert.doesNotMatch(code, /argon-dev-|argon-test-switcher/);
  const development = await themeInitScript(true);
  assert.match(development.code, /argon-dev-primary-color/);
  assert.match(development.code, /argon-dev-test-overrides/);
  assert.equal(process.env.NODE_ENV, nodeEnv);
  const cfg = {
    ...defaults.theme, defaultColorMode: 'schedule', nightStart: '22:00', nightEnd: '07:00',
    layoutMode: 'double', postColumns: '1', showBannerWave: true, enableTestSwitcher: false,
  };
  const root = () => ({
    dataset: {}, classList: { toggle() {} }, style: { setProperty() {} },
    toggleAttribute(name, value) { this[name] = value; },
  });
  let time = '22:00';
  const current = root();
  const document = Object.assign(new EventTarget(), {
    documentElement: current, currentScript: { dataset: { theme: JSON.stringify(cfg) } },
  });
  const window = Object.assign(new EventTarget(), {
    location: { hash: '' }, matchMedia: () => new EventTarget(), setTimeout() {}, clearTimeout() {},
  });
  const keys = [];
  const context = {
    document, window, CustomEvent,
    Date: class extends Date { toTimeString() { return time; } },
    sessionStorage: { getItem(key) { keys.push(key); return null; } },
    localStorage: { getItem(key) { keys.push(key); throw Error('denied'); } },
  };
  runInNewContext(code, context);
  assert.equal(window.__argonTheme.state.isDark, true);
  runInNewContext(code, context);
  let changes = 0;
  window.addEventListener('argon:state-change', () => ++changes);
  time = '07:00';
  window.dispatchEvent(new Event('pageshow'));
  assert.equal(window.__argonTheme.state.isDark, false);
  window.dispatchEvent(Object.assign(new Event('storage'), { key: 'argon-dev-primary-color' }));
  assert.equal(changes, 1);
  window.dispatchEvent(Object.assign(new Event('storage'), { key: 'argon-font' }));
  assert.equal(changes, 2);
  window.__argonTheme.memory = { 'argon-font': 'serif' };
  const next = root();
  document.dispatchEvent(Object.assign(new Event('astro:before-swap'), {
    to: { hash: '#note' }, newDocument: { documentElement: next },
  }));
  assert.equal(next.dataset.layout, 'double');
  assert.equal(next['data-argon-anchor'], true);
  assert.equal(window.__argonTheme.state.font, 'serif');
  assert.equal(changes, 2);
  assert.ok(keys.every((key) => !key.includes('argon-dev-')));
});
