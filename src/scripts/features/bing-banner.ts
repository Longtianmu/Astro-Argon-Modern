/** 前台按站点时区核对换图，返回后台标签或浏览器历史页时立即补查。 */
import { bingRoute } from '../../routes.ts';
import { bingUrl, createBingSource } from '../../utils/bing.js';
import { routeHref } from '../../utils/url';

let source: ReturnType<typeof createBingSource> | undefined;

export function initBingBanner() {
  const image = document.querySelector<HTMLImageElement>('#banner > img.banner-cover[data-bing]');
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
        sessionStorage.setItem('argon-bing-wallpaper', JSON.stringify({ id }));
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
