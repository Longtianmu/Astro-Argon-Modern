/**
 * 左下角开发测试切换面板。主题色在标签页之间共享，其他预览项仅在当前标签页生效。
 */

import { preferenceIds, SESSION_KEYS, STORAGE_KEYS, type EffectivePreferences } from '@/config/preferences';
import {
  byId,
  markElementBound,
  queryAll,
  setButtonActive,
  setColorSwatchActive,
} from '../core/dom';
import {
  readTestOverrides,
  removeLocalStorage,
  removeSessionStorage,
  type TestOverrides,
  writeLocalStorage,
  writeSessionStorage,
} from '../core/storage';

import { desktopQuery, setDrawerOpen } from './navbar';
import { applyPreferences } from './theme';

/** 合并更新开发测试覆盖项并立即刷新全局主题状态 */
function updateTestOverrides(patch: Partial<TestOverrides>): void {
  const next = { ...readTestOverrides(), ...patch };
  writeSessionStorage(SESSION_KEYS.testOverrides, next);
  applyPreferences();
}

function previewPrimaryColor(color: string): void {
  writeLocalStorage(STORAGE_KEYS.testPrimaryColor, color);
  applyPreferences();
}

/** 清除开发预览，恢复访客偏好。 */
function resetTestOverrides(): void {
  removeLocalStorage(STORAGE_KEYS.testPrimaryColor);
  removeSessionStorage(SESSION_KEYS.testOverrides);
  setDrawerOpen(false);
  applyPreferences();
}

/** 控制开发测试面板的展开与收起 */
export function setTestPanelOpen(open: boolean): void {
  const panel = byId(preferenceIds.testPanel);
  const button = byId(preferenceIds.testToggle);
  if (!panel) return;

  panel.setAttribute('data-open', String(open));
  button?.setAttribute('aria-expanded', String(open));
}

/** 将已生效的偏好同步到开发测试面板。 */
export function syncTestPanelUI(state: EffectivePreferences): void {
  const panel = byId(preferenceIds.testPanel);
  if (!panel) return;

  const selections = {
    layout: state.layoutMode,
    cols: state.postColumns,
    wave: state.hideWave ? 'hide' : 'show',
    frosted: String(state.frostedGlass),
    radius: String(state.cardRadius),
    colormode: state.colorMode === 'dark' && state.amoledPref ? 'amoled' : state.colorMode,
    font: state.font,
    shadow: state.cardShadow,
    filter: state.filter,
  };
  for (const [key, value] of Object.entries(selections)) {
    const attr = `data-test-${key}`;
    queryAll<HTMLButtonElement>(`[${attr}]`, panel).forEach((button) => {
      setButtonActive(button, button.getAttribute(attr) === value);
    });
  }

  const primary = state.primaryColor.toLowerCase();
  queryAll<HTMLButtonElement>('[data-test-color]', panel).forEach((button) => {
    const hex = (button.getAttribute('data-test-color') || '').toLowerCase();
    setColorSwatchActive(button, hex === primary);
  });

  const testColorInput = byId<HTMLInputElement>('argon-test-color-input');
  if (testColorInput && /^#[0-9a-f]{6}$/i.test(primary)) {
    testColorInput.value = primary;
  }
}

/** 绑定开发测试面板中的自定义主题色输入控件 */
export function initTestPanel(): void {
  if (!byId(preferenceIds.testPanel)) return;

  const testColorInput = byId<HTMLInputElement>('argon-test-color-input');
  if (!markElementBound(testColorInput)) return;

  testColorInput.addEventListener('input', () => {
    if (/^#[0-9a-f]{6}$/i.test(testColorInput.value)) {
      previewPrimaryColor(testColorInput.value);
    }
  });
}

/** 处理开发测试面板内的按钮点击事件（外部点击关闭由 main.ts 统一调度） */
export function handleTestPanelClick(target: HTMLElement): boolean {
  const testPanel = byId(preferenceIds.testPanel);
  if (!testPanel) return false;

  if (target.closest(`#${preferenceIds.testToggle}`)) {
    setTestPanelOpen(testPanel.getAttribute('data-open') !== 'true');
    return true;
  }

  if (target.closest('#argon-test-switcher-close')) {
    setTestPanelOpen(false);
    return true;
  }

  if (target.closest('#argon-test-drawer-btn')) {
    const isDesktop = window.matchMedia(desktopQuery).matches;
    if (isDesktop && window.__argonPreferences?.layoutMode !== 'single') {
      updateTestOverrides({ layoutMode: 'single' });
    }
    const nextOpen = !document.documentElement.classList.contains('argon-drawer-open');
    setDrawerOpen(nextOpen);
    if (nextOpen) {
      setTestPanelOpen(false);
    }
    return true;
  }

  const layoutBtn = target.closest<HTMLButtonElement>('[data-test-layout]');
  if (layoutBtn) {
    const value = layoutBtn.getAttribute('data-test-layout');
    if (value) {
      if (value !== 'single' && window.matchMedia(desktopQuery).matches) {
        setDrawerOpen(false);
      }
      updateTestOverrides({ layoutMode: value });
    }
    return true;
  }

  const colsBtn = target.closest<HTMLButtonElement>('[data-test-cols]');
  if (colsBtn) {
    const value = colsBtn.getAttribute('data-test-cols');
    if (value) updateTestOverrides({ postColumns: value });
    return true;
  }

  const waveBtn = target.closest<HTMLButtonElement>('[data-test-wave]');
  if (waveBtn) {
    updateTestOverrides({ hideWave: waveBtn.getAttribute('data-test-wave') === 'hide' });
    return true;
  }

  const frostedBtn = target.closest<HTMLButtonElement>('[data-test-frosted]');
  if (frostedBtn) {
    updateTestOverrides({ frostedGlass: frostedBtn.getAttribute('data-test-frosted') === 'true' });
    return true;
  }

  const radiusBtn = target.closest<HTMLButtonElement>('[data-test-radius]');
  if (radiusBtn) {
    const num = Number(radiusBtn.getAttribute('data-test-radius'));
    if (!Number.isNaN(num)) updateTestOverrides({ cardRadius: num });
    return true;
  }

  const colorBtn = target.closest<HTMLButtonElement>('[data-test-color]');
  if (colorBtn) {
    const hex = colorBtn.getAttribute('data-test-color');
    if (hex) previewPrimaryColor(hex);
    return true;
  }

  const colorModeBtn = target.closest<HTMLButtonElement>('[data-test-colormode]');
  if (colorModeBtn) {
    const value = colorModeBtn.getAttribute('data-test-colormode');
    if (value) updateTestOverrides({ colorMode: value });
    return true;
  }

  const fontBtn = target.closest<HTMLButtonElement>('[data-test-font]');
  if (fontBtn) {
    const value = fontBtn.getAttribute('data-test-font');
    if (value === 'sans' || value === 'serif') {
      updateTestOverrides({ font: value });
    }
    return true;
  }

  const shadowBtn = target.closest<HTMLButtonElement>('[data-test-shadow]');
  if (shadowBtn) {
    const value = shadowBtn.getAttribute('data-test-shadow');
    if (value === 'default' || value === 'big') {
      updateTestOverrides({ cardShadow: value });
    }
    return true;
  }

  const filterBtn = target.closest<HTMLButtonElement>('[data-test-filter]');
  if (filterBtn) {
    const value = filterBtn.getAttribute('data-test-filter');
    if (value === 'off' || value === 'sunset' || value === 'dark' || value === 'grayscale') {
      updateTestOverrides({ filter: value });
    }
    return true;
  }

  if (target.closest('#argon-test-reset-btn')) {
    resetTestOverrides();
    return true;
  }

  return false;
}
