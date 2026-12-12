/** 访客的外观偏好与右下角设置面板。 */
import type Pickr from '@simonwep/pickr';

import { byId, markElementBound, queryAll, setButtonActive } from '../core/dom';
import {
  clearTestOverrideKeys,
  isAmoledPreferred,
  removeLocalStorage,
  STORAGE_KEYS,
  writeLocalStorage,
} from '../core/storage';

export function applyPreferences(doc: Document = document): void {
  window.__applyArgonPreferences?.(doc);
}

let colorPicker: Pickr | undefined;

function currentColor(): string {
  return document.documentElement.style.getPropertyValue('--themecolor').trim();
}

/** 取色器挂在 body 下，以免被设置面板的滚动区域裁切。 */
async function initColorPicker(el: HTMLElement): Promise<void> {
  const { default: Pickr } = await import('@simonwep/pickr');
  if (!el.isConnected) return;

  const picker = Pickr.create({
    el,
    theme: 'monolith',
    appClass: 'theme-color-picker-box',
    position: 'top-end',
    sliders: 'h',
    lockOpacity: true,
    comparison: false,
    adjustableNumbers: false,
    default: currentColor(),
    swatches: el.dataset.swatches?.split(','),
    components: {
      palette: true,
      preview: true,
      hue: true,
      interaction: { hex: true, rgba: true, input: true, cancel: true, save: true },
    },
    i18n: {
      'ui:dialog': '主题色',
      'btn:toggle': '自定义主题色',
      'btn:swatch': '预设主题色',
      'btn:save': '确定',
      'btn:cancel': '恢复博客默认',
      'aria:btn:save': '确定',
      'aria:btn:cancel': '恢复博客默认',
      'aria:input': '颜色值',
      'aria:palette': '饱和度和亮度',
      'aria:hue': '色相',
    },
  });
  picker.on('change', (color: Pickr.HSVaColor) => {
    if (!picker.isOpen()) return;
    clearTestOverrideKeys('primaryColor');
    writeLocalStorage(STORAGE_KEYS.primaryColor, color.toHEXA().toString());
    applyPreferences();
  });
  picker.on('save', () => picker.hide());
  picker.on('cancel', () => {
    picker.hide();
    clearTestOverrideKeys('primaryColor');
    removeLocalStorage(STORAGE_KEYS.primaryColor);
    applyPreferences();
  });
  colorPicker = picker;
}

export function destroyColorPicker(): void {
  colorPicker?.destroyAndRemove();
  colorPicker = undefined;
}

export function setSettingsPopupOpen(open: boolean): void {
  const popup = byId('fabtn_blog_settings_popup');
  if (!popup) return;
  popup.setAttribute('data-open', String(open));
  byId('fabtn_toggle_blog_settings_popup')?.setAttribute('aria-expanded', String(open));
  if (open) {
    const el = byId('theme-color-picker');
    if (markElementBound(el)) void initColorPicker(el);
  } else {
    colorPicker?.hide();
  }
}

export function syncSettingsPopupUI(): void {
  const root = document.documentElement;
  const nightMode = byId<HTMLSelectElement>('argon-night-mode');
  const darkSwitch = byId<HTMLInputElement>('blog_setting_darkmode_switch');
  if (nightMode && darkSwitch) {
    nightMode.value = root.dataset.colorMode === 'system'
      ? 'system'
      : isAmoledPreferred() ? 'amoled' : 'dark';
    darkSwitch.checked = root.classList.contains('darkmode');
  }

  const radius = byId<HTMLInputElement>('blog_setting_card_radius');
  if (radius) {
    radius.value = String(parseFloat(root.style.getPropertyValue('--argon-card-radius')));
    radius.style.setProperty('--progress', `${radius.valueAsNumber / Number(radius.max) * 100}%`);
    radius.setAttribute('aria-valuetext', `${radius.value} px`);
  }

  const isSerif = root.classList.contains('use-serif');
  const isBigShadow = root.classList.contains('card-shadow-big');
  queryAll<HTMLButtonElement>('[data-setting-font]').forEach((button) => {
    setButtonActive(button, (button.dataset.settingFont === 'serif') === isSerif);
  });
  queryAll<HTMLButtonElement>('[data-setting-shadow]').forEach((button) => {
    setButtonActive(button, (button.dataset.settingShadow === 'big') === isBigShadow);
  });
  queryAll<HTMLButtonElement>('[data-setting-filter]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.settingFilter === root.dataset.argonFilter));
  });

  const primary = currentColor().toUpperCase();
  if (colorPicker && !colorPicker.isOpen() && colorPicker.getColor().toHEXA().toString() !== primary) {
    colorPicker.setColor(primary, true);
    colorPicker.applyColor(true);
  }
}

export function initSettingsPopup(): void {
  const nightMode = byId<HTMLSelectElement>('argon-night-mode');
  const darkSwitch = byId<HTMLInputElement>('blog_setting_darkmode_switch');
  const radius = byId<HTMLInputElement>('blog_setting_card_radius');
  if (markElementBound(nightMode)) {
    nightMode.addEventListener('change', () => {
      clearTestOverrideKeys('colorMode');
      writeLocalStorage(STORAGE_KEYS.amoledDark, String(nightMode.value === 'amoled'));
      writeLocalStorage(STORAGE_KEYS.colorMode, nightMode.value === 'system' ? 'system' : 'dark');
      applyPreferences();
    });
  }
  if (markElementBound(darkSwitch)) {
    darkSwitch.addEventListener('change', () => {
      clearTestOverrideKeys('colorMode');
      writeLocalStorage(STORAGE_KEYS.colorMode, darkSwitch.checked ? 'dark' : 'light');
      applyPreferences();
    });
  }
  if (markElementBound(radius)) {
    radius.addEventListener('input', () => {
      clearTestOverrideKeys('cardRadius');
      writeLocalStorage(STORAGE_KEYS.cardRadius, radius.value);
      applyPreferences();
    });
  }
}

export function handleSettingsClick(target: HTMLElement): boolean {
  const popup = byId('fabtn_blog_settings_popup');
  if (target.closest('#fabtn_toggle_blog_settings_popup, #blog-settings-close') && popup) {
    setSettingsPopupOpen(popup.dataset.open !== 'true');
    return true;
  }

  if (target.closest('#argon-radius-reset')) {
    clearTestOverrideKeys('cardRadius');
    removeLocalStorage(STORAGE_KEYS.cardRadius);
    applyPreferences();
    return true;
  }

  const bindings = [
    ['data-setting-font', 'font'],
    ['data-setting-shadow', 'cardShadow'],
    ['data-setting-filter', 'filter'],
  ] as const;
  for (const [attr, key] of bindings) {
    const value = target.closest(`[${attr}]`)?.getAttribute(attr);
    if (value) {
      clearTestOverrideKeys(key);
      writeLocalStorage(STORAGE_KEYS[key], value);
      applyPreferences();
      return true;
    }
  }
  return false;
}
