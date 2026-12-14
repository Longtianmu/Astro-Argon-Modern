import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { themeInitScript } from '../integrations/theme-init.ts';
import defaults from '../src/config/site.defaults.json' with { type: 'json' };
import { hexToRgb } from '../src/utils/color.js';
import { isNightTime } from '../src/utils/appearance.js';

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

function themeRoot() {
  return {
    dataset: {}, classList: { toggle() {} }, style: { setProperty() {} },
    toggleAttribute(name, value) { this[name] = value; },
  };
}

function themeContext(options) {
  const cfg = {
    ...defaults.theme, layoutMode: 'double', postColumns: '1', showBannerWave: true, ...options,
  };
  const document = Object.assign(new EventTarget(), {
    documentElement: themeRoot(), currentScript: { dataset: { theme: JSON.stringify(cfg) } },
  });
  const window = Object.assign(new EventTarget(), {
    location: { hash: '' }, matchMedia: () => new EventTarget(), setTimeout() {}, clearTimeout() {},
  });
  return { document, window, CustomEvent };
}

test('开发首屏只在开启预览时应用覆盖项，主色仅从开发专用键读取并保留访客选色', async () => {
  const nodeEnv = process.env.NODE_ENV;
  const { code } = await themeInitScript(true);
  assert.equal(process.env.NODE_ENV, nodeEnv);
  const previewKey = 'argon-dev-primary-color';
  const overridesKey = 'argon-dev-test-overrides';
  const visitorKey = 'argon-primary-color';
  const overrides = JSON.stringify({
    layoutMode: 'triple', postColumns: 'masonry-3', colorMode: 'amoled', hideWave: true, primaryColor: '#112233',
  });
  for (const enableTestSwitcher of [false, true]) {
    const context = themeContext({ enableTestSwitcher, defaultColorMode: 'light', allowUserColorPicker: true });
    const reads = [];
    const storage = (values) => ({
      getItem(key) { reads.push(key); return values[key] ?? null; },
      setItem(key, value) { values[key] = value; },
    });
    const session = { [overridesKey]: overrides };
    const local = { [visitorKey]: '#336699' };
    context.sessionStorage = storage(session);
    context.localStorage = storage(local);
    runInNewContext(code, context);
    const { window, document } = context;
    const { dataset } = document.documentElement;
    const theme = window.__argonTheme;
    const refresh = () => window.dispatchEvent(Object.assign(new Event('storage'), { key: previewKey }));
    if (!enableTestSwitcher) {
      const initial = theme.state;
      refresh();
      assert.equal(theme.state, initial);
      assert.ok(reads.every((key) => !key.startsWith('argon-dev-')));
      assert.equal(session[overridesKey], overrides);
      assert.equal(dataset.layout, 'double');
      assert.equal(theme.state.primaryColor, local[visitorKey]);
      continue;
    }
    assert.equal(dataset.layout, 'triple');
    assert.equal(dataset.postColumns, 'masonry-3');
    assert.equal(dataset.hideWave, 'true');
    assert.equal(theme.state.isDark && theme.state.amoledPref, true);
    assert.equal(theme.state.primaryColor, '#336699');
    assert.equal(reads.filter((key) => key === previewKey).length, 1);
    assert.deepEqual(local, { [visitorKey]: '#336699' });
    assert.equal(session[overridesKey], overrides);

    // 同步另一标签页的预览色，清除后恢复访客选色。
    local[previewKey] = '#abcdef';
    refresh();
    assert.equal(theme.state.primaryColor, '#abcdef');
    assert.deepEqual(local, { [visitorKey]: '#336699', [previewKey]: '#abcdef' });
    assert.equal(session[overridesKey], overrides);
    delete local[previewKey];
    refresh();
    assert.equal(theme.state.primaryColor, '#336699');
    assert.equal(reads.filter((key) => key === previewKey).length, 3);
  }
});

test('正式首屏裁剪开发覆盖逻辑，同步设置主题、跨午夜恢复、换页前应用且不重复绑定', async () => {
  const nodeEnv = process.env.NODE_ENV;
  const { code, watchFiles } = await themeInitScript(false);
  assert.ok(watchFiles.some((file) => file.endsWith('theme-init.ts')));
  assert.ok(watchFiles.some((file) => file.endsWith('preferences.ts')));
  assert.equal(watchFiles.some((file) => file.includes('/scripts/features/')), false);
  assert.doesNotMatch(code, /argon-dev-|argon-test-switcher|enableTestSwitcher|\.overrides\b/);
  assert.equal(process.env.NODE_ENV, nodeEnv);
  // 即使模板误传开发开关，正式脚本也不访问预览存储。
  const context = themeContext({
    defaultColorMode: 'schedule', nightStart: '22:00', nightEnd: '07:00', enableTestSwitcher: true,
  });
  let time = '22:00';
  const { document, window } = context;
  const keys = [];
  context.Date = class extends Date { toTimeString() { return time; } };
  context.sessionStorage = { getItem(key) { keys.push(key); return null; } };
  context.localStorage = { getItem(key) { keys.push(key); throw Error('denied'); } };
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
  const next = themeRoot();
  document.dispatchEvent(Object.assign(new Event('astro:before-swap'), {
    to: { hash: '#note' }, newDocument: { documentElement: next },
  }));
  assert.equal(next.dataset.layout, 'double');
  assert.equal(next['data-argon-anchor'], true);
  assert.equal(window.__argonTheme.state.font, 'serif');
  assert.equal(changes, 2);
  assert.ok(keys.every((key) => !key.includes('argon-dev-')));
});
