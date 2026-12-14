/** 文章详情页的过时提醒与可选控件。 */
import { t } from '../../utils/i18n.ts';
import { byId, copyField, markElementBound, queryAll } from '../core/dom';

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

/** 分享栏在文末，鼠标移入或键盘聚焦时再预取复制链接、二维码等交互。 */
function bindShare(): void {
  const trigger = byId('share_show');
  const panelId = trigger?.getAttribute('aria-controls');
  const channels = panelId && byId(panelId);
  if (!channels || !markElementBound(trigger)) return;
  const buttons = queryAll<HTMLButtonElement>('button', channels);
  const load = () => import('./post-share').catch(() => null);
  if (buttons.length) {
    const prefetch = () => { void load(); };
    trigger.addEventListener('pointerenter', prefetch, { once: true });
    trigger.addEventListener('focus', prefetch, { once: true });
  }
  trigger.addEventListener('click', async (event) => {
    // 链接立即可用。只在模块到达前禁用需要脚本的按钮。
    const keyboard = event.detail === 0 && document.activeElement === trigger;
    for (const button of buttons) button.disabled = true;
    trigger.setAttribute('aria-expanded', 'true');
    channels.inert = false;
    if (keyboard) channels.focus({ preventScroll: true });
    if (buttons.length) {
      channels.setAttribute('aria-busy', 'true');
      const module = await load();
      if (!trigger.isConnected) return;
      if (module) {
        module.initPostShare();
        for (const button of buttons) button.disabled = false;
      } else {
        for (const button of buttons) button.remove();
        channels.append(copyField(document.URL, t('文章链接')));
      }
      channels.removeAttribute('aria-busy');
    }
    if (keyboard && document.activeElement === channels) {
      channels.querySelector<HTMLElement>('button, a, input')?.focus({ preventScroll: true });
    }
  }, { once: true });
}

/** 提醒可能改变排版，先同步处理。切页时丢弃尚未加载完的预览操作。 */
export function initPost(): void {
  showOutdatedNotice();
  bindShare();
  const viewer = byId('argon-image-viewer');
  if (viewer && document.querySelector('#argon-article-body .post-content img')) {
    void import('./image-viewer').then(({ initImageViewer }) => {
      if (viewer.isConnected) initImageViewer();
    }).catch((error) => console.warn('无法加载图片预览', error));
  }
}
