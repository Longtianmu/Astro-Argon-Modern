/** 访客的外观偏好与右下角设置面板。 */
import type Pickr from '@simonwep/pickr';

import { preferenceIds, STORAGE_KEYS, type EffectivePreferences } from '@/config/preferences';
import { hexToRgb } from '@/utils/color';
import { byId, markElementBound, queryAll, setButtonActive } from '../core/dom';
import {
  clearTestOverrideKeys,
  removeLocalStorage,
  writeLocalStorage,
} from '../core/storage';

export function applyPreferences(doc: Document = document): void {
  window.__applyArgonPreferences?.(doc);
}

let colorPicker: Pickr | undefined;

function syncPickerColor(color = window.__argonPreferences?.primaryColor): void {
  if (!colorPicker || colorPicker.isOpen() || !color) return;
  if (colorPicker.getSelectedColor() && colorPicker.getColor().toHEXA().toString() === color.toUpperCase()) return;
  colorPicker.setColor(color, true);
  colorPicker.applyColor(true);
}

function setPrimaryColor(color?: string): void {
  if (color) writeLocalStorage(STORAGE_KEYS.primaryColor, color);
  else removeLocalStorage(STORAGE_KEYS.primaryColor);
  if (import.meta.env.DEV_SERVER) removeLocalStorage(STORAGE_KEYS.testPrimaryColor);
  applyPreferences();
}

/** 模块加载失败时仍可选色和重置，不依赖浏览器重新请求同一模块。 */
function initNativeColorPicker(el: HTMLElement, color: string): void {
  const input = document.createElement('input');
  input.type = 'color';
  input.id = 'theme-color-native';
  input.value = color;
  input.setAttribute('aria-label', '自定义主题色');
  input.addEventListener('change', () => {
    if (input.isConnected) setPrimaryColor(input.value);
  });

  const reset = document.createElement('button');
  reset.type = 'button';
  reset.textContent = '恢复默认主题色';
  reset.addEventListener('click', () => setPrimaryColor());
  el.removeAttribute('id');
  el.className = 'setting-options';
  el.append(input, reset);
}

/** 取色器挂在 body 下，以免被设置面板的滚动区域裁切。 */
async function initColorPicker(el: HTMLElement): Promise<void> {
  const module = await import('@simonwep/pickr').catch(() => null);
  const primary = window.__argonPreferences?.primaryColor;
  if (!primary || el !== byId('theme-color-picker')) return;
  if (!module) return initNativeColorPicker(el, primary);

  const picker = module.default.create({
    el,
    theme: 'monolith',
    appClass: 'theme-color-picker-box',
    position: 'top-end',
    sliders: 'h',
    lockOpacity: true,
    adjustableNumbers: false,
    default: primary,
    swatches: el.dataset.swatches?.split(','),
    components: {
      palette: true,
      preview: true,
      hue: true,
      interaction: { hex: true, rgba: true, input: true, clear: true, save: true },
    },
    i18n: {
      'ui:dialog': '主题色',
      'btn:toggle': '自定义主题色',
      'btn:swatch': '预设主题色',
      'btn:save': '确定',
      'btn:clear': '恢复博客默认',
      'aria:btn:save': '确定',
      'aria:btn:clear': '恢复博客默认',
      'aria:input': '颜色值',
      'aria:palette': '饱和度和亮度',
      'aria:hue': '色相',
    },
  });
  picker.on('change', (color: Pickr.HSVaColor) => {
    if (!picker.isOpen()) return;
    // 拖动时只预览，确认后再写入访客偏好。
    const hex = color.toHEXA().toString();
    document.documentElement.style.setProperty('--themecolor', hex);
    document.documentElement.style.setProperty('--themecolor-rgbstr', hexToRgb(hex));
  });
  // Pickr 点击旧色时触发 cancel，清除颜色时触发 save(null)。
  picker.on('cancel', () => picker.hide());
  picker.on('save', (color: Pickr.HSVaColor | null) => {
    setPrimaryColor(color?.toHEXA().toString());
    picker.hide();
  });
  picker.on('hide', () => {
    applyPreferences();
    if (document.activeElement?.closest('.theme-color-picker-box')) {
      document.querySelector<HTMLButtonElement>('.setting-color .pcr-button')?.focus({ preventScroll: true });
    }
  });
  colorPicker = picker;
}

export function closeColorPicker(): boolean {
  if (!colorPicker?.isOpen()) return false;
  colorPicker.hide();
  return true;
}

export function destroyColorPicker(): void {
  colorPicker?.destroyAndRemove();
  colorPicker = undefined;
}

export function setSettingsPopupOpen(open: boolean): void {
  const popup = byId(preferenceIds.settings);
  if (!popup) return;
  const trigger = byId(preferenceIds.settingsToggle);
  popup.setAttribute('data-open', String(open));
  trigger?.setAttribute('aria-expanded', String(open));
  if (open) {
    byId('blog-settings-close')?.focus({ preventScroll: true });
    const el = byId('theme-color-picker');
    if (markElementBound(el)) void initColorPicker(el);
  } else {
    if (popup.contains(document.activeElement)) trigger?.focus({ preventScroll: true });
    colorPicker?.hide();
  }
}

export function syncSettingsPopupUI(state: EffectivePreferences): void {
  const nightMode = byId<HTMLSelectElement>('argon-night-mode');
  const darkSwitch = byId<HTMLInputElement>('blog_setting_darkmode_switch');
  if (nightMode && darkSwitch) {
    nightMode.value = state.colorMode === 'system' || state.colorMode === 'schedule'
      ? state.colorMode
      : state.amoledPref ? 'amoled' : 'dark';
    darkSwitch.checked = state.isDark;
  }

  byId('fabtn_side')?.setAttribute('aria-label', state.floatingSide === 'right' ? '移至左侧' : '移至右侧');
  byId('fabtn_night')?.setAttribute('aria-pressed', String(state.isDark));

  const radius = byId<HTMLInputElement>('blog_setting_card_radius');
  if (radius) {
    radius.value = String(state.cardRadius);
    radius.style.setProperty('--progress', `${radius.valueAsNumber / Number(radius.max) * 100}%`);
    radius.setAttribute('aria-valuetext', `${radius.value} px`);
  }

  queryAll<HTMLButtonElement>('[data-setting-font]').forEach((button) => {
    setButtonActive(button, button.dataset.settingFont === state.font);
  });
  queryAll<HTMLButtonElement>('[data-setting-shadow]').forEach((button) => {
    setButtonActive(button, button.dataset.settingShadow === state.cardShadow);
  });
  queryAll<HTMLButtonElement>('[data-setting-filter]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.settingFilter === state.filter));
  });

  const native = byId<HTMLInputElement>('theme-color-native');
  if (native) native.value = state.primaryColor;
  else syncPickerColor(state.primaryColor);
}

export function initSettingsPopup(): void {
  const nightMode = byId<HTMLSelectElement>('argon-night-mode');
  const darkSwitch = byId<HTMLInputElement>('blog_setting_darkmode_switch');
  const radius = byId<HTMLInputElement>('blog_setting_card_radius');
  if (markElementBound(nightMode)) {
    nightMode.addEventListener('change', () => {
      clearTestOverrideKeys('colorMode');
      const mode = nightMode.value;
      if (mode === 'amoled' || mode === 'dark') {
        writeLocalStorage(STORAGE_KEYS.amoledDark, String(mode === 'amoled'));
      }
      writeLocalStorage(STORAGE_KEYS.colorMode, mode === 'amoled' ? 'dark' : mode);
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
  const popup = byId(preferenceIds.settings);
  if (target.closest(`#${preferenceIds.settingsToggle}, #blog-settings-close`) && popup) {
    setSettingsPopupOpen(popup.dataset.open !== 'true');
    return true;
  }

  if (target.closest('#fabtn_side')) {
    writeLocalStorage(STORAGE_KEYS.floatingSide, window.__argonPreferences?.floatingSide === 'left' ? 'right' : 'left');
    applyPreferences();
    return true;
  }
  if (target.closest('#fabtn_night')) {
    clearTestOverrideKeys('colorMode');
    writeLocalStorage(STORAGE_KEYS.colorMode, window.__argonPreferences?.isDark ? 'light' : 'dark');
    applyPreferences();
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
