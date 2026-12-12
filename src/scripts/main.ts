/**
 * 客户端交互生命周期总入口：统一管理 Astro 视图过渡钩子、全局事件委派与各功能模块初始化。
 */

import { byId } from './core/dom';
import { destroyBannerTyping, initBannerTyping } from './features/banner';
import { exitFullscreenCodeblock, initCodeblocks } from './features/codeblock';
import {
  finishTopProgress,
  handleDrawerClick,
  initNavbar,
  initNavbarBreakpointWatcher,
  setDrawerOpen,
  setMobileMenuOpen,
  startTopProgress,
  updateNavbarScroll,
} from './features/navbar';
import { handleBackToTopClick, updateScrollProgress } from './features/scroll-progress';
import { destroySearch, initSearchAndFilter } from './features/search';
import { initShortcodes } from './features/shortcodes';
import {
  handleTestPanelClick,
  initTestPanel,
  setTestPanelOpen,
  syncTestPanelUI,
} from './features/test-panel';
import {
  destroyColorPicker,
  handleSettingsClick,
  initSettingsPopup,
  setSettingsPopupOpen,
  syncSettingsPopupUI,
} from './features/theme';
import { initArticleToc, initSidebarTabs, updateActiveTocHeading } from './features/toc';

declare global {
  interface Window {
    __applyArgonPreferences?: (doc?: Document) => void;
    __argonClientInitialized?: boolean;
  }
}

/** 同步页面滚动相关的导航栏状态与阅读进度指示器 */
function syncScrollUI(): void {
  const scrollTop = window.scrollY || document.documentElement.scrollTop;
  updateNavbarScroll(scrollTop);
  updateScrollProgress(scrollTop);
  updateActiveTocHeading();
}

/** 同步访客阅读设置弹窗与开发测试面板的激活状态 */
function syncAllPreferenceUI(): void {
  syncSettingsPopupUI();
  if (import.meta.env.DEV) syncTestPanelUI();
}

/** 在每次页面加载或视图过渡完成后初始化当前页面的交互组件 */
function initPageFeatures(): void {
  finishTopProgress();
  setDrawerOpen(false);
  setSettingsPopupOpen(false);
  syncScrollUI();
  syncAllPreferenceUI();
  void initBannerTyping();
  initArticleToc();
  initCodeblocks();
  initShortcodes();
  initSearchAndFilter();
  initNavbar();
  initSidebarTabs();
  initSettingsPopup();
  if (import.meta.env.DEV) initTestPanel();
}

/** 点击弹窗外部区域时关闭已打开的设置弹窗或开发测试面板 */
function closePopupsOnOutsideClick(target: HTMLElement): void {
  if (target.id === 'navbar-mobile-panel') {
    setMobileMenuOpen(false);
  }

  const settingsPopup = byId('fabtn_blog_settings_popup');
  if (
    settingsPopup?.getAttribute('data-open') === 'true' &&
    !target.closest('#fabtn_blog_settings_popup, #fabtn_toggle_blog_settings_popup, .theme-color-picker-box')
  ) {
    setSettingsPopupOpen(false);
  }

  if (import.meta.env.PROD) return;
  const testPanel = byId('argon-test-switcher-panel');
  if (
    testPanel?.getAttribute('data-open') === 'true' &&
    !target.closest('#argon-test-switcher-panel') &&
    !target.closest('#argon-test-switcher-btn')
  ) {
    setTestPanelOpen(false);
  }
}

/** 绑定全局单例事件监听与 Astro View Transitions 生命周期钩子 */
export function bootstrapClient(): void {
  if (window.__argonClientInitialized) return;
  window.__argonClientInitialized = true;

  initNavbarBreakpointWatcher();
  window.addEventListener('scroll', syncScrollUI, { passive: true });
  window.addEventListener('resize', syncScrollUI);
  window.addEventListener('argon:state-change', syncAllPreferenceUI);

  document.addEventListener('astro:before-preparation', startTopProgress);
  document.addEventListener('astro:before-swap', () => {
    destroyBannerTyping();
    destroyColorPicker();
    destroySearch();
    exitFullscreenCodeblock();
    setMobileMenuOpen(false);
    setDrawerOpen(false);
    setSettingsPopupOpen(false);
    if (import.meta.env.DEV) setTestPanelOpen(false);
  });
  document.addEventListener('astro:page-load', initPageFeatures);

  document.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    closePopupsOnOutsideClick(target);

    if (handleSettingsClick(target)) return;
    if (import.meta.env.DEV && handleTestPanelClick(target)) return;
    if (handleDrawerClick(target)) return;
    handleBackToTopClick(target);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !document.querySelector('dialog[open], .theme-color-picker-box.visible')) {
      exitFullscreenCodeblock();
      setMobileMenuOpen(false);
      setDrawerOpen(false);
      setSettingsPopupOpen(false);
      if (import.meta.env.DEV) setTestPanelOpen(false);
    }
  });
}

bootstrapClient();
