/**
 * 顶部导航栏滚动状态、页面切换进度条、移动端菜单与侧边栏抽屉控制模块。
 */

import { byId, markElementBound, syncBodyScrollLock } from '../core/dom';

export const desktopQuery = '(min-width: 901px)';

let progressTimer: number | undefined;
let progressSafetyTimer: number | undefined;
let isNavigating = false;

/** 在页面跳转开始时启动顶部细进度条动画 */
export function startTopProgress(): void {
  isNavigating = true;
  const bar = byId('argon-top-progress');
  if (!bar) return;

  window.clearTimeout(progressTimer);
  window.clearTimeout(progressSafetyTimer);
  bar.style.opacity = '1';
  bar.style.width = '35%';
  progressTimer = window.setTimeout(() => {
    bar.style.width = '78%';
  }, 150);

  // 防止路由跳转异常中断时进度条长期悬停
  progressSafetyTimer = window.setTimeout(() => {
    finishTopProgress();
  }, 8000);
}

/** 在新页面加载完成后收尾并隐藏顶部进度条 */
export function finishTopProgress(): void {
  if (!isNavigating) return;
  isNavigating = false;

  const bar = byId('argon-top-progress');
  if (!bar) return;

  window.clearTimeout(progressTimer);
  window.clearTimeout(progressSafetyTimer);
  bar.style.opacity = '1';
  bar.style.width = '100%';
  progressTimer = window.setTimeout(() => {
    bar.style.opacity = '0';
    progressTimer = window.setTimeout(() => {
      bar.style.width = '0%';
    }, 220);
  }, 160);
}

/** 判断当前视口与布局是否处于侧边栏抽屉模式 */
function isDrawerModeActive(): boolean {
  return !window.matchMedia(desktopQuery).matches || window.__argonPreferences?.layoutMode === 'single';
}

/** 控制移动端或桌面单栏模式下的左侧边栏抽屉开关 */
export function setDrawerOpen(open: boolean): void {
  const effectiveOpen = open && isDrawerModeActive();
  document.documentElement.classList.toggle('argon-drawer-open', effectiveOpen);
  syncBodyScrollLock();
  byId('fabtn_open_sidebar')?.setAttribute('aria-expanded', String(effectiveOpen));
}

/** 控制移动端顶部折叠菜单的展开与收起 */
export function setMobileMenuOpen(open: boolean): void {
  const mobileBtn = byId('navbar-mobile-toggle');
  const mobilePanel = byId('navbar-mobile-panel');
  const header = byId('navbar-main');
  if (!mobileBtn || !mobilePanel || !header) return;

  mobileBtn.setAttribute('aria-expanded', String(open));
  mobilePanel.classList.toggle('hidden', !open);
  header.classList.toggle('navbar-menu-open', open);
  mobileBtn.querySelector('.mobile-icon-bars')?.classList.toggle('hidden', open);
  mobileBtn.querySelector('.mobile-icon-close')?.classList.toggle('hidden', !open);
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

export function updateNavbarScroll(progress: number | undefined): void {
  const header = byId('navbar-main');
  if (!header || progress === undefined) return;
  const opacity = String(progress * 0.65);
  if (header.style.getPropertyValue('--navbar-opacity') === opacity) return;
  header.style.setProperty('--navbar-opacity', opacity);
  header.classList.toggle('navbar-scrolled', progress > 0);
  header.classList.toggle('navbar-blurred', progress > 0.3);
}

/** 监听桌面断点切换：窗口拉宽至 >900px 时清理移动端菜单状态与非单栏模式下的抽屉锁死 */
export function initNavbarBreakpointWatcher(): void {
  if (!window.matchMedia) return;
  const mq = window.matchMedia(desktopQuery);
  mq.addEventListener('change', (event) => {
    if (event.matches) {
      setMobileMenuOpen(false);
      if (window.__argonPreferences?.layoutMode !== 'single') {
        setDrawerOpen(false);
      }
    }
  });
}

/** 初始化顶部导航栏与移动端折叠菜单事件 */
export function initNavbar(): void {
  const mobileBtn = byId('navbar-mobile-toggle');
  const mobilePanel = byId('navbar-mobile-panel');
  const header = byId('navbar-main');

  if (!mobileBtn || !mobilePanel || !header || !markElementBound(mobileBtn)) {
    return;
  }

  mobileBtn.addEventListener('click', () => {
    setMobileMenuOpen(mobileBtn.getAttribute('aria-expanded') !== 'true');
  });

  mobilePanel.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => setMobileMenuOpen(false));
  });
}

/** 关闭分类或标签弹窗时保留抽屉，选择词条跳转时一并收起。 */
export function handleDrawerClick(target: HTMLElement): boolean {
  const trigger = target.closest('.site-state button')?.getAttribute('aria-controls');
  if (trigger) {
    byId<HTMLDialogElement>(trigger)?.showModal();
    return true;
  }

  const dialog = target.closest<HTMLDialogElement>('.taxonomy-dialog');
  if (dialog) {
    const link = target.closest('a');
    if (link || target === dialog || target.closest('button')) dialog.close();
    if (link) setDrawerOpen(false);
    return true;
  }

  if (target.closest('#fabtn_open_sidebar')) {
    setDrawerOpen(!document.documentElement.classList.contains('argon-drawer-open'));
    return true;
  }

  if (
    target.closest('#argon-drawer-backdrop') ||
    target.closest('#leftbar-drawer-close') ||
    (document.documentElement.classList.contains('argon-drawer-open') &&
      target.closest('#leftbar a'))
  ) {
    setDrawerOpen(false);
  }

  return false;
}
