import assert from 'node:assert/strict';
import test from 'node:test';
import { loadFeature } from './fixtures/vite.mjs';

test('无原图尺寸时仍能打开，双指结束不误翻页，复位后单指可以切图', async (t) => {
  const { initImageViewer } = await loadFeature(t, 'image-viewer');
  class Element extends EventTarget {
    dataset = {};
    children = [];
    style = { removeProperty() {} };
    querySelector() { return null; }
    getClientRects() { return [{}]; }
    getBoundingClientRect() { return { left: 0, top: 0, right: 800, bottom: 600 }; }
    append(child) { this.children.push(child); }
    setPointerCapture() {}
    closest() { return null; }
    focus() { document.activeElement = this; }
    hasAttribute() { return false; }
    setAttribute() {}
    removeAttribute() {}
    toggleAttribute() {}
  }
  const dialog = new Element();
  dialog.showModal = () => { dialog.open = true; };
  const controls = new Map();
  dialog.querySelector = (key) => {
    if (!controls.has(key)) controls.set(key, new Element());
    return controls.get(key);
  };
  dialog.querySelector('[data-thumbnails]').hidden = true;
  const stage = Object.assign(dialog.querySelector('.viewer-stage'), { clientWidth: 800, clientHeight: 600 });
  const image = Object.assign(new Element(), { naturalWidth: 0, offsetWidth: 0, offsetHeight: 0 });
  stage.querySelector = () => image;
  const first = new Element();
  first.dataset.fullUrl = '/large.jpg';
  const second = Object.assign(new Element(), { src: '/next.jpg' });
  globalThis.document = Object.assign(new EventTarget(), {
    getElementById: () => dialog, createElement: () => new Element(),
  });
  globalThis.window = { clearTimeout, matchMedia: (query) => ({ matches: query.includes('reduced-motion') }) };
  globalThis.Image = Element;
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  t.after(() => {
    for (const key of ['document', 'window', 'Image', 'ResizeObserver']) delete globalThis[key];
  });
  const open = initImageViewer([first, second]);
  open(first);
  assert.equal(image.src, '/large.jpg');
  Object.assign(image, { naturalWidth: 1200, offsetWidth: 800, offsetHeight: 320 });
  image.dispatchEvent(new Event('load'));
  function touch(type, pointerId, clientX) {
    stage.dispatchEvent(Object.assign(new Event('pointer' + type), {
      button: 0, pointerType: 'touch', pointerId, clientX, clientY: 300,
    }));
  }
  touch('down', 1, 350);
  touch('down', 2, 450);
  touch('move', 1, 300);
  touch('move', 2, 500);
  touch('up', 2, 500);
  touch('move', 1, 100);
  touch('up', 1, 100);
  assert.equal(dialog.querySelector('[data-action="reset"]').textContent, '200%');
  assert.equal(image.src, '/large.jpg');
  dialog.querySelector('[data-action="reset"]').dispatchEvent(new Event('click'));
  touch('down', 3, 500);
  touch('move', 3, 300);
  touch('up', 3, 300);
  assert.equal(image.src, '/next.jpg');
  assert.equal(dialog.querySelector('[data-counter]').textContent, '2 / 2');
});

function createMockImage({ alt = '', matched = null } = {}) {
  const attributes = new Map();
  return Object.assign(new EventTarget(), {
    alt,
    tabIndex: -1,
    isConnected: true,
    attributes,
    setAttribute(name, value) { attributes.set(name, String(value)); },
    getAttribute(name) { return attributes.get(name) ?? null; },
    closest(selector) {
      if (selector.includes('[role="button"]') && attributes.get('role') === 'button') return this;
      if (matched && selector.split(',').map((s) => s.trim()).includes(matched)) return {};
      return null;
    },
  });
}

test('初始不下载灯箱模块，仅向有效正文图注入无障碍属性，悬停预取且首次点击与按键不吞事件', { timeout: 10000 }, async (t) => {
  let loadAttempts = 0;
  let entered = Promise.withResolvers();
  let gate = Promise.withResolvers();
  let shouldFail = false;
  const warn = t.mock.method(console, 'warn', () => {});
  t.after(() => {
    gate.resolve();
    warn.mock.restore();
    delete globalThis.document;
  });
  const { initPost } = await loadFeature(t, 'post', {
    plugins: [{
      name: 'lazy-image-viewer',
      async load(id) {
        if (!id.endsWith('/features/image-viewer.ts')) return;
        loadAttempts += 1;
        entered.resolve();
        await gate.promise;
        if (shouldFail) throw new Error('模拟网络加载失败');
        return 'export const initImageViewer = (...args) => document.onInitViewer(...args);';
      },
    }],
  });

  const opened = [];
  let ready = Promise.withResolvers();
  const onInitViewer = t.mock.fn((imgs) => (target) => {
    opened.push({ imgs, target });
    ready.resolve();
  });
  const first = createMockImage({ alt: '系统架构' });
  const second = createMockImage({ alt: '' });
  const excluded = ['a', 'button', 'summary', '[role="button"]', '[data-no-preview]', '.argon-friend-avatar']
    .map((matched) => createMockImage({ alt: matched, matched }));
  const viewer = { dataset: {}, isConnected: true };

  globalThis.document = Object.assign(new EventTarget(), {
    getElementById: (id) => (id === 'argon-image-viewer' ? viewer : null),
    querySelectorAll: (selector) => (selector === '#argon-article-body .post-content img'
      ? [first, ...excluded, second]
      : []),
    onInitViewer,
  });

  initPost();
  initPost();
  await Promise.resolve();
  assert.equal(loadAttempts, 0);
  assert.equal(first.tabIndex, 0);
  assert.equal(first.getAttribute('role'), 'button');
  assert.equal(first.getAttribute('aria-haspopup'), 'dialog');
  assert.equal(first.getAttribute('aria-label'), '查看大图：系统架构');
  assert.equal(second.tabIndex, 0);
  assert.equal(second.getAttribute('aria-label'), '查看大图');
  for (const item of excluded) {
    assert.equal(item.tabIndex, -1);
    assert.equal(item.getAttribute('role'), null);
    assert.equal(item.getAttribute('aria-haspopup'), null);
    assert.equal(item.getAttribute('aria-label'), null);
  }

  // 首次加载失败时重置状态，允许后续重试
  const warned = Promise.withResolvers();
  warn.mock.mockImplementationOnce(() => warned.resolve());
  shouldFail = true;
  first.dispatchEvent(new Event('click'));
  await entered.promise;
  assert.equal(loadAttempts, 1);
  gate.resolve();
  await warned.promise;
  await Promise.resolve();
  assert.equal(onInitViewer.mock.callCount(), 0);
  assert.equal(warn.mock.callCount(), 1);

  // 悬停预取开始加载，慢网期间连续点击与键盘激活最终只打开最后一次激活的图片
  shouldFail = false;
  entered = Promise.withResolvers();
  gate = Promise.withResolvers();
  second.dispatchEvent(new Event('pointerenter'));
  first.dispatchEvent(new Event('focus'));
  await entered.promise;
  assert.equal(loadAttempts, 2);

  first.dispatchEvent(new Event('click'));
  let spacePrevented = false;
  second.dispatchEvent(Object.assign(new Event('keydown'), {
    key: ' ',
    preventDefault() { spacePrevented = true; },
  }));
  assert.equal(spacePrevented, true);
  assert.equal(loadAttempts, 2);

  gate.resolve();
  await ready.promise;
  assert.equal(onInitViewer.mock.callCount(), 1);
  assert.deepEqual(opened, [{ imgs: [first, second], target: second }]);

  // 模块已就绪后，键盘 Enter 与点击均同步直达 open
  let enterPrevented = false;
  first.dispatchEvent(Object.assign(new Event('keydown'), {
    key: 'Enter',
    preventDefault() { enterPrevented = true; },
  }));
  assert.equal(enterPrevented, true);
  assert.equal(opened.length, 2);
  assert.equal(opened[1].target, first);
});

test('灯箱模块尚未加载完时触发 astro:before-swap，完成后不初始化旧弹窗也不打开旧图片', { timeout: 10000 }, async (t) => {
  const loading = Promise.withResolvers();
  const loaded = Promise.withResolvers();
  t.after(() => {
    loaded.resolve();
    delete globalThis.document;
  });
  const { initPost } = await loadFeature(t, 'post', {
    plugins: [{
      name: 'swap-image-viewer',
      async load(id) {
        if (!id.endsWith('/features/image-viewer.ts')) return;
        loading.resolve();
        await loaded.promise;
        return 'export const initImageViewer = (...args) => document.onInitViewer(...args);';
      },
    }],
  });

  const onInitViewer = t.mock.fn(() => t.mock.fn());
  const image = createMockImage({ alt: '切页前图片' });
  const viewer = { dataset: {}, isConnected: true };
  globalThis.document = Object.assign(new EventTarget(), {
    getElementById: (id) => (id === 'argon-image-viewer' ? viewer : null),
    querySelectorAll: () => [image],
    onInitViewer,
  });

  initPost();
  image.dispatchEvent(new Event('click'));
  await loading.promise;
  document.dispatchEvent(new Event('astro:before-swap'));
  loaded.resolve();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(onInitViewer.mock.callCount(), 0);
});
