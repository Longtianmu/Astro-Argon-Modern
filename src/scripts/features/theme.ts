/**
 * 访客阅读偏好（颜色模式、字体、卡片阴影、页面滤镜与主题色）状态同步与交互模块。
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
  STORAGE_KEYS,
  writeLocalStorage,
} from '../core/storage';

/** 触发全局偏好重新计算并应用到文档根节点 */
export function applyPreferences(doc: Document = document): void {
  window.__applyArgonPreferences?.(doc);
}

/** 控制右下角阅读设置弹窗的展开与收起 */
export function setSettingsPopupOpen(open: boolean): void {
  const popup = byId('fabtn_blog_settings_popup');
  if (!popup) return;
  popup.setAttribute('data-open', String(open));
}

/** 将当前文档上的主题与排版状态同步到设置弹窗控件 */
export function syncSettingsPopupUI(): void {
  const root = document.documentElement;
  const colorMode = root.getAttribute('data-color-mode') || 'light';
  const amoled = isAmoledActive();
  const isSerif = root.classList.contains('use-serif');
  const isBigShadow = root.classList.contains('card-shadow-big');
  const filter = root.getAttribute('data-argon-filter') || 'off';
  const primary = root.style.getPropertyValue('--themecolor').trim().toLowerCase();

  queryAll<HTMLButtonElement>('[data-setting-colormode]').forEach((button) => {
    setButtonActive(button, button.getAttribute('data-setting-colormode') === colorMode);
  });

  const amoledCheckbox = byId<HTMLInputElement>('argon-amoled-toggle');
  if (amoledCheckbox) {
    amoledCheckbox.checked = amoled;
  }

  queryAll<HTMLButtonElement>('[data-setting-font]').forEach((button) => {
    setButtonActive(button, (button.getAttribute('data-setting-font') === 'serif') === isSerif);
  });

  queryAll<HTMLButtonElement>('[data-setting-shadow]').forEach((button) => {
    setButtonActive(button, (button.getAttribute('data-setting-shadow') === 'big') === isBigShadow);
  });

  queryAll<HTMLButtonElement>('[data-setting-filter]').forEach((button) => {
    setButtonActive(button, button.getAttribute('data-setting-filter') === filter);
  });

  queryAll<HTMLButtonElement>('[data-setting-color]').forEach((button) => {
    const hex = (button.getAttribute('data-setting-color') || '').toLowerCase();
    setColorSwatchActive(button, hex === primary);
  });

  const colorInput = byId<HTMLInputElement>('argon-custom-color-input');
  if (colorInput && /^#[0-9a-f]{6}$/i.test(primary)) {
    colorInput.value = primary;
  }
}

/** 绑定设置弹窗内的 AMOLED 开关与自定义颜色选择器 */
export function initSettingsPopup(): void {
  const amoledCheckbox = byId<HTMLInputElement>('argon-amoled-toggle');
  if (markElementBound(amoledCheckbox)) {
    amoledCheckbox.addEventListener('change', () => {
      writeLocalStorage(STORAGE_KEYS.amoledDark, String(amoledCheckbox.checked));
      if (amoledCheckbox.checked && !document.documentElement.classList.contains('darkmode')) {
        writeLocalStorage(STORAGE_KEYS.colorMode, 'dark');
      }
      applyPreferences();
    });
  }

  const colorInput = byId<HTMLInputElement>('argon-custom-color-input');
  if (markElementBound(colorInput)) {
    colorInput.addEventListener('input', () => {
      if (/^#[0-9a-f]{6}$/i.test(colorInput.value)) {
        writeLocalStorage(STORAGE_KEYS.primaryColor, colorInput.value);
        applyPreferences();
      }
    });
  }
}

/** 处理设置弹窗按钮的点击事件 */
export function handleSettingsClick(target: HTMLElement, event: MouseEvent): boolean {
  const popup = byId('fabtn_blog_settings_popup');
  if (target.closest('#fabtn_toggle_blog_settings_popup') && popup) {
    event.stopPropagation();
    setSettingsPopupOpen(popup.getAttribute('data-open') !== 'true');
    return true;
  }

  if (popup?.getAttribute('data-open') === 'true' && !target.closest('#fabtn_blog_settings_popup')) {
    setSettingsPopupOpen(false);
  }

  const bindings: Array<[string, string]> = [
    ['data-setting-colormode', STORAGE_KEYS.colorMode],
    ['data-setting-font', STORAGE_KEYS.font],
    ['data-setting-shadow', STORAGE_KEYS.cardShadow],
    ['data-setting-filter', STORAGE_KEYS.filter],
    ['data-setting-color', STORAGE_KEYS.primaryColor],
  ];

  for (const [attr, storageKey] of bindings) {
    const button = target.closest<HTMLButtonElement>(`[${attr}]`);
    if (button) {
      const value = button.getAttribute(attr);
      if (value) {
        writeLocalStorage(storageKey, value);
        applyPreferences();
      }
      return true;
    }
  }

  return false;
}
