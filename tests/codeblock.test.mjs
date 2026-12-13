import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const { module: { initCodeblocks } } = await runnerImport('./src/scripts/features/codeblock.ts', {
  configFile: false, envDir: false,
});

function codeblock(title) {
  const classes = new Set();
  const feedback = { textContent: '' };
  const button = {
    title,
    classList: { add: (name) => classes.add(name), remove: (name) => classes.delete(name) },
    closest: () => button,
    getAttribute: (name) => name === 'data-code-action' ? 'copy' : button[name],
    setAttribute: (name, value) => { button[name] = value; },
  };
  const block = {
    dataset: {},
    querySelector(selector) {
      if (selector === 'pre code') return { textContent: 'sample' };
      return selector === '.argon-code-feedback' ? feedback : null;
    },
    addEventListener(type, handler) { this[type] = handler; },
  };
  const click = () => block.click({ target: button });
  const state = () => [button.title, classes.has('is-active')];
  return { block, click, state, feedback };
}

test('窄屏换行随窗口变化，手动切换只锁定当前块，换页后不重复监听', (t) => {
  function sample() {
    const { block } = codeblock('换行');
    block.dataset.wrapMobile = '';
    const classes = new Set();
    const classList = {
      contains: (name) => classes.has(name),
      toggle: (name, on) => on ? classes.add(name) : classes.delete(name),
    };
    const button = {
      classList, closest: () => button,
      getAttribute: () => 'wrap',
      setAttribute(name, value) { this[name] = value; },
    };
    block.classList = classList;
    block.querySelector = (selector) => selector === '[data-code-action="wrap"]' ? button : null;
    return {
      block, click: () => block.click({ target: button }),
      check(wrapped) {
        assert.equal(classes.has('wrap-lines'), wrapped);
        assert.equal(classes.has('is-active'), wrapped);
        assert.equal(button['aria-pressed'], String(wrapped));
      },
    };
  }
  const first = sample();
  const second = sample();
  let blocks = [first.block, second.block];
  const media = { matches: true, addEventListener: t.mock.fn() };
  globalThis.window = { matchMedia: () => media };
  globalThis.document = { querySelectorAll: (selector) => selector === '.argon-codeblock'
    ? blocks : blocks.filter((block) => 'wrapMobile' in block.dataset) };
  t.after(() => {
    delete globalThis.document;
    delete globalThis.window;
  });
  initCodeblocks();
  first.check(true);
  first.click();
  first.check(false);
  second.check(true);
  function resize(matches) {
    media.matches = matches;
    media.addEventListener.mock.calls[0].arguments[1](media);
  }
  resize(false);
  second.check(false);
  resize(true);
  first.check(false);
  second.check(true);
  const next = sample();
  blocks = [next.block];
  initCodeblocks();
  initCodeblocks();
  next.check(true);
  resize(false);
  next.check(false);
  second.check(true);
  assert.equal(media.addEventListener.mock.callCount(), 1);
});

test('连续复制时各按钮在各自最后一次复制成功 1.5 秒后恢复原标题和样式', async (t) => {
  const first = codeblock('复制示例');
  const second = codeblock('复制代码');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.window = globalThis;
  globalThis.document = { querySelectorAll: () => [first.block, second.block] };
  navigator.clipboard = { writeText: async () => {} };
  t.after(() => {
    delete navigator.clipboard;
    delete globalThis.document;
    delete globalThis.window;
  });

  initCodeblocks();
  first.click();
  second.click();
  await Promise.resolve();
  assert.deepEqual(first.state(), ['已复制', true]);
  assert.deepEqual(second.state(), ['已复制', true]);
  assert.equal(first.feedback.textContent, '已复制');

  t.mock.timers.tick(500);
  first.click();
  await Promise.resolve();
  t.mock.timers.tick(1000);
  assert.deepEqual(first.state(), ['已复制', true]);
  assert.deepEqual(second.state(), ['复制代码', false]);

  t.mock.timers.tick(500);
  assert.deepEqual(first.state(), ['复制示例', false]);
  assert.equal(first.feedback.textContent, '');
});

test('剪贴板被拒绝时显示失败，之前的请求晚完成也不会覆盖提示', async (t) => {
  const { block, click, state, feedback } = codeblock('复制代码');
  const pending = Promise.withResolvers();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.window = globalThis;
  globalThis.document = { querySelectorAll: () => [block] };
  navigator.clipboard = { writeText: () => pending.promise };
  t.after(() => {
    delete navigator.clipboard;
    delete globalThis.document;
    delete globalThis.window;
  });
  initCodeblocks();
  click();
  navigator.clipboard.writeText = async () => { throw new Error('denied'); };
  click();
  await Promise.resolve();
  assert.equal(feedback.textContent, '复制失败');
  pending.resolve();
  await Promise.resolve();
  assert.deepEqual(state(), ['复制失败', false]);
  t.mock.timers.tick(1500);
  assert.equal(feedback.textContent, '');
  assert.deepEqual(state(), ['复制代码', false]);
});
