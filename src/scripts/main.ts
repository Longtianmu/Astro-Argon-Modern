/** 注册一次全局监听，路由切换后只初始化新页面的组件。 */
import { preferenceIds, type EffectivePreferences } from '@/config/preferences';
import { byId } from './core/dom';
import { initWheelScroll } from './features/wheel';
import { initArchive } from './features/archive';
import { destroyBannerTyping, initBannerTyping } from './features/banner';
import { initSidebarQuotation } from './features/sidebar';
import { initBingBanner } from './features/bing-banner';
import { exitFullscreenCodeblock, initCodeblocks } from './features/codeblock';
import {
  closeDesktopMenu,
  handleDrawerClick,
  initNavbar,
  initNavbarBreakpointWatcher,
  measureNavbarScroll,
  setDrawerOpen,
  setMobileMenuOpen,
  updateNavbarScroll,
} from './features/navbar';
import { initNavigationProgress } from './features/navigation-progress';
import { destroyReading, initReading } from './features/reading';
import { initPost } from './features/post';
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
  closeColorPicker,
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
    __argonManualMode?: 'dark' | 'light' | null;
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
    updateNavbarScroll(navbar, scrollTop);
    updateScrollProgress(scrollTop, progress);
    updateActiveTocHeading(heading);
  });
}

function syncAllPreferenceUI(state = window.__argonPreferences): void {
  if (!state) return;
  syncSettingsPopupUI(state);
  if (import.meta.env.DEV_SERVER) syncTestPanelUI(state);
}

/** 在每次页面加载或视图过渡完成后初始化当前页面的交互组件 */
function initPageFeatures(restoredScrollY?: number): void {
  setDrawerOpen(false);
  setSettingsPopupOpen(false);
  syncAllPreferenceUI();
  initBingBanner();
  void initBannerTyping();
  initPost();
  initReading();
  // 先收起非活动选项卡，再按最终排版定位锚点。
  initShortcodes(scheduleScrollUI);
  initCodeblocks();
  initArchive();
  initArticleToc(restoredScrollY !== undefined);
  if (document.querySelector('.argon-ref-link, a[data-footnote-ref]')) {
    void import('./features/footnotes').then(({ initFootnotes }) => initFootnotes());
  }
  if (byId('argon-image-viewer') && document.querySelector('#argon-article-body .post-content img')) {
    void import('./features/image-viewer').then(({ initImageViewer }) => initImageViewer());
  }
  initSearchAndFilter(restoredScrollY);
  initNavbar();
  initSidebarTabs();
  void initSidebarQuotation();
  initSettingsPopup();
  if (import.meta.env.DEV_SERVER) initTestPanel();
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

  if (!import.meta.env.DEV_SERVER) return;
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
  let returnFrom = 0;
  document.addEventListener('astro:after-swap', () => {
    if (!returnFrom) return;
    window.scrollTo({ top: Math.min(returnFrom, window.innerHeight), behavior: 'instant' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    returnFrom = 0;
  });
  initNavbarBreakpointWatcher();
  initNavigationProgress();
  initWheelScroll();
  window.addEventListener('scroll', scheduleScrollUI, { passive: true });
  window.addEventListener('resize', scheduleScrollUI);
  window.addEventListener('argon:state-change', (event) => {
    syncAllPreferenceUI(event.detail);
    scheduleScrollUI();
  });

  document.addEventListener('astro:before-swap', (event) => {
    // 标记新页面，让卡片入场动效区分首次打开、站内切换和历史恢复。
    event.newDocument.body.dataset.argonNavigation = event.navigationType;
    // 交换后 Astro 会立即滚动，此时异步搜索列表还没有撑开页面。
    restoredScrollY = event.navigationType === 'traverse' ? window.history.state?.scrollY ?? 0 : undefined;
    // 只处理普通前进导航，保留后退位置、锚点以及搜索页自己的定位。
    returnFrom = document.documentElement.dataset.scrollAfterNavigation === 'true' &&
      event.navigationType === 'push' && !event.to.hash && !event.newDocument.getElementById('argon-search-page') &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches ? window.scrollY : 0;
    expandArticleAnchor(event.newDocument, event.to.hash);
    articleResize.disconnect();
    if (scrollFrame !== undefined) window.cancelAnimationFrame(scrollFrame);
    scrollFrame = undefined;
    destroyBannerTyping(event.newDocument);
    destroyReading();
    destroyColorPicker();
    destroySearch();
    exitFullscreenCodeblock();
    setMobileMenuOpen(false);
    setDrawerOpen(false);
    setSettingsPopupOpen(false);
    if (import.meta.env.DEV_SERVER) setTestPanelOpen(false);
  });
  const onLoad = () => {
    initPageFeatures(restoredScrollY);
    const article = byId('argon-article-body');
    if (article) articleResize.observe(article);
  };
  if (document.documentElement.dataset.navigation === 'document') onLoad();
  else document.addEventListener('astro:page-load', onLoad);

  document.addEventListener('click', (event) => {
    const target = event.target as HTMLElement | null;
    if (!target) return;

    closePopupsOnOutsideClick(target);

    // 原生 commandfor 不可用时补上弹窗触发行为。
    const trigger = target.closest<HTMLButtonElement>('button[command="show-modal"]');
    if (trigger && !trigger.commandForElement) {
      byId<HTMLDialogElement>(trigger.getAttribute('commandfor')!)?.showModal();
    }
    if (target instanceof HTMLDialogElement && target.matches('.argon-modal')) target.close();

    if (handleSettingsClick(target)) return;
    if (import.meta.env.DEV_SERVER && handleTestPanelClick(target)) return;
    if (handleDrawerClick(target)) return;
    handleBackToTopClick(target);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.isComposing || document.querySelector('dialog[open]') || closeColorPicker()) return;
    closeDesktopMenu();
    setDrawerOpen(false);
    setSettingsPopupOpen(false);
    if (import.meta.env.DEV_SERVER) setTestPanelOpen(false);
  });
}

bootstrapClient();
