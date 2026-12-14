import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { initReading, destroyReading } from '../src/scripts/features/reading.ts';

test('正文图片的 11 种加载动画均为独立的本地 SVG', () => {
  const css = readFileSync(new URL('../src/styles/components/prose.css', import.meta.url), 'utf8');
  const animations = new Set();
  for (let index = 1; index <= 11; index++) {
    const path = '/public-loaders/' + index + '.svg';
    assert.ok(css.includes('[data-placeholder="loader' + index + '"] { background-image: url("' + path + '")'));
    const svg = readFileSync(new URL('../public' + path, import.meta.url), 'utf8');
    assert.match(svg, /<animate(?:Transform)?\b/);
    animations.add(svg);
  }
  assert.equal(animations.size, 11);
});

test('加载完成后移除占位图，失败或已缓存时不播放过渡', (t) => {
  t.after(() => {
    destroyReading();
    delete globalThis.document;
    delete globalThis.window;
  });
  globalThis.window = {};
  const image = (naturalWidth, complete = false) =>
    Object.assign(new EventTarget(), { dataset: {}, classList: new Set(), naturalWidth, complete });
  for (const [lazyEffect, expected] of [['none', []], ['fade', ['argon-image-loaded']], ['slideDown', ['argon-image-slide']]]) {
    const pending = image(300);
    const failed = image(0);
    const cached = image(300, true);
    globalThis.document = {
      documentElement: { dataset: { pangu: 'true', lazyPlaceholder: 'loader11', lazyEffect } },
      createTreeWalker: () => assert.fail('开启中西文间距也不应遍历或修改正文文本'),
      querySelector: () => ({ querySelectorAll: () => [pending, failed, cached] }),
    };
    initReading();
    assert.equal(pending.dataset.placeholder, 'loader11');
    assert.equal(failed.dataset.placeholder, 'loader11');
    pending.dispatchEvent(new Event('load'));
    failed.dispatchEvent(new Event('error'));
    for (const img of [pending, failed, cached]) assert.equal(img.dataset.placeholder, undefined);
    assert.deepEqual([...pending.classList], expected);
    assert.equal(failed.classList.size, 0);
    assert.equal(cached.classList.size, 0);
  }
});
