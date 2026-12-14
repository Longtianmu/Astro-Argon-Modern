import assert from 'node:assert/strict';
import test from 'node:test';
import { runnerImport } from 'vite';
import { loadFeature } from './fixtures/vite.mjs';

const { module: { initPostShare } } = await runnerImport('./src/scripts/features/post-share.ts', {
  configFile: false, envDir: false,
});

test('分享立即展开链接，只等待增强按钮，离开原页面后不初始化旧控件', { timeout: 10000 }, async (t) => {
  const loading = Promise.withResolvers();
  const loaded = Promise.withResolvers();
  const { initPost } = await loadFeature(t, 'post', {
    plugins: [{
      name: 'lazy-share',
      async load(id) {
        if (!id.endsWith('/features/post-share.ts')) return;
        loading.resolve();
        await loaded.promise;
        return 'export const initPostShare = document.onShare';
      },
    }],
  });
  const onShare = t.mock.fn();
  const elements = { share: { tagName: 'H2' } };
  globalThis.document = { getElementById: (id) => elements[id], onShare };
  t.after(() => { loaded.resolve(); delete globalThis.document; });
  function mount(interactive) {
    const ready = Promise.withResolvers();
    const buttons = interactive ? [{ disabled: false }] : [];
    const button = elements.share_show = Object.assign(new EventTarget(), {
      dataset: {}, isConnected: true,
      getAttribute: (name) => name === 'aria-controls' ? 'argon-post-share-channels' : null,
      setAttribute(name, value) { if (name === 'aria-expanded') this.expanded = value; },
    });
    const channels = elements['argon-post-share-channels'] = {
      inert: true, querySelectorAll: () => buttons, setAttribute() {},
      removeAttribute(name) { if (name === 'aria-busy') ready.resolve(); },
    };
    initPost();
    initPost();
    return { button, channels, buttons, ready: ready.promise };
  }
  const links = mount(false);
  links.button.dispatchEvent(new Event('click'));
  assert.equal(links.button.expanded, 'true');
  assert.equal(links.channels.inert, false);
  assert.equal(onShare.mock.callCount(), 0);
  const old = mount(true);
  old.button.dispatchEvent(new Event('click'));
  await loading.promise;
  assert.equal(old.channels.inert, false);
  assert.equal(old.buttons[0].disabled, true);
  old.button.isConnected = false;
  const current = mount(true);
  current.button.dispatchEvent(new Event('click'));
  loaded.resolve();
  await current.ready;
  assert.equal(onShare.mock.callCount(), 1);
  assert.equal(old.buttons[0].disabled, true);
  assert.equal(current.buttons[0].disabled, false);
  assert.equal(current.channels.inert, false);
});

test('仅微信分享且二维码无法显示时，保留可选中的公开文章地址', { timeout: 10000 }, async (t) => {
  const { initPostShare } = await loadFeature(t, 'post-share');
  const fallback = Promise.withResolvers();
  const wechat = new EventTarget();
  const panel = {
    dataset: { url: 'https://example.invalid/blog/guide' },
    querySelector() { return { set src(_value) { throw new Error('无法写入二维码图像'); } }; },
    replaceChildren(...children) { fallback.resolve(children); },
  };
  globalThis.document = {
    getElementById: (id) => ({ share_wechat: wechat, 'wechat-qrcode': panel })[id],
    createElement: () => Object.assign(new EventTarget(), { setAttribute() {}, select: t.mock.fn() }),
  };
  t.after(() => { delete globalThis.document; });
  initPostShare();
  const [hint, field] = await fallback.promise;
  assert.match(hint.textContent, /请复制链接/);
  assert.equal(field.value, panel.dataset.url);
  assert.equal(field.readOnly, true);
  field.dispatchEvent(new Event('focus'));
  assert.equal(field.select.mock.callCount(), 1);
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
    if (dialog.open) dialog.close();
    delete globalThis.document;
    delete navigator.clipboard;
    delete navigator.share;
  });
  initPostShare();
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
