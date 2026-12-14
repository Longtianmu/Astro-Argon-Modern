/** 导航栏与侧栏抽屉。 */
import { isolateBackground } from '../core/isolate';
import { revealCurrentTocLink } from './toc';
import { byId, markElementBound, queryAll } from '../core/dom';

export const desktopQuery = '(min-width: 901px)';

function isDrawerModeActive(): boolean {
  return !window.matchMedia(desktopQuery).matches || window.__argonTheme?.state?.layoutMode === 'single';
}

let restoreBackground: (() => void) | undefined;

/** 只在开关状态变化时移动焦点，避免页面初始化时抢走焦点。 */
export function setDrawerOpen(open: boolean): void {
  const effectiveOpen = open && isDrawerModeActive();
  const keyboard = effectiveOpen && document.activeElement?.matches(':focus-visible');
  const root = document.documentElement;
  if (root.classList.contains('argon-drawer-open') === effectiveOpen) return;
  root.classList.toggle('argon-drawer-open', effectiveOpen);
  const drawer = byId('leftbar');
  restoreBackground?.();
  restoreBackground = effectiveOpen && drawer ? isolateBackground(drawer, byId('argon-drawer-backdrop')) : undefined;
  if (drawer) {
    if (effectiveOpen) {
      // 可滚动的抽屉自身也是一个键盘停靠点，可以用方向键和翻页键浏览长目录。
      drawer.tabIndex = 0;
      drawer.setAttribute('role', 'dialog');
      drawer.setAttribute('aria-modal', 'true');
      drawer.addEventListener('keydown', keepDrawerFocus);
    } else {
      drawer.removeAttribute('tabindex');
      drawer.removeAttribute('role');
      drawer.removeAttribute('aria-modal');
      drawer.removeEventListener('keydown', keepDrawerFocus);
    }
  }
  const toggle = byId('fabtn_open_sidebar');
  toggle?.setAttribute('aria-expanded', String(effectiveOpen));
  const focusTarget = effectiveOpen ? byId('leftbar-drawer-close') : toggle;
  focusTarget?.focus({ preventScroll: true });
  if (effectiveOpen && drawer) {
    if (keyboard) drawer.scrollTop = 0;
    else revealCurrentTocLink();
    // 抽屉可能直接滚到长目录中部，焦点必须落到可见的抽屉控件。
    const focusInside = () => {
      if (!drawer.isConnected || !root.classList.contains('argon-drawer-open')) return;
      const active = drawer.querySelector<HTMLElement>('[data-toc-link][aria-current]');
      const target = drawer.scrollTop && active?.getClientRects().length ? active : focusTarget;
      target?.focus({ preventScroll: true });
    };
    focusInside();
    if (!drawer.contains(document.activeElement)) requestAnimationFrame(focusInside);
  }
}

function keepDrawerFocus(event: KeyboardEvent): void {
  if (event.key !== 'Tab') return;
  const controls = queryAll('#leftbar :is(a[href], button, input, summary, [tabindex])')
    .filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length);
  const first = event.currentTarget as HTMLElement;
  const last = controls.at(-1);
  if (event.shiftKey && event.target === controls[0]) {
    event.preventDefault();
    first.focus({ preventScroll: true });
    return;
  }
  if (event.target !== (event.shiftKey ? first : last)) return;
  event.preventDefault();
  if (event.shiftKey) last?.focus();
  else first.focus({ preventScroll: true });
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
export function measureNavbarScroll(scrollTop: number) {
  const banner = byId('banner_container');
  const content = byId('argon-page-content');
  const header = byId('navbar-main');
  if (!banner || !content || !header || header.dataset.mode === 'static') return;

  const start = banner.offsetTop - 75;
  const end = content.offsetTop - 75;
  const progress = header.dataset.noBanner !== undefined ? 1 : Math.min(1, Math.max(0, (scrollTop - start) / Math.max(1, end - start)));
  const menu = header.dataset.mode === 'auto' && byId('leftbar_part1');
  // 移动端的菜单在固定抽屉中，按放回正文左栏后的位置计算。
  const bottom = !menu ? Infinity : isDrawerModeActive()
    ? content.getBoundingClientRect().top + menu.offsetTop + menu.offsetHeight
    : menu.getBoundingClientRect().bottom;
  return { progress, canHide: bottom <= 10 };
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
    if (window.__argonTheme?.state?.layoutMode !== 'single') setDrawerOpen(false);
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

  // 在链接事件到达 Astro 路由前解除正文的 inert，让锚点能接收焦点。
  const drawer = byId('leftbar');
  if (markElementBound(drawer)) {
    drawer.addEventListener('click', (event) => {
      if (event.target instanceof Element && event.target.closest('a')) setDrawerOpen(false);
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
