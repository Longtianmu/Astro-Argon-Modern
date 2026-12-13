/** 导航栏与侧栏抽屉。 */
import { revealCurrentTocLink } from './toc';
import { byId, markElementBound, queryAll, syncBodyScrollLock } from '../core/dom';

export const desktopQuery = '(min-width: 901px)';

function isDrawerModeActive(): boolean {
  return !window.matchMedia(desktopQuery).matches || window.__argonPreferences?.layoutMode === 'single';
}

/** 只在开关状态变化时移动焦点，避免页面初始化时抢走焦点。 */
export function setDrawerOpen(open: boolean): void {
  const effectiveOpen = open && isDrawerModeActive();
  const root = document.documentElement;
  if (root.classList.contains('argon-drawer-open') === effectiveOpen) return;
  root.classList.toggle('argon-drawer-open', effectiveOpen);
  for (const section of queryAll('#navbar-main, #banner, #argon-main-content, #rightbar, #float_action_buttons')) {
    section.inert = effectiveOpen;
  }
  const drawer = byId('leftbar');
  if (effectiveOpen) drawer?.addEventListener('keydown', keepDrawerFocus);
  else drawer?.removeEventListener('keydown', keepDrawerFocus);
  syncBodyScrollLock();
  const toggle = byId('fabtn_open_sidebar');
  toggle?.setAttribute('aria-expanded', String(effectiveOpen));
  const focusTarget = effectiveOpen ? byId('leftbar-drawer-close') : toggle;
  focusTarget?.focus({ preventScroll: true });
  if (effectiveOpen) revealCurrentTocLink();
}

function keepDrawerFocus(event: KeyboardEvent): void {
  if (event.key !== 'Tab') return;
  const controls = queryAll('#leftbar :is(a[href], button, input, summary, [tabindex])')
    .filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length);
  const first = controls[0];
  const last = controls.at(-1);
  if (event.target !== (event.shiftKey ? first : last)) return;
  event.preventDefault();
  (event.shiftKey ? last : first)?.focus();
}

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
export function measureNavbarScroll(scrollTop: number): number | undefined {
  const banner = byId('banner_container');
  const content = byId('argon-page-content');
  if (!banner || !content) return;

  const start = banner.offsetTop - 75;
  const end = content.offsetTop - 75;
  return Math.min(1, Math.max(0, (scrollTop - start) / Math.max(1, end - start)));
}

let lastScrollTop = 0;

export function updateNavbarScroll(progress: number | undefined, scrollTop: number): void {
  const header = byId('navbar-main');
  if (!header || progress === undefined) return;
  if (header.dataset.mode === 'auto' && (Math.abs(scrollTop - lastScrollTop) >= 6 || scrollTop <= 0)) {
    header.classList.toggle('navbar-hidden', scrollTop > 90 && scrollTop > lastScrollTop);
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
    if (window.__argonPreferences?.layoutMode !== 'single') setDrawerOpen(false);
  });
}

export function initNavbar(): void {
  lastScrollTop = window.scrollY;
  for (const menu of queryAll<HTMLDetailsElement>('.argon-nav-dropdown')) {
    if (!markElementBound(menu)) continue;
    // 触屏和键盘使用原生 summary，鼠标悬停在父链接上也能打开子菜单。
    const item = menu.parentElement!;
    item.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') menu.open = true;
    });
    item.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'mouse' && !menu.matches(':focus-within')) menu.open = false;
    });
    item.addEventListener('focusout', (event) => {
      if (!item.contains(event.relatedTarget as Node | null)) menu.open = false;
    });
  }

  const mobileBtn = byId('navbar-mobile-toggle');
  const panel = byId<HTMLDialogElement>('navbar-mobile-panel');
  if (!panel || !markElementBound(mobileBtn)) return;

  // 在链接事件到达 Astro 路由前解除正文的 inert，让锚点能接收焦点。
  byId('leftbar')?.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('a')) setDrawerOpen(false);
  });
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

/** 关闭分类或标签弹窗时保留抽屉；点击具体词条跳转时一并收起。 */
export function handleDrawerClick(target: HTMLElement): boolean {
  const term = target.closest('.taxonomy-badge');
  if (term) {
    term.closest('dialog')?.close();
    setDrawerOpen(false);
    return true;
  }

  if (target.closest('#fabtn_open_sidebar')) {
    setDrawerOpen(!document.documentElement.classList.contains('argon-drawer-open'));
    return true;
  }

  if (target.closest('#argon-drawer-backdrop, #leftbar-drawer-close')) {
    setDrawerOpen(false);
  }

  return false;
}
