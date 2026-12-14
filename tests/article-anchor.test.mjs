import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';
import { testAliases } from './fixtures/config.mjs';
import { loadFeature } from './fixtures/vite.mjs';

const { module: { bindArticleLink } } = await runnerImport('./src/scripts/features/article-anchor.ts', {
  configFile: false, envDir: false, resolve: { alias: testAliases },
});

test('脚注异步加载前走原生锚点，触屏预览和回链只处理一次，修饰键保留默认行为', (t) => {
  const link = Object.assign(new EventTarget(), { dataset: {}, hash: '#note' });
  const target = {
    matches: () => false,
    focus: t.mock.fn(),
    getBoundingClientRect: () => ({ top: 520 }),
  };
  globalThis.CSS = { escape: (slug) => slug };
  globalThis.document = {
    querySelector: t.mock.fn(() => target),
    documentElement: { scrollHeight: 2000, dataset: { scroll: 'instant' } },
  };
  globalThis.innerHeight = 800;
  globalThis.scrollY = 100;
  globalThis.window = { innerHeight, scrollY, scrollTo: t.mock.fn() };
  globalThis.history = { state: {}, replaceState: t.mock.fn() };
  t.after(() => {
    for (const key of ['CSS', 'document', 'window', 'innerHeight', 'scrollY', 'history']) delete globalThis[key];
  });

  let preview;
  bindArticleLink(link, () => preview);
  bindArticleLink(link, () => preview);
  const click = (options = {}) => link.dispatchEvent(Object.assign(new Event('click', { cancelable: true }), options));
  assert.equal(click(), true);
  assert.equal(target.tabIndex, -1);
  assert.equal(document.querySelector.mock.callCount(), 1);
  let first = true;
  preview = { showOnTouch: () => first, close: t.mock.fn() };
  assert.equal(click({ metaKey: true }), true);
  assert.equal(click({ ctrlKey: true }), true);
  assert.equal(click(), false);
  assert.equal(document.querySelector.mock.callCount(), 1);
  first = false;
  assert.equal(click(), false);
  assert.equal(document.querySelector.mock.callCount(), 2);
  assert.equal(target.focus.mock.callCount(), 1);
  assert.equal(preview.close.mock.callCount(), 1);
  assert.equal(history.replaceState.mock.callCount(), 1);
  assert.equal(history.replaceState.mock.calls[0].arguments[2], '#note');
  assert.equal(window.scrollTo.mock.calls[0].arguments[0].top, 260);
});

test('日期格式化只在短代码缺少日期时加载，切页后不再回填原正文', async (t) => {
  const load = t.mock.fn();
  const { initShortcodes } = await loadFeature(t, 'shortcodes', {
    plugins: [{ name: 'date-load', load(id) { if (id.endsWith('/utils/date.ts')) load(); } }],
  });
  const time = {
    textContent: '已有日期', hasAttribute: () => false, removeAttribute: t.mock.fn(),
    getAttribute: (key) => key === 'data-format' ? 'Y-m-d' : null,
  };
  const body = {
    querySelectorAll: () => [time], isConnected: true,
    getAttribute: (key) => key === 'data-published-at' ? '2026-01-01T18:00:00Z' : null,
  };
  globalThis.document = { querySelectorAll: () => [], getElementById: () => body };
  t.after(() => { delete globalThis.document; });
  await initShortcodes(() => {});
  assert.equal(load.mock.callCount(), 0);
  time.textContent = '';
  const pending = initShortcodes(() => {});
  body.isConnected = false;
  await pending;
  assert.equal(load.mock.callCount(), 1);
  assert.equal(time.textContent, '');
  body.isConnected = true;
  await initShortcodes(() => {});
  assert.equal(time.textContent, '2026-01-02');
  assert.equal(time.removeAttribute.mock.callCount(), 1);
});

test('归档目录只认带标记的时间线，无筛选表单时仍可定位和过滤，正文同名标题不受影响', async (t) => {
  const { module: { initArchive } } = await runnerImport('./src/scripts/features/archive.ts', {
    configFile: false, envDir: false, resolve: { alias: testAliases },
  });
  const year = { hidden: false, querySelectorAll: () => [], querySelector: () => ({}) };
  const timeline = { querySelectorAll: (selector) => selector === '[data-year]' ? [year] : [], querySelector: () => null };
  let archive = false;
  globalThis.document = {
    querySelector: (selector) => {
      if (selector === '#archive-timeline') return {};
      return archive && selector === '#archive-timeline[data-archive-timeline]' ? timeline : null;
    },
  };
  globalThis.location = { search: '?date=2026' };
  t.after(() => { delete globalThis.document; delete globalThis.location; });
  assert.equal(initArchive(), undefined);
  archive = true;
  assert.equal(initArchive().root, timeline);
  assert.equal(year.hidden, true);
});
