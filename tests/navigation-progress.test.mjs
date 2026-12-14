import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const { module: { initNavigationProgress } } = await runnerImport('./src/scripts/features/navigation-progress.ts', {
  configFile: false, envDir: false,
});

function navigation(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const dataset = {};
  globalThis.window = Object.assign(new EventTarget(), { setTimeout, clearTimeout });
  globalThis.document = Object.assign(new EventTarget(), {
    getElementById(id) {
      assert.equal(id, 'argon-top-progress');
      return { dataset };
    },
  });
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
  });
  initNavigationProgress();
  initNavigationProgress();
  function start(options = {}) {
    const controller = new AbortController();
    const request = Promise.withResolvers();
    const event = Object.assign(new Event('astro:before-preparation', { cancelable: true }), {
      signal: controller.signal, loader: () => request.promise, ...options,
    });
    document.dispatchEvent(event);
    return { controller, event, request, done: event.loader() };
  }
  return { start, dataset };
}

test('导航反馈跟随实际加载，等待和收尾都不延迟页面切换', async (t) => {
  const { start, dataset } = navigation(t);
  const first = start();
  assert.equal(dataset.state, 'loading');
  t.mock.timers.tick(10000);
  assert.equal(dataset.state, 'waiting');
  first.request.resolve();
  await first.done;
  assert.equal(dataset.state, 'done');
  const next = start();
  t.mock.timers.tick(500);
  assert.equal(dataset.state, 'waiting');
  next.request.resolve();
  await next.done;
  t.mock.timers.tick(400);
  assert.equal(dataset.state, undefined);
});

test('中止、失败和离开页面清空加载反馈，旧请求返回不影响新导航', async (t) => {
  const { start, dataset } = navigation(t);
  const first = start();
  first.controller.abort();
  assert.equal(dataset.state, undefined);
  const next = start();
  first.request.resolve();
  await first.done;
  assert.equal(dataset.state, 'loading');
  next.request.reject(new Error('offline'));
  await assert.rejects(next.done, /offline/);
  assert.equal(dataset.state, undefined);
  const fallback = start();
  fallback.event.preventDefault();
  fallback.request.resolve();
  await fallback.done;
  assert.equal(dataset.state, undefined);
  const last = start();
  window.dispatchEvent(new Event('pagehide'));
  last.request.resolve();
  await last.done;
  t.mock.timers.tick(500);
  assert.equal(dataset.state, undefined);
});

test('只为真实前进导航发入场通知，取消和加载失败都会撤销动画', async (t) => {
  const { start } = navigation(t);
  const sourceElement = new EventTarget();
  const signals = [];
  sourceElement.addEventListener('argon:entry', (event) => {
    assert.equal(event.bubbles, true);
    signals.push(event.detail);
  });
  const history = start({ sourceElement, navigationType: 'traverse' });
  history.request.resolve();
  await history.done;
  assert.equal(signals.length, 0);
  const push = () => start({ sourceElement, navigationType: 'push' });
  const aborted = push();
  assert.equal(signals.length, 1);
  assert.equal(signals[0].aborted, false);
  aborted.controller.abort();
  assert.equal(signals[0].aborted, true);
  aborted.request.resolve();
  await aborted.done;
  const failed = push();
  failed.request.reject(new Error('offline'));
  await assert.rejects(failed.done, /offline/);
  assert.equal(signals[1].aborted, true);
  const fallback = push();
  fallback.event.preventDefault();
  fallback.request.resolve();
  await fallback.done;
  assert.equal(signals[2].aborted, true);
});
