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
