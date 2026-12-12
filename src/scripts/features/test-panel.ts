/**
 * 左下角开发测试切换面板：管理 sessionStorage 临时覆盖项、开发预览选项与全量偏好重置。
 */

import {
  byId,
  markElementBound,
  queryAll,
  setButtonActive,
  setColorSwatchActive,
} from '../core/dom';
import {
  isAmoledRendered,
  readSessionStorage,
  removeSessionStorage,
  SESSION_KEYS,
  type TestOverrides,
  writeSessionStorage,
} from '../core/storage';

import { desktopQuery, setDrawerOpen } from './navbar';
import { applyPreferences } from './theme';

/** 读取当前会话中的开发测试覆盖项 */
function readTestOverrides(): TestOverrides {
  return readSessionStorage<TestOverrides>(SESSION_KEYS.testOverrides, {});
}

/** 合并更新开发测试覆盖项并立即刷新全局主题状态 */
function updateTestOverrides(patch: Partial<TestOverrides>): void {
  const next = { ...readTestOverrides(), ...patch };
  writeSessionStorage(SESSION_KEYS.testOverrides, next);
  applyPreferences();
}

/** 仅清除 sessionStorage 中的开发测试预览覆盖，不影响访客 localStorage 偏好 */
function resetTestOverrides(): void {
  removeSessionStorage(SESSION_KEYS.testOverrides);
  setDrawerOpen(false);
  applyPreferences();
}

/** 控制开发测试面板的展开与收起 */
export function setTestPanelOpen(open: boolean): void {
  const panel = byId('argon-test-switcher-panel');
  const button = byId('argon-test-switcher-btn');
  if (!panel) return;

  panel.setAttribute('data-open', String(open));
  button?.setAttribute('aria-expanded', String(open));
}

/** 将当前文档布局与主题状态同步到开发测试面板控件 */
export function syncTestPanelUI(): void {
  if (!byId('argon-test-switcher-panel')) return;

  const root = document.documentElement;
  const layoutMode = root.getAttribute('data-layout') || 'double';
  const postCols = root.getAttribute('data-post-columns') || '1';
  const hideWave = root.getAttribute('data-hide-wave') === 'true';
  const frosted = root.classList.contains('frosted');
  const radiusPx = parseFloat(root.style.getPropertyValue('--argon-card-radius'));
  const radius = Number.isNaN(radiusPx) ? 6 : radiusPx;

  const colorMode = root.getAttribute('data-color-mode') || 'light';
  const effectiveColorMode = colorMode === 'dark' && isAmoledRendered() ? 'amoled' : colorMode;
  const isSerif = root.classList.contains('use-serif');
  const isBigShadow = root.classList.contains('card-shadow-big');
  const filter = root.getAttribute('data-argon-filter') || 'off';
  const primary = root.style.getPropertyValue('--themecolor').trim().toLowerCase();

  queryAll<HTMLButtonElement>('[data-test-layout]').forEach((button) => {
    setButtonActive(button, button.getAttribute('data-test-layout') === layoutMode);
  });

  queryAll<HTMLButtonElement>('[data-test-cols]').forEach((button) => {
    setButtonActive(button, button.getAttribute('data-test-cols') === postCols);
  });

  queryAll<HTMLButtonElement>('[data-test-wave]').forEach((button) => {
    setButtonActive(button, (button.getAttribute('data-test-wave') === 'hide') === hideWave);
  });

  queryAll<HTMLButtonElement>('[data-test-frosted]').forEach((button) => {
    setButtonActive(button, (button.getAttribute('data-test-frosted') === 'true') === frosted);
  });

  queryAll<HTMLButtonElement>('[data-test-radius]').forEach((button) => {
    setButtonActive(button, Number(button.getAttribute('data-test-radius')) === radius);
  });

  queryAll<HTMLButtonElement>('[data-test-colormode]').forEach((button) => {
    setButtonActive(button, button.getAttribute('data-test-colormode') === effectiveColorMode);
  });

  queryAll<HTMLButtonElement>('[data-test-font]').forEach((button) => {
    setButtonActive(button, (button.getAttribute('data-test-font') === 'serif') === isSerif);
  });

  queryAll<HTMLButtonElement>('[data-test-shadow]').forEach((button) => {
    setButtonActive(button, (button.getAttribute('data-test-shadow') === 'big') === isBigShadow);
  });

  queryAll<HTMLButtonElement>('[data-test-filter]').forEach((button) => {
    setButtonActive(button, button.getAttribute('data-test-filter') === filter);
  });

  queryAll<HTMLButtonElement>('[data-test-color]').forEach((button) => {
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
  if (!byId('argon-test-switcher-panel')) return;

  const testColorInput = byId<HTMLInputElement>('argon-test-color-input');
  if (!markElementBound(testColorInput) || !testColorInput) return;

  testColorInput.addEventListener('input', () => {
    if (/^#[0-9a-f]{6}$/i.test(testColorInput.value)) {
      updateTestOverrides({ primaryColor: testColorInput.value });
    }
  });
}

/** 处理开发测试面板内的按钮点击事件（外部点击关闭由 main.ts 统一调度） */
export function handleTestPanelClick(target: HTMLElement): boolean {
  const testPanel = byId('argon-test-switcher-panel');
  if (!testPanel) return false;

  if (target.closest('#argon-test-switcher-btn')) {
    setTestPanelOpen(testPanel.getAttribute('data-open') !== 'true');
    return true;
  }

  if (target.closest('#argon-test-switcher-close')) {
    setTestPanelOpen(false);
    return true;
  }

  if (target.closest('#argon-test-drawer-btn')) {
    const isDesktop = window.matchMedia(desktopQuery).matches;
    if (isDesktop && document.documentElement.getAttribute('data-layout') !== 'single') {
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
    if (hex) updateTestOverrides({ primaryColor: hex });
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
