/** 文章详情页交互：过时提醒倒计时、分享弹窗（含本地微信二维码）与赞赏切换。 */
import { t } from '../../utils/i18n.ts';
import { byId, markElementBound } from '../core/dom';

/** 天数按完整的 24 小时计算，超过阈值的次日才提示。 */
export function outdatedMessage(notice: DOMStringMap, article: DOMStringMap, now = Date.now()) {
  const age = (date: string | undefined) => Math.floor((now - Date.parse(date || '')) / 86_400_000);
  const published = age(article.publishedAt);
  const modified = age(article.updatedAt ?? article.publishedAt);
  const days = notice.basis === 'published' ? published : modified;
  const threshold = Number(notice.days);
  if (!Number.isFinite(days) || notice.mode === 'never') return;
  if (notice.mode !== 'always' && !(threshold > 0 && days > threshold)) return;
  return notice.message?.replace(/%days%|%date_delta%/g, String(days))
    .replaceAll('%post_date_delta%', String(published))
    .replaceAll('%modify_date_delta%', String(modified));
}

function showOutdatedNotice(): void {
  const notice = byId('post-outdated');
  const article = byId('argon-article-body');
  if (!notice || !article || !markElementBound(notice)) return;
  const message = outdatedMessage(notice.dataset, article.dataset);
  if (!message) return;
  notice.querySelector('span')!.textContent = message;
  notice.hidden = false;
  if (!notice.hasAttribute('data-floating')) return;

  // 脱离文章卡片的变换和裁切。指针悬停或键盘操作时暂停倒计时。
  document.body.append(notice);
  let remaining = 8000;
  let started = 0;
  let timer: number | undefined;
  const close = () => {
    window.clearTimeout(timer);
    document.removeEventListener('astro:before-swap', close);
    notice.remove();
  };
  const updateTimer = () => {
    if (notice.matches(':hover, :focus-within')) {
      if (timer !== undefined) remaining -= performance.now() - started;
      window.clearTimeout(timer);
      timer = undefined;
    } else if (timer === undefined) {
      started = performance.now();
      timer = window.setTimeout(close, remaining);
    }
  };
  notice.style.setProperty('--notice-duration', remaining + 'ms');
  notice.querySelector('button')!.addEventListener('click', close);
  for (const event of ['pointerenter', 'pointerleave', 'focusin', 'focusout']) {
    notice.addEventListener(event, updateTimer);
  }
  document.addEventListener('astro:before-swap', close, { once: true });
  updateTimer();
}

/** 展开分享栏后才加载编码器，二维码和分享链接使用同一篇文章的公开地址。 */
async function renderWechatCode(panel: HTMLElement): Promise<void> {
  const image = panel.querySelector('img')!;
  try {
    const { renderSVG } = await import('uqr');
    const svg = renderSVG(panel.dataset.url!, { border: 4, pixelSize: 1 });
    image.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
  } catch {
    image.alt = t('二维码生成失败，请复制链接');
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
