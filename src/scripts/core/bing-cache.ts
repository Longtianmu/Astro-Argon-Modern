/** 首帧恢复和后台换图只共享图片位置与浏览器缓存键。 */
export const bingStorageKey = 'argon-bing-wallpaper';

export function bingBannerImage() {
  return document.querySelector<HTMLImageElement>('#banner > img[data-bing]');
}
