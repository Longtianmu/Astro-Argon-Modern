/** 首帧、站内换页和恢复时共用同一偏好快照。此入口由构建集成内联，不发起请求。 */
import { previewKeys, SESSION_KEYS, STORAGE_KEYS } from '../config/preferences.ts';
import { hexToRgb } from '../utils/color.js';
import { resolvePreferences, type ThemeDefaults } from './core/preferences';
import { readLocalStorage, writeLocalStorage, writeSessionStorage } from './core/storage';
import { readTestOverrides } from './features/test-overrides';

function initialize(cfg: ThemeDefaults) {
  const theme: NonNullable<Window['__argonTheme']> = window.__argonTheme ??= {};
  const system = window.matchMedia?.('(prefers-color-scheme: dark)');
  function read() {
    const dev = import.meta.env.DEV_SERVER && cfg.enableTestSwitcher;
    const overrides = dev ? readTestOverrides() : undefined;
    // 兼容旧版测试面板只存在当前标签页的预览色。
    if (import.meta.env.DEV_SERVER && overrides && typeof overrides.primaryColor === 'string') {
      if (!readLocalStorage(previewKeys.primaryColor)) {
        writeLocalStorage(previewKeys.primaryColor, overrides.primaryColor);
      }
      delete overrides.primaryColor;
      writeSessionStorage(previewKeys.overrides, overrides);
    }
    let manual = theme.manualMode;
    if (manual === undefined) {
      try {
        const value = sessionStorage.getItem(SESSION_KEYS.manualMode);
        if (value === 'dark' || value === 'light') manual = value;
      } catch { /* 仅使用内存 */ }
    }
    return resolvePreferences(cfg, {
      manual, overrides, prefersDark: Boolean(system?.matches), clock: new Date().toTimeString().slice(0, 5),
      saved: {
        colorMode: readLocalStorage(STORAGE_KEYS.colorMode),
        amoledDark: readLocalStorage(STORAGE_KEYS.amoledDark),
        font: readLocalStorage(STORAGE_KEYS.font),
        cardShadow: readLocalStorage(STORAGE_KEYS.cardShadow),
        filter: readLocalStorage(STORAGE_KEYS.filter),
        cardRadius: readLocalStorage(STORAGE_KEYS.cardRadius),
        floatingSide: cfg.showSideButton ? readLocalStorage(STORAGE_KEYS.floatingSide) : null,
        primaryColor: cfg.allowUserColorPicker ? readLocalStorage(STORAGE_KEYS.primaryColor) : null,
        testPrimaryColor: dev ? readLocalStorage(previewKeys.primaryColor) : null,
      },
    });
  }

  function apply(doc = document) {
    const root = doc.documentElement;
    const state = theme.state = read();
    root.dataset.layout = state.layoutMode;
    root.dataset.postColumns = state.postColumns;
    root.dataset.hideWave = String(state.hideWave);
    root.dataset.colorMode = state.colorMode;
    root.dataset.floatingSide = state.floatingSide;
    root.dataset.amoledPref = String(state.amoledPref);
    root.dataset.argonFilter = state.filter;
    root.classList.toggle('frosted', state.frostedGlass);
    root.classList.toggle('darkmode', state.isDark);
    root.classList.toggle('amoled-dark', state.isDark && state.amoledPref);
    root.classList.toggle('use-serif', state.font === 'serif');
    root.classList.toggle('card-shadow-big', state.cardShadow === 'big');
    root.style.setProperty('--argon-card-radius', state.cardRadius + 'px');
    root.style.setProperty('--themecolor', state.primaryColor);
    root.style.setProperty('--themecolor-rgbstr', hexToRgb(state.primaryColor));
    if (doc === document) window.dispatchEvent(new CustomEvent('argon:state-change', { detail: state }));
  }

  // WordPress 旧地址可能缺少 wp- 前缀，首帧按片段禁用正文缩放。
  function preparePage(doc: Document, hash: string) {
    doc.documentElement.toggleAttribute('data-argon-anchor', Boolean(hash));
    apply(doc);
  }

  if (theme.apply) {
    theme.apply();
    return;
  }
  theme.apply = apply;
  preparePage(document, window.location.hash);

  let nightTimer: number | undefined;
  function watchClock() {
    window.clearTimeout(nightTimer);
    if (theme.state?.colorMode !== 'schedule' || document.hidden) return;
    if (read().isDark !== theme.state.isDark) return apply();
    nightTimer = window.setTimeout(watchClock, 60000 - Date.now() % 60000);
  }
  window.addEventListener('argon:state-change', watchClock);
  window.addEventListener('pageshow', watchClock);
  document.addEventListener('visibilitychange', watchClock);
  watchClock();
  const keys = new Set<string>(Object.values(STORAGE_KEYS));
  if (import.meta.env.DEV_SERVER && cfg.enableTestSwitcher) keys.add(previewKeys.primaryColor);
  window.addEventListener('storage', ({ key }) => {
    if (key === null || keys.has(key)) apply();
  });
  document.addEventListener('astro:before-swap', (event) => preparePage(event.newDocument, event.to.hash));
  system?.addEventListener('change', () => apply());
}

initialize(JSON.parse(document.currentScript!.dataset.theme!));
