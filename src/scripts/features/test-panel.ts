/**
 * 左下角开发测试切换面板：管理 sessionStorage 临时覆盖项与全量偏好重置。
 */

import {
  byId,
  markElementBound,
  queryAll,
  setButtonActive,
  setColorSwatchActive,
} from '../core/dom';
import {
  isAmoledActive,
  readSessionStorage,
  removeLocalStorage,
  removeSessionStorage,
  SESSION_KEYS,
  STORAGE_KEYS,
  type TestOverrides,
  writeLocalStorage,
  writeSessionStorage,
} from '../core/storage';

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

/** 清除全部开发测试覆盖项与访客本地偏好设置 */
function resetAllPreferences(): void {
  removeSessionStorage(SESSION_KEYS.testOverrides);
  Object.values(STORAGE_KEYS).forEach((key) => removeLocalStorage(key));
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
  const root = document.documentElement;
  const layoutMode = root.getAttribute('data-layout') || 'double';
  const postCols = root.getAttribute('data-post-columns') || '1';
  const hideWave = root.getAttribute('data-hide-wave') === 'true';
  const frosted = root.classList.contains('frosted');
  const radiusPx = parseInt(root.style.getPropertyValue('--argon-card-radius'), 10);
  const radius = Number.isNaN(radiusPx) ? 6 : radiusPx;

  const colorMode = root.getAttribute('data-color-mode') || 'light';
  const effectiveColorMode = colorMode === 'dark' && isAmoledActive() ? 'amoled' : colorMode;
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
  const testColorInput = byId<HTMLInputElement>('argon-test-color-input');
  if (!markElementBound(testColorInput) || !testColorInput) return;

  testColorInput.addEventListener('input', () => {
    if (/^#[0-9a-f]{6}$/i.test(testColorInput.value)) {
      updateTestOverrides({ primaryColor: testColorInput.value });
    }
  });
}

/** 处理开发测试面板内的按钮点击事件 */
export function handleTestPanelClick(target: HTMLElement, event: MouseEvent): boolean {
  const testPanel = byId('argon-test-switcher-panel');
  if (target.closest('#argon-test-switcher-btn') && testPanel) {
    event.stopPropagation();
    setTestPanelOpen(testPanel.getAttribute('data-open') !== 'true');
    return true;
  }

  if (target.closest('#argon-test-switcher-close')) {
    setTestPanelOpen(false);
    return true;
  }

  if (testPanel?.getAttribute('data-open') === 'true' && !target.closest('#argon-test-switcher')) {
    setTestPanelOpen(false);
  }

  const layoutBtn = target.closest<HTMLButtonElement>('[data-test-layout]');
  if (layoutBtn) {
    const value = layoutBtn.getAttribute('data-test-layout');
    if (value) updateTestOverrides({ layoutMode: value });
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
    if (value === 'amoled') {
      writeLocalStorage(STORAGE_KEYS.colorMode, 'dark');
      writeLocalStorage(STORAGE_KEYS.amoledDark, 'true');
    } else if (value) {
      writeLocalStorage(STORAGE_KEYS.colorMode, value);
      writeLocalStorage(STORAGE_KEYS.amoledDark, 'false');
    }
    applyPreferences();
    return true;
  }

  if (target.closest('#argon-test-reset-btn')) {
    resetAllPreferences();
    return true;
  }

  return false;
}
