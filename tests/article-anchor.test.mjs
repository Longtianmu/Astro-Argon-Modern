import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';
import { testAliases } from './fixtures/config.mjs';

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

test('正文同名标题不会切换为归档目录，归档按筛选表单的实际位置限定范围', async (t) => {
  const { module: { initArchive } } = await runnerImport('./src/scripts/features/archive.ts', {
    configFile: false, envDir: false, resolve: { alias: testAliases },
  });
  const heading = {};
  const timeline = {};
  let filter;
  globalThis.document = { getElementById: (id) => id === 'archive-timeline' ? heading : filter };
  globalThis.location = { search: '' };
  t.after(() => { delete globalThis.document; delete globalThis.location; });
  assert.equal(initArchive(), undefined);
  filter = { closest: (selector) => selector === '#archive-timeline' ? timeline : null };
  assert.equal(initArchive().root, timeline);
});
