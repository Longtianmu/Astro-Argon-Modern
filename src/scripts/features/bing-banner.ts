/** 前台按站点时区核对换图，返回后台标签或浏览器历史页时立即补查。 */
import { bingRoute } from '../../routes.ts';
import { bingUrl, createBingSource } from '../../utils/bing.js';
import { routeHref } from '../../utils/url';

const storageKey = 'argon-bing-wallpaper';
let source: ReturnType<typeof createBingSource> | undefined;

function bannerImage() {
  return document.querySelector<HTMLImageElement>('#banner > img[data-bing]');
}

/** 仅在整页载入时恢复旧图，保留站内切换时已加载的图片。 */
export function restoreBingBanner() {
  const image = bannerImage();
  if (!image || image.hasAttribute('src')) return;
  try {
    const url = bingUrl(JSON.parse(sessionStorage.getItem(storageKey) || 'null')?.id);
    if (!url) return;
    image.onload = () => { image.hidden = false; };
    image.src = url;
  } catch { /* 禁用存储或缓存损坏时等待正常取图。 */ }
}

export function initBingBanner() {
  if (!import.meta.env.BING_BANNER) return;
  const image = bannerImage();
  if (!image) return;
  const banner = image.parentElement!;
  const current = source ??= createBingSource(import.meta.env.SITE_TIME_ZONE,
    import.meta.env.WORDPRESS ? routeHref(bingRoute) : undefined);
  const controller = new AbortController();
  const { signal } = controller;
  let busy = false;

  const refresh = async () => {
    if (busy || document.hidden) return;
    busy = true;
    try {
      const id = await current();
      if (signal.aborted) return;
      const url = bingUrl(id);
      if (!url) {
        if (!image.hasAttribute('src') || (image.complete && !image.naturalWidth)) delete banner.dataset.bing;
        return;
      }
      if (image.src === url && !image.hidden) return;

      // 旧图一直保留到新图解码成功。首次加载直接使用页面中的 img。
      const next = image.hasAttribute('src') && image.src !== url ? new Image() : image;
      next.referrerPolicy = 'no-referrer';
      next.fetchPriority = 'high';
      if (next.src !== url || (next.complete && !next.naturalWidth)) next.src = url;
      await next.decode();
      if (signal.aborted || !image.isConnected) return;
      if (next !== image) image.src = url;
      image.hidden = false;
      banner.dataset.bing = 'true';
      try {
        sessionStorage.setItem(storageKey, JSON.stringify({ id }));
      } catch { /* 禁用存储不影响显示。 */ }
    } catch {
      if (!signal.aborted && image.hidden) delete banner.dataset.bing;
    } finally {
      busy = false;
    }
  };

  const timer = window.setInterval(refresh, 60_000);
  document.addEventListener('visibilitychange', refresh, { signal });
  window.addEventListener('pageshow', refresh, { signal });
  document.addEventListener('astro:before-swap', () => {
    window.clearInterval(timer);
    controller.abort();
  }, { once: true });
  void refresh();
}
