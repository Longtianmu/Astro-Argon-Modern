/** 文章分享、复制链接与微信二维码。 */
import { t } from '../../utils/i18n.ts';
import { byId, copyField, markElementBound } from '../core/dom';

/** 展开分享栏后才加载编码器，二维码和分享链接使用同一篇文章的公开地址。 */
async function renderWechatCode(wechat: HTMLElement, panel: HTMLElement): Promise<void> {
  const image = panel.querySelector('img')!;
  try {
    const { renderSVG } = await import('uqr');
    const svg = renderSVG(panel.dataset.url!, { border: 4, pixelSize: 1 });
    image.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
  } catch {
    const hint = document.createElement('p');
    hint.textContent = t('二维码生成失败，请复制链接');
    panel.replaceChildren(hint, copyField(panel.dataset.url!, t('文章链接')));
    return;
  }
  // 降级时只用原生点击打开，避免指针移向复制框时关闭浮层。
  wechat.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse') return;
    panel.showPopover();
    wechat.addEventListener('pointerleave', () => panel.hidePopover(), { once: true });
  });
}

function initCopyLink(): void {
  const dialog = byId<HTMLDialogElement>('post-share');
  if (!markElementBound(dialog)) return;

  const url = byId<HTMLInputElement>('post-share-url')!;
  const status = byId('post-share-status')!;
  const native = byId('post-share-native')!;
  let actionId = 0;
  let timer: ReturnType<typeof setTimeout>;
  function resetStatus(): number {
    clearTimeout(timer);
    status.textContent = '';
    return ++actionId;
  }
  const isCurrent = (id: number) => id === actionId && dialog.open && dialog.isConnected;

  // 关闭或重试后，旧的剪贴板请求不能覆盖提示或抢走焦点。
  dialog.addEventListener('beforetoggle', resetStatus);
  dialog.addEventListener('close', () => {
    if (!dialog.open) resetStatus();
  });
  url.addEventListener('click', () => url.select());
  byId('post-share-copy')!.addEventListener('click', async () => {
    if (!dialog.open) dialog.show();
    const id = resetStatus();
    url.value = document.URL;
    url.hidden = true;
    native.hidden = true;
    status.textContent = t('正在复制链接…');
    try {
      await navigator.clipboard.writeText(url.value);
      if (!isCurrent(id)) return;
      status.textContent = t('链接已复制');
      timer = setTimeout(() => dialog.close(), 5000);
    } catch {
      if (!isCurrent(id)) return;
      url.hidden = false;
      native.hidden = typeof navigator.share !== 'function';
      url.focus();
      url.select();
      status.textContent = t('已选中链接，请手动复制');
    }
  });

  native.addEventListener('click', async () => {
    const id = ++actionId;
    try {
      await navigator.share({ title: document.title, url: url.value });
      if (isCurrent(id)) dialog.close();
    } catch (error) {
      if (!isCurrent(id) || (error instanceof DOMException && error.name === 'AbortError')) return;
      status.textContent = t('系统分享不可用，请复制链接');
    }
  });
}

export function initPostShare(): void {
  initCopyLink();
  const wechat = byId('share_wechat');
  const panel = byId('wechat-qrcode');
  // 触屏和键盘使用原生 popover 的点击、外部关闭和 Escape 行为。
  if (wechat && panel) void renderWechatCode(wechat, panel);
}
