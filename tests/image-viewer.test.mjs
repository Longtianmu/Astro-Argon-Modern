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
    getElementById: () => dialog, querySelectorAll: () => [first, second], createElement: () => new Element(),
  });
  globalThis.window = { clearTimeout, matchMedia: (query) => ({ matches: query.includes('reduced-motion') }) };
  globalThis.Image = Element;
  globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  t.after(() => {
    for (const key of ['document', 'window', 'Image', 'ResizeObserver']) delete globalThis[key];
  });
  initImageViewer();
  first.dispatchEvent(new Event('click'));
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
