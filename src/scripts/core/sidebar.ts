/** 侧栏几何与可见区域。导航栏、抽屉和目录在同一处判断布局。 */
import { drawerIds } from '@/components/ui/ids';
import { layoutBreakpoints } from '../../utils/viewport.js';
import { byId } from './dom';

export const desktopQuery = `(min-width: ${layoutBreakpoints.desktop}px)`;

export function isDrawerModeActive(): boolean {
  return !window.matchMedia(desktopQuery).matches || document.documentElement.dataset.layout === 'single';
}

export function isDrawerOpen(): boolean {
  return document.documentElement.classList.contains('argon-drawer-open');
}

export function sidebarMenuBottom(content: HTMLElement): number {
  const menu = byId('leftbar_part1');
  if (!menu) return Infinity;
  // 移动端的菜单在固定抽屉中，按放回正文左栏后的位置计算。
  return isDrawerModeActive()
    ? content.getBoundingClientRect().top + menu.offsetTop + menu.offsetHeight
    : menu.getBoundingClientRect().bottom;
}

/** 只移动目录的滚动区域，避免 scrollIntoView 把正文带回侧栏顶部。 */
export function revealTocLink(link: HTMLElement): void {
  const panel = isDrawerOpen()
    ? byId(drawerIds.panel) : byId('leftbar_pane_catalog');
  if (!link.getClientRects().length || !panel?.clientHeight || panel.scrollHeight <= panel.clientHeight) return;
  const bounds = panel.getBoundingClientRect();
  const item = link.getBoundingClientRect();
  if (item.top < bounds.top || item.bottom > bounds.bottom) {
    panel.scrollTop += item.top - bounds.top - (bounds.height - item.height) / 2;
  }
}

export function revealCurrentTocLink(): void {
  const link = byId('leftbar_pane_catalog')?.querySelector<HTMLElement>('[data-toc-link][aria-current]');
  if (link) revealTocLink(link);
}
