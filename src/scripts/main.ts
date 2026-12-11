/**
 * 客户端交互生命周期总入口：统一管理 Astro 视图过渡钩子、全局事件委派与各功能模块初始化。
 */

import { destroyBannerTyping, initBannerTyping } from './features/banner';
import { exitFullscreenCodeblock, initCodeblocks } from './features/codeblock';
import {
  finishTopProgress,
  handleDrawerClick,
  initNavbar,
  setDrawerOpen,
  startTopProgress,
  updateNavbarScroll,
} from './features/navbar';
import { handleBackToTopClick, updateScrollProgress } from './features/scroll-progress';
import { initSearchAndFilter } from './features/search';
import { initShortcodes } from './features/shortcodes';
import {
  handleTestPanelClick,
  initTestPanel,
  setTestPanelOpen,
  syncTestPanelUI,
} from './features/test-panel';
import {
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
  syncTestPanelUI();
}

/** 在每次页面加载或视图过渡完成后初始化当前页面的交互组件 */
function initPageFeatures(): void {
  finishTopProgress();
  setDrawerOpen(false);
  setSettingsPopupOpen(false);
  syncScrollUI();
  syncAllPreferenceUI();
  initBannerTyping();
  initArticleToc();
  initCodeblocks();
  initShortcodes();
  initSearchAndFilter();
  initNavbar();
  initSidebarTabs();
  initSettingsPopup();
  initTestPanel();
}

/** 绑定全局单例事件监听与 Astro View Transitions 生命周期钩子 */
export function bootstrapClient(): void {
  if (window.__argonClientInitialized) return;
  window.__argonClientInitialized = true;

  window.addEventListener('scroll', syncScrollUI, { passive: true });
  window.addEventListener('argon:state-change', syncAllPreferenceUI);

  document.addEventListener('astro:before-preparation', startTopProgress);
  document.addEventListener('astro:before-swap', () => {
    destroyBannerTyping();
    exitFullscreenCodeblock();
    setDrawerOpen(false);
    setSettingsPopupOpen(false);
    setTestPanelOpen(false);
  });
  document.addEventListener('astro:page-load', initPageFeatures);

  document.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    if (handleSettingsClick(target, event)) return;
    if (handleTestPanelClick(target, event)) return;
    if (handleDrawerClick(target)) return;
    handleBackToTopClick(target);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      exitFullscreenCodeblock();
      setDrawerOpen(false);
      setSettingsPopupOpen(false);
      setTestPanelOpen(false);
    }
  });
}

bootstrapClient();
