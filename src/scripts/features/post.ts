import { byId, markElementBound } from '../core/dom';

/** 在阅读时计算间隔，静态文章也能在达到阈值后显示提醒。 */
function showOutdatedNotice(): void {
  const notice = byId('post-outdated');
  const article = byId('argon-article-body');
  if (!notice || !article || !markElementBound(notice)) return;
  const date = notice.dataset.basis === 'published' ? article.dataset.publishedAt : article.dataset.updatedAt;
  const days = Math.floor((Date.now() - Date.parse(date || '')) / 86_400_000);
  if (!Number.isFinite(days) || days < Number(notice.dataset.days)) return;
  notice.querySelector('span')!.textContent = notice.dataset.message!.replaceAll('%days%', String(days));
  if (notice.hasAttribute('data-floating')) {
    // 浮动提示脱离文章的入场变换和 overflow 裁切，随页面切换一并销毁。
    document.body.append(notice);
    notice.querySelector('button')!.addEventListener('click', () => notice.remove());
  }
  notice.hidden = false;
}

/** 展开分享栏后才加载编码器，二维码和分享链接使用同一篇文章的公开地址。 */
async function renderWechatCode(panel: HTMLElement): Promise<void> {
  const image = panel.querySelector('img')!;
  try {
    const { renderSVG } = await import('uqr');
    const svg = renderSVG(panel.dataset.url!, { border: 4, pixelSize: 1 });
    image.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
  } catch {
    image.alt = '二维码生成失败，请复制链接';
  }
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
    status.textContent = '正在复制链接…';
    try {
      await navigator.clipboard.writeText(url.value);
      if (!isCurrent(id)) return;
      status.textContent = '链接已复制';
      timer = setTimeout(() => dialog.close(), 5000);
    } catch {
      if (!isCurrent(id)) return;
      url.hidden = false;
      native.hidden = typeof navigator.share !== 'function';
      url.focus();
      url.select();
      status.textContent = '已选中链接，请手动复制';
    }
  });

  native.addEventListener('click', async () => {
    const id = ++actionId;
    try {
      await navigator.share({ title: document.title, url: url.value });
      if (isCurrent(id)) dialog.close();
    } catch (error) {
      if (!isCurrent(id) || (error instanceof DOMException && error.name === 'AbortError')) return;
      status.textContent = '系统分享不可用，请复制链接';
    }
  });
}

export function initPost(): void {
  showOutdatedNotice();
  initCopyLink();
  const trigger = byId('share_show');
  if (!markElementBound(trigger)) return;

  const channels = byId('share')!;
  const wechat = byId('share_wechat');
  const panel = byId('wechat-qrcode');
  trigger.addEventListener('click', (event) => {
    trigger.setAttribute('aria-expanded', 'true');
    channels.inert = false;
    if (event.detail === 0) channels.querySelector<HTMLElement>('button, a')?.focus({ preventScroll: true });
    if (panel) void renderWechatCode(panel);
  }, { once: true });

  // 触屏和键盘使用原生 popover 的点击、外部关闭和 Escape 行为。
  if (!wechat || !panel) return;
  wechat.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse') return;
    panel.showPopover();
    wechat.addEventListener('pointerleave', () => panel.hidePopover(), { once: true });
  });
}
