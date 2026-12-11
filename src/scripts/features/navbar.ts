/**
 * 顶部导航栏滚动状态、页面切换进度条、移动端菜单与侧边栏抽屉控制模块。
 */

import { byId, markElementBound } from '../core/dom';

let progressTimer: number | undefined;
let isNavigating = false;

/** 在页面跳转开始时启动顶部细进度条动画 */
export function startTopProgress(): void {
  isNavigating = true;
  const bar = byId('argon-top-progress');
  if (!bar) return;

  window.clearTimeout(progressTimer);
  bar.style.opacity = '1';
  bar.style.width = '35%';
  progressTimer = window.setTimeout(() => {
    bar.style.width = '78%';
  }, 150);
}

/** 在新页面加载完成后收尾并隐藏顶部进度条 */
export function finishTopProgress(): void {
  if (!isNavigating) return;
  isNavigating = false;

  const bar = byId('argon-top-progress');
  if (!bar) return;

  window.clearTimeout(progressTimer);
  bar.style.width = '100%';
  progressTimer = window.setTimeout(() => {
    bar.style.opacity = '0';
    progressTimer = window.setTimeout(() => {
      bar.style.width = '0%';
    }, 220);
  }, 160);
}

/** 控制移动端或窄屏模式下的左侧边栏抽屉开关 */
export function setDrawerOpen(open: boolean): void {
  document.documentElement.classList.toggle('argon-drawer-open', open);
  document.body.style.overflow = open ? 'hidden' : '';
}

/** 根据页面滚动高度更新顶部导航栏透明/磨砂状态 */
export function updateNavbarScroll(scrollTop: number): void {
  const header = byId('navbar-main');
  if (!header) return;

  const onTop = scrollTop <= 24;
  header.classList.toggle('ontop', onTop);
  header.classList.toggle('headroom--not-top', !onTop);
  header.classList.toggle('navbar-scrolled', !onTop);
}

/** 初始化顶部导航栏与移动端折叠菜单事件 */
export function initNavbar(): void {
  const mobileBtn = byId('navbar-mobile-toggle');
  const mobilePanel = byId('navbar-mobile-panel');
  const header = byId('navbar-main');

  if (!mobileBtn || !mobilePanel || !header || !markElementBound(mobileBtn)) {
    return;
  }

  const setMobileOpen = (open: boolean) => {
    mobileBtn.setAttribute('aria-expanded', String(open));
    mobilePanel.classList.toggle('hidden', !open);
    header.classList.toggle('navbar-menu-open', open);
    mobileBtn.querySelector('.mobile-icon-bars')?.classList.toggle('hidden', open);
    mobileBtn.querySelector('.mobile-icon-close')?.classList.toggle('hidden', !open);
  };

  mobileBtn.addEventListener('click', () => {
    setMobileOpen(mobileBtn.getAttribute('aria-expanded') !== 'true');
  });

  mobilePanel.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => setMobileOpen(false));
  });
}

/** 处理侧边栏抽屉开关按钮、遮罩层与抽屉内链接点击 */
export function handleDrawerClick(target: HTMLElement): boolean {
  if (target.closest('#fabtn_open_sidebar') || target.closest('#argon-test-drawer-btn')) {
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
