/** 桌面导航和移动菜单。 */
import { byId, markElementBound, queryAll } from '../core/dom';
import { desktopQuery, sidebarMenuBottom } from '../core/sidebar';
import { setDrawerOpen } from './drawer';

export function setMobileMenuOpen(open: boolean): void {
  const panel = byId<HTMLDialogElement>('navbar-mobile-panel');
  if (!panel || panel.open === open) return;
  if (open) {
    panel.showModal();
    byId('navbar-mobile-toggle')?.setAttribute('aria-expanded', 'true');
  } else {
    panel.close();
  }
}

/** 从横幅标题区到首张卡片逐渐加深顶栏，越过前三成后开启模糊。 */
export function measureNavbarScroll(scrollTop: number) {
  const banner = byId('banner_container');
  const content = byId('argon-page-content');
  const header = byId('navbar-main');
  if (!banner || !content || !header || header.dataset.mode === 'static') return;

  const start = banner.offsetTop - 75;
  const end = content.offsetTop - 75;
  const progress = header.dataset.noBanner !== undefined ? 1 : Math.min(1, Math.max(0, (scrollTop - start) / Math.max(1, end - start)));
  const canHide = header.dataset.mode === 'auto' && sidebarMenuBottom(content) <= 10;
  return { progress, canHide };
}

let lastScrollTop = 0;

export function updateNavbarScroll(state: ReturnType<typeof measureNavbarScroll>, scrollTop: number): void {
  const header = byId('navbar-main');
  if (!header || !state) return;
  const { progress, canHide } = state;
  if (header.dataset.mode === 'auto') {
    if (!canHide || scrollTop !== lastScrollTop) {
      header.classList.toggle('navbar-hidden', canHide && scrollTop > lastScrollTop);
    }
    lastScrollTop = Math.max(0, scrollTop);
  }
  const opacity = String(progress * 0.65);
  if (header.style.getPropertyValue('--navbar-opacity') === opacity) return;
  header.style.setProperty('--navbar-opacity', opacity);
  header.classList.toggle('navbar-scrolled', progress > 0);
  header.classList.toggle('navbar-blurred', progress > 0.3);
}

/** 切换到桌面布局时，仅单栏模式继续使用侧栏抽屉。 */
export function initNavbarBreakpointWatcher(): void {
  const mq = window.matchMedia(desktopQuery);
  mq.addEventListener('change', (event) => {
    if (!event.matches) return;
    setMobileMenuOpen(false);
    if (document.documentElement.dataset.layout !== 'single') setDrawerOpen(false);
  });
}

export function initNavbar(): void {
  lastScrollTop = window.scrollY;
  for (const menu of queryAll<HTMLDetailsElement>('.argon-nav-dropdown')) {
    if (!markElementBound(menu)) continue;
    // 触屏和键盘使用原生 summary，鼠标悬停在父链接上也能打开子菜单。
    const item = menu.parentElement!;
    // 由悬停打开后，首次点击分组不会立即触发原生反向切换。
    let hovered = false;
    menu.querySelector('summary')?.addEventListener('click', (event) => {
      if (hovered && menu.open && event.detail > 0) event.preventDefault();
      hovered = false;
    });
    item.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') {
        hovered = !menu.open;
        menu.open = true;
      }
    });
    item.addEventListener('pointerleave', (event) => {
      hovered = false;
      if (event.pointerType === 'mouse' && !menu.matches(':focus-within')) menu.open = false;
    });
    item.addEventListener('focusout', (event) => {
      if (!item.contains(event.relatedTarget as Node | null)) menu.open = false;
    });
  }

  const mobileBtn = byId('navbar-mobile-toggle');
  const panel = byId<HTMLDialogElement>('navbar-mobile-panel');
  if (!panel || !markElementBound(mobileBtn)) return;
  mobileBtn.addEventListener('click', () => setMobileMenuOpen(true));
  panel.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('a')) panel.close();
  });

  // 原生 close 事件覆盖按钮、Escape 和链接跳转。
  panel.addEventListener('close', () => {
    mobileBtn.setAttribute('aria-expanded', String(panel.open));
  });
}

export function closeDesktopMenu(target?: HTMLElement): void {
  const menu = document.querySelector<HTMLDetailsElement>('.argon-nav-dropdown[open]');
  if (!menu || (target && menu.contains(target))) return;
  if (!target && menu.matches(':focus-within')) menu.querySelector('summary')?.focus();
  menu.open = false;
}
