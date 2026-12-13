import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';

const { module: { initPost } } = await runnerImport('./src/scripts/features/post.ts', {
  configFile: false, envDir: false,
});

function shareDialog(t) {
  const dialog = Object.assign(new EventTarget(), {
    dataset: {}, open: true, isConnected: true,
    close() {
      this.open = false;
      this.dispatchEvent(new Event('close'));
    },
  });
  const status = { textContent: '' };
  const url = Object.assign(new EventTarget(), { focus: t.mock.fn(), select: t.mock.fn() });
  const copy = new EventTarget();
  const native = Object.assign(new EventTarget(), { dataset: {} });
  const elements = {
    'post-share': dialog, 'post-share-status': status, 'post-share-url': url,
    'post-share-copy': copy, 'post-share-native': native,
  };
  const pending = [];
  function defer() {
    const task = Promise.withResolvers();
    pending.push(task);
    return task.promise;
  }
  globalThis.document = { getElementById: (id) => elements[id] };
  navigator.clipboard = { writeText: defer };
  navigator.share = defer;
  t.after(() => {
    delete globalThis.document;
    delete navigator.clipboard;
    delete navigator.share;
  });
  initPost();
  function click(button) {
    button.dispatchEvent(new Event('click'));
    return pending.at(-1);
  }
  return { dialog, status, url, copy: () => click(copy), share: () => click(native) };
}

test('较早的复制失败不能覆盖后一次成功提示或抢走焦点', async (t) => {
  const { copy, status, url } = shareDialog(t);
  const first = copy();
  copy().resolve();
  await Promise.resolve();
  first.reject(new Error());
  await Promise.resolve();
  assert.equal(status.textContent, '链接已复制');
  assert.equal(url.focus.mock.callCount(), 0);
  assert.equal(url.select.mock.callCount(), 0);
});

test('重开分享弹窗后忽略旧操作，复制与系统分享只响应最后一次操作', async (t) => {
  const { dialog, status, url, copy, share } = shareDialog(t);
  const oldCopy = copy();
  dialog.close();
  dialog.open = true;
  oldCopy.resolve();
  await Promise.resolve();
  assert.equal(status.textContent, '');

  const oldShare = share();
  copy().reject(new Error());
  await Promise.resolve();
  oldShare.resolve();
  await Promise.resolve();
  assert.equal(dialog.open, true);
  assert.equal(status.textContent, '已选中链接，请手动复制');
  assert.equal(url.select.mock.callCount(), 1);

  share().resolve();
  await Promise.resolve();
  assert.equal(dialog.open, false);
  assert.equal(status.textContent, '');
});
