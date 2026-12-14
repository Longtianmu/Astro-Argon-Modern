/** 在横幅图片后同步执行。站点刷新时立即加载上次成功显示的壁纸。 */
import { bingUrl } from '../utils/bing.js';
import { bingBannerImage, bingStorageKey } from './core/bing-cache';

function restoreBingBanner() {
  const image = bingBannerImage();
  if (!image || image.hasAttribute('src')) return;
  try {
    const url = bingUrl(JSON.parse(sessionStorage.getItem(bingStorageKey) || 'null')?.id);
    if (!url) return;
    image.onload = () => { image.hidden = false; };
    image.src = url;
  } catch { /* 禁用存储或缓存损坏时等待正常取图。 */ }
}

restoreBingBanner();
