// @ts-check
/** 配置页和主站按同一主栏宽度判断列数。
 * @param {string | undefined} mode
 * @param {number} width
 * @param {number} count
 */
export function masonryColumns(mode, width, count) {
  if (!mode?.startsWith('masonry')) return 1;
  const columns = mode === 'masonry-3' || (mode === 'masonry-auto' && width > 1000) ? 3 : 2;
  return width < (columns === 3 ? 800 : 650) ? 1 : Math.max(1, Math.min(columns, count));
}

/** @param {string} mode @param {string | undefined} logo */
export function brandVisibility(mode, logo) {
  return {
    showLogo: Boolean(logo) && !['none', 'text'].includes(mode),
    showText: ['both', 'text'].includes(mode) || (mode === 'auto' && !logo),
  };
}

/** 自动位置在两侧保留节点，由响应式布局决定实际显示哪一侧。
 * @param {boolean} enabled
 * @param {'auto' | 'left' | 'right'} position
 */
export function announcementSides(enabled, position) {
  return { left: enabled && position !== 'right', right: enabled && position !== 'left' };
}
