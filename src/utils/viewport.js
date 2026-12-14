// @ts-check
// 视口断点与桌面网格取自站点 CSS，由 layout-contracts 测试核对对应选择器。
export const layoutBreakpoints = { tablet: 768, desktop: 901, triple: 1101, wide: 1700 };
export const desktopGrid = { sidebar: 240, gap: 40, wideWidth: 1500 };

/** 配置页按宽屏桌面估算。主站测量列表时会加回与页面两侧相等的内边距。
 * @param {string} mode
 * @param {number} width
 */
export function desktopListWidth(mode, width) {
  const sidebars = mode === 'single' ? 0 : mode === 'triple' ? 2 : 1;
  return width - (desktopGrid.sidebar + desktopGrid.gap) * sidebars;
}
