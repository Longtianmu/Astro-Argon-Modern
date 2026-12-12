/** 注册一次全局监听，路由切换后只初始化新页面的组件。 */
import { preferenceIds, type EffectivePreferences } from '@/config/preferences';
import { byId } from './core/dom';
import { destroyBannerTyping, initBannerTyping } from './features/banner';
import { exitFullscreenCodeblock, initCodeblocks } from './features/codeblock';
import { initImageViewer } from './features/image-viewer';
import {
  closeDesktopMenu,
  finishTopProgress,
  handleDrawerClick,
  initNavbar,
  initNavbarBreakpointWatcher,
  measureNavbarScroll,
  setDrawerOpen,
  setMobileMenuOpen,
  startTopProgress,
  updateNavbarScroll,
} from './features/navbar';
import {
  handleBackToTopClick,
  measureReadingProgress,
  updateScrollProgress,
} from './features/scroll-progress';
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
import {
  expandArticleAnchor,
  initArticleToc,
  initSidebarTabs,
  measureActiveTocHeading,
  updateActiveTocHeading,
} from './features/toc';

declare global {
  interface Window {
    __applyArgonPreferences?: (doc?: Document) => void;
    __argonClientInitialized?: boolean;
    __argonPreferences?: EffectivePreferences;
    __argonLocalOverrides?: Record<string, string | null>;
  }
  interface WindowEventMap {
    'argon:state-change': CustomEvent<EffectivePreferences>;
  }
}

let scrollFrame: number | undefined;

/** 同一帧先读完所有几何信息，再更新导航栏、阅读进度和目录。 */
function scheduleScrollUI(): void {
  if (scrollFrame !== undefined) return;
  scrollFrame = window.requestAnimationFrame(() => {
    scrollFrame = undefined;
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const navbar = measureNavbarScroll(scrollTop);
    const progress = measureReadingProgress();
    const heading = measureActiveTocHeading();
    updateNavbarScroll(navbar);
    updateScrollProgress(scrollTop, progress);
    updateActiveTocHeading(heading);
  });
}

function syncAllPreferenceUI(state = window.__argonPreferences): void {
  if (!state) return;
  syncSettingsPopupUI(state);
  if (import.meta.env.DEV) syncTestPanelUI(state);
}

/** 在每次页面加载或视图过渡完成后初始化当前页面的交互组件 */
function initPageFeatures(restoredScrollY?: number): void {
  finishTopProgress();
  setDrawerOpen(false);
  setSettingsPopupOpen(false);
  syncAllPreferenceUI();
  void initBannerTyping();
  initArticleToc(restoredScrollY !== undefined);
  initCodeblocks();
  initShortcodes();
  initImageViewer();
  initSearchAndFilter(restoredScrollY);
  initNavbar();
  initSidebarTabs();
  initSettingsPopup();
  if (import.meta.env.DEV) initTestPanel();
  scheduleScrollUI();
}

/** 点击弹窗外部区域时关闭已打开的设置弹窗或开发测试面板 */
function closePopupsOnOutsideClick(target: HTMLElement): void {
  closeDesktopMenu(target);
  if (target.id === 'navbar-mobile-panel') {
    setMobileMenuOpen(false);
  }

  const settingsPopup = byId(preferenceIds.settings);
  if (
    settingsPopup?.getAttribute('data-open') === 'true' &&
    !target.closest(`#${preferenceIds.settings}, #${preferenceIds.settingsToggle}, .theme-color-picker-box`)
  ) {
    setSettingsPopupOpen(false);
  }

  if (import.meta.env.PROD) return;
  const testPanel = byId(preferenceIds.testPanel);
  if (
    testPanel?.getAttribute('data-open') === 'true' &&
    !target.closest(`#${preferenceIds.testPanel}, #${preferenceIds.testToggle}`)
  ) {
    setTestPanelOpen(false);
  }
}

function bootstrapClient(): void {
  if (window.__argonClientInitialized) return;
  window.__argonClientInitialized = true;

  const articleResize = new ResizeObserver(scheduleScrollUI);
  let restoredScrollY: number | undefined;
  initNavbarBreakpointWatcher();
  window.addEventListener('scroll', scheduleScrollUI, { passive: true });
  window.addEventListener('resize', scheduleScrollUI);
  window.addEventListener('argon:state-change', (event) => {
    syncAllPreferenceUI(event.detail);
    scheduleScrollUI();
  });

  document.addEventListener('astro:before-preparation', startTopProgress);
  document.addEventListener('astro:before-swap', (event) => {
    // 交换后 Astro 会立即滚动，此时异步搜索列表还没有撑开页面。
    restoredScrollY = event.navigationType === 'traverse' ? window.history.state?.scrollY ?? 0 : undefined;
    expandArticleAnchor(event.newDocument, event.to.hash);
    articleResize.disconnect();
    if (scrollFrame !== undefined) window.cancelAnimationFrame(scrollFrame);
    scrollFrame = undefined;
    destroyBannerTyping();
    destroyColorPicker();
    destroySearch();
    exitFullscreenCodeblock();
    setMobileMenuOpen(false);
    setDrawerOpen(false);
    setSettingsPopupOpen(false);
    if (import.meta.env.DEV) setTestPanelOpen(false);
  });
  document.addEventListener('astro:page-load', () => {
    initPageFeatures(restoredScrollY);
    const article = byId('argon-article-body');
    if (article) articleResize.observe(article);
  });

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
      closeDesktopMenu();
      setDrawerOpen(false);
      setSettingsPopupOpen(false);
      if (import.meta.env.DEV) setTestPanelOpen(false);
    }
  });
}

bootstrapClient();
