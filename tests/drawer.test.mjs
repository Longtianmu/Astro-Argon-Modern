import assert from 'node:assert/strict';
import test from 'node:test';
import { isolateBackground } from '../src/scripts/core/isolate.ts';

test('没有移动菜单或复用已绑定的顶栏时，新抽屉仍独立绑定一次链接收起事件', async (t) => {
  const { runnerImport } = await import('vite');
  const { testAliases } = await import('./fixtures/config.mjs');
  const { module: { initNavbar } } = await runnerImport('./src/scripts/features/navbar.ts', {
    configFile: false, envDir: false, resolve: { alias: testAliases },
  });
  globalThis.Element = class extends EventTarget {
    dataset = {};
    closest = t.mock.fn((selector) => selector === 'a');
    removeAttribute() {}
  };
  const elements = {};
  const toggle = t.mock.fn();
  globalThis.document = {
    getElementById: (id) => elements[id], querySelectorAll: () => [],
    documentElement: { classList: { contains: () => true, toggle } },
  };
  globalThis.window = { scrollY: 0 };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.Element;
  });
  function clickLink() {
    elements.leftbar = new Element();
    initNavbar();
    initNavbar();
    elements.leftbar.dispatchEvent(new Event('click'));
    assert.equal(elements.leftbar.closest.mock.callCount(), 1);
  }
  clickLink();
  elements['navbar-mobile-panel'] = new Element();
  elements['navbar-mobile-toggle'] = new Element();
  initNavbar();
  clickLink();
  assert.deepEqual(toggle.mock.calls.map(({ arguments: args }) => args), [
    ['argon-drawer-open', false], ['argon-drawer-open', false],
  ]);
});

test('抽屉隔离页头、正文和新增浮层，保留遮罩、子级弹窗及原有 inert', (t) => {
  const observed = new Map();
  globalThis.MutationObserver = class {
    constructor(callback) { this.callback = callback; }
    observe(parent) { observed.set(parent, this.callback); }
    disconnect() { observed.clear(); }
  };
  globalThis.HTMLElement = class {
    children = [];
    inert = false;
    constructor(parent, dialog = false) {
      this.parentElement = parent;
      this.dialog = dialog;
      if (parent) {
        parent.children.push(this);
        observed.get(parent)?.([{ addedNodes: [this] }]);
      }
    }
    contains(node) { return node === this || this.children.some((child) => child.contains(node)); }
    matches() { return this.dialog; }
  };
  const body = new HTMLElement();
  globalThis.document = { body };
  t.after(() => {
    delete globalThis.document;
    delete globalThis.HTMLElement;
    delete globalThis.MutationObserver;
  });

  const page = new HTMLElement(body);
  const filters = new HTMLElement(page);
  const grid = new HTMLElement(page);
  const panel = new HTMLElement(grid);
  const content = new HTMLElement(grid);
  const backdrop = new HTMLElement(grid);
  const dialog = new HTMLElement(grid, true);
  const alreadyInert = new HTMLElement(body);
  alreadyInert.inert = true;
  const restore = isolateBackground(panel, backdrop);
  const preview = new HTMLElement(body);
  const menu = new HTMLElement(panel);
  for (const el of [menu, panel, backdrop, dialog, page, grid]) assert.equal(el.inert, false);
  for (const el of [filters, content, preview, alreadyInert]) assert.equal(el.inert, true);
  restore();
  for (const el of [filters, content, preview, new HTMLElement(body)]) assert.equal(el.inert, false);
  assert.equal(alreadyInert.inert, true);
  assert.equal(observed.size, 0);
});

test('滚轮动画服从根元素锁定，并让组件自己的滚动优先', async (t) => {
  const { initWheelScroll } = await import('../src/scripts/features/wheel.ts');
  const root = { dataset: { scroll: 'ease' }, scrollHeight: 1000, overflowY: 'auto' };
  globalThis.document = Object.assign(new EventTarget(), { documentElement: root });
  globalThis.window = Object.assign(new EventTarget(), {
    scrollY: 0, matchMedia: () => ({ matches: false }), scrollTo: t.mock.fn(),
  });
  globalThis.HTMLElement = class {
    matches() { return false; }
  };
  let frame;
  globalThis.innerHeight = 500;
  globalThis.getComputedStyle = (el) => el;
  globalThis.requestAnimationFrame = (handler) => { frame = handler; return 1; };
  globalThis.cancelAnimationFrame = () => { frame = undefined; };
  t.after(() => {
    for (const key of ['window', 'document', 'HTMLElement', 'innerHeight', 'getComputedStyle',
      'requestAnimationFrame', 'cancelAnimationFrame']) delete globalThis[key];
  });

  initWheelScroll();
  const control = new HTMLElement();
  const wheel = () => window.dispatchEvent(Object.assign(new Event('wheel', { cancelable: true }), {
    deltaY: 20, deltaX: 0, composedPath: () => [control],
  }));
  control.overscrollBehaviorY = 'contain';
  assert.equal(wheel(), true);
  control.overscrollBehaviorY = 'auto';
  assert.equal(wheel(), false);
  root.overflowY = 'hidden';
  frame(performance.now() + 500);
  assert.equal(window.scrollTo.mock.callCount(), 0);
  assert.equal(wheel(), true);
  root.overflowY = 'auto';
  assert.equal(wheel(), false);
  frame(performance.now() + 500);
  assert.equal(window.scrollTo.mock.calls[0].arguments[0].top, 20);
});
