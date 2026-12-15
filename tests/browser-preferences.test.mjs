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

test('访客更改字体只写访客偏好，不读取或清理旧预览', async (t) => {
  const { loadFeature } = await import('./fixtures/vite.mjs');
  const { handleSettingsClick } = await loadFeature(t, 'theme');
  const writes = [];
  globalThis.sessionStorage = { getItem: t.mock.fn(), setItem: t.mock.fn() };
  globalThis.localStorage = { setItem(key, value) { writes.push([key, value]); } };
  globalThis.document = { getElementById: () => null };
  globalThis.window = {};
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.sessionStorage;
    delete globalThis.localStorage;
  });
  const target = { closest: (selector) => selector === '[data-setting-font]' ? { getAttribute: () => 'serif' } : null };
  assert.equal(handleSettingsClick(target), true);
  assert.deepEqual(writes, [['argon-font', 'serif']]);
  assert.equal(sessionStorage.getItem.mock.callCount(), 0);
  assert.equal(sessionStorage.setItem.mock.callCount(), 0);
});

function themeRoot() {
  return {
    dataset: { layout: 'double', postColumns: '2' }, classList: { toggle() {} }, style: { setProperty() {} },
    toggleAttribute(name, value) { this[name] = value; },
  };
}

function themeContext(options) {
  const cfg = {
    ...defaults.theme, ...options,
  };
  const document = Object.assign(new EventTarget(), {
    documentElement: themeRoot(), currentScript: { dataset: { theme: JSON.stringify(cfg) } },
  });
  const window = Object.assign(new EventTarget(), {
    location: { hash: '' }, matchMedia: () => new EventTarget(), setTimeout() {}, clearTimeout() {},
  });
  return { document, window, CustomEvent };
}

test('首屏保留模板布局，忽略旧预览并同步访客主色', async () => {
  const { code } = await themeInitScript();
  const context = themeContext({ defaultColorMode: 'light', allowUserColorPicker: true });
  const local = { 'argon-primary-color': '#336699', 'argon-dev-primary-color': '#abcdef' };
  context.sessionStorage = { getItem: (key) => key === 'argon-dev-test-overrides' ? '{"layoutMode":"single"}' : null };
  context.localStorage = { getItem: (key) => local[key] ?? null };
  runInNewContext(code, context);
  const { window, document } = context;
  assert.equal(document.documentElement.dataset.layout, 'double');
  assert.equal(document.documentElement.dataset.postColumns, '2');
  assert.equal(window.__argonTheme.state.primaryColor, '#336699');
  local['argon-primary-color'] = '#112233';
  window.dispatchEvent(Object.assign(new Event('storage'), { key: 'argon-primary-color' }));
  assert.equal(window.__argonTheme.state.primaryColor, '#112233');
});

test('首屏同步设置主题、跨午夜恢复、换页前应用且不重复绑定', async () => {
  const nodeEnv = process.env.NODE_ENV;
  const { code, watchFiles } = await themeInitScript();
  assert.ok(watchFiles.some((file) => file.endsWith('theme-init.ts')));
  assert.ok(watchFiles.some((file) => file.endsWith('preferences.ts')));
  assert.equal(watchFiles.some((file) => file.includes('/scripts/features/')), false);
  assert.doesNotMatch(code, /argon-dev-|argon-test-switcher|enableTestSwitcher|\.overrides\b/);
  assert.equal(process.env.NODE_ENV, nodeEnv);
  const context = themeContext({
    defaultColorMode: 'schedule', nightStart: '22:00', nightEnd: '07:00',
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
