// @ts-check
export const masonryWidths = { two: 650, three: 800, autoThreeAbove: 1000 };

/** 只有站点首页占满首屏，其他页面仍要立即加载首卡。
 * @template {string} T
 * @param {T} size
 * @param {boolean} home
 */
export function bannerSize(size, home) {
  return size === 'fullscreen' && !home ? 'full' : size;
}

/** 横幅隐藏时不取图，详情封面优先于透明设置。
 * @param {{ size: string; transparent: boolean; coverImage?: string }} banner
 * @param {string} [pageCover]
 */
export function bannerImage({ size, transparent, coverImage }, pageCover) {
  const clear = transparent && !pageCover;
  return { clear, image: clear || size === 'hide' ? undefined : pageCover || coverImage };
}

/** 配置页和主站按同一主栏宽度判断列数。
 * @param {string | undefined} mode
 * @param {number} width
 * @param {number} count
 */
export function masonryColumns(mode, width, count) {
  if (!mode?.startsWith('masonry')) return 1;
  const three = mode === 'masonry-3' || (mode === 'masonry-auto' && width > masonryWidths.autoThreeAbove);
  if (width < (three ? masonryWidths.three : masonryWidths.two)) return 1;
  return Math.max(1, Math.min(three ? 3 : 2, count));
}

/** @param {string} mode @param {string | undefined} logo */
export function brandVisibility(mode, logo) {
  return {
    showLogo: Boolean(logo) && !['none', 'text'].includes(mode),
    showText: ['both', 'text'].includes(mode) || (mode === 'auto' && !logo),
  };
}

/** 公告自动位置在两侧保留节点，由响应式布局决定实际显示哪一侧。
 * @param {Pick<import('../config/schema.ts').SiteConfig, 'rightbar'>} site
 */
export function announcementSettings(site) {
  const { showAnnouncement: enabled, announcementPosition: position, announcement } = site.rightbar;
  return {
    ...announcement, position, enabled,
    left: enabled && position !== 'right',
    right: enabled && position !== 'left',
  };
}
