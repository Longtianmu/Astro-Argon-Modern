/** 访客的外观偏好与右下角设置面板。 */
import type Pickr from '@simonwep/pickr';

import { t } from '../../utils/i18n.ts';
import { preferenceIds, previewKeys, SESSION_KEYS, STORAGE_KEYS } from '../core/preference-keys';
import type { EffectivePreferences } from '../core/preferences';
import { hexToRgb } from '@/utils/color';
import { byId, markElementBound, queryAll, setButtonActive } from '../core/dom';
import { removeLocalStorage, writeLocalStorage } from '../core/storage';
import { clearTestOverrideKeys } from './test-overrides';

export function applyPreferences(doc: Document = document): void {
  window.__argonTheme?.apply?.(doc);
}

let colorPicker: Pickr | undefined;

function syncPickerColor(color = window.__argonTheme?.state?.primaryColor): void {
  if (!colorPicker || colorPicker.isOpen() || !color) return;
  if (colorPicker.getSelectedColor() && colorPicker.getColor().toHEXA().toString() === color.toUpperCase()) return;
  colorPicker.setColor(color, true);
  colorPicker.applyColor(true);
}

function setPrimaryColor(color?: string): void {
  if (color) writeLocalStorage(STORAGE_KEYS.primaryColor, color);
  else removeLocalStorage(STORAGE_KEYS.primaryColor);
  if (import.meta.env.DEV_SERVER) removeLocalStorage(previewKeys.primaryColor);
  applyPreferences();
}

/** 模块加载失败时仍可选色和重置，不依赖浏览器重新请求同一模块。 */
function initNativeColorPicker(el: HTMLElement, color: string): void {
  const input = document.createElement('input');
  input.type = 'color';
  input.id = 'theme-color-native';
  input.value = color;
  input.setAttribute('aria-label', t('自定义主题色'));
  input.addEventListener('change', () => {
    if (input.isConnected) setPrimaryColor(input.value);
  });

  const reset = document.createElement('button');
  reset.type = 'button';
  reset.textContent = t('恢复默认主题色');
  reset.addEventListener('click', () => setPrimaryColor());
  el.removeAttribute('id');
  el.className = 'setting-options';
  el.append(input, reset);
}

/** 取色器挂在 body 下，以免被设置面板的滚动区域裁切。 */
async function initColorPicker(el: HTMLElement): Promise<void> {
  const assets = await Promise.all([
    import('@simonwep/pickr'),
    import('@simonwep/pickr/dist/themes/monolith.min.css?inline'),
  ]).catch(() => null);
  const primary = window.__argonTheme?.state?.primaryColor;
  if (!primary || el !== byId('theme-color-picker')) return;
  if (!assets) return initNativeColorPicker(el, primary);

  // ClientRouter 会替换 head。每页首次打开时复用缓存的样式，放在本地窄屏规则之前。
  const [module, theme] = assets;
  const style = document.createElement('style');
  style.textContent = theme.default;
  document.head.prepend(style);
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
      'ui:dialog': t('主题色'),
      'btn:toggle': t('自定义主题色'),
      'btn:swatch': t('预设主题色'),
      'btn:save': t('确定'),
      'btn:clear': t('恢复博客默认'),
      'aria:btn:save': t('确定'),
      'aria:btn:clear': t('恢复博客默认'),
      'aria:input': t('颜色值'),
      'aria:palette': t('饱和度和亮度'),
      'aria:hue': t('色相'),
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
    popup.scrollTop = 0;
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
      : 'manual';
    const amoled = byId<HTMLOptionElement>('argon-amoled');
    if (amoled) {
      amoled.text = (state.amoledPref ? '☑ ' : '☐ ') + t('夜间使用纯黑背景');
      nightMode.options[0].text = state.amoledPref ? t('夜间模式') + ' · ' + t('纯黑') : t('夜间模式');
    }
    darkSwitch.checked = state.isDark;
  }

  byId('fabtn_side')?.setAttribute('aria-label', state.floatingSide === 'right' ? t('移至左侧') : t('移至右侧'));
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

function setManualMode(mode: 'dark' | 'light' | null) {
  if (import.meta.env.DEV_SERVER) clearTestOverrideKeys('colorMode');
  // 受限存储环境仍在当前文档内生效。
  (window.__argonTheme ??= {}).manualMode = mode;
  try {
    if (mode) sessionStorage.setItem(SESSION_KEYS.manualMode, mode);
    else sessionStorage.removeItem(SESSION_KEYS.manualMode);
  } catch { /* 仅保留内存中的选择。 */ }
}

/** 窄屏可选的收起操作复用原版设置齿轮，单击依旧打开设置。 */
function initToolbarCollapse() {
  const trigger = byId(preferenceIds.settingsToggle);
  const controls = byId('fabtn_controls');
  if (!controls || !trigger?.hasAttribute('data-collapsible') || !markElementBound(trigger)) return;
  const small = matchMedia('(max-width: 900px), (max-height: 500px)');
  const update = (collapsed: boolean) => {
    controls.toggleAttribute('data-collapsed', collapsed);
    trigger.setAttribute('aria-description', collapsed ? t('长按或按 Shift + Enter 展开工具栏') : t('长按或按 Shift + Enter 收起工具栏'));
  };
  let collapsed = false;
  try { collapsed = sessionStorage.getItem(SESSION_KEYS.collapsed) === 'true'; } catch { /* 使用默认值。 */ }
  update(collapsed);

  const toggle = (event: Event) => {
    if (!small.matches) return;
    event.preventDefault();
    event.stopPropagation();
    if (event instanceof KeyboardEvent && event.repeat) return;
    setSettingsPopupOpen(false);
    collapsed = !collapsed;
    update(collapsed);
    try { sessionStorage.setItem(SESSION_KEYS.collapsed, String(collapsed)); } catch { /* 只保留到本页关闭。 */ }
  };
  let pressedAt: number | undefined;
  trigger.addEventListener('pointerdown', (event) => {
    pressedAt = event.isPrimary && event.button === 0 ? event.timeStamp : undefined;
  });
  trigger.addEventListener('pointercancel', () => { pressedAt = undefined; });
  trigger.addEventListener('contextmenu', (event) => {
    if (small.matches && event.pointerType === 'touch') event.preventDefault();
  });
  trigger.addEventListener('click', (event) => {
    if (event.detail && pressedAt !== undefined && event.timeStamp - pressedAt >= 500) toggle(event);
    pressedAt = undefined;
  });
  trigger.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.shiftKey) toggle(event);
  });
}

function keepSettingsFocus(event: KeyboardEvent) {
  if (event.key !== 'Tab') return;
  const popup = byId(preferenceIds.settings);
  if (popup?.dataset.open !== 'true') return;
  const root = colorPicker?.isOpen() ? document.querySelector('.theme-color-picker-box') : popup;
  if (!root) return;
  const items = queryAll('button, input, select, a[href], [tabindex]', root)
    .filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
  const first = items[0];
  const last = items.at(-1);
  if (root.contains(document.activeElement) && document.activeElement !== (event.shiftKey ? first : last)) return;
  event.preventDefault();
  (event.shiftKey ? last : first)?.focus();
}

export function initSettingsPopup(): void {
  initToolbarCollapse();
  document.addEventListener('keydown', keepSettingsFocus);
  const nightMode = byId<HTMLSelectElement>('argon-night-mode');
  const darkSwitch = byId<HTMLInputElement>('blog_setting_darkmode_switch');
  const radius = byId<HTMLInputElement>('blog_setting_card_radius');
  if (markElementBound(nightMode)) {
    nightMode.addEventListener('change', () => {
      if (nightMode.value === 'amoled') {
        // 原版允许在日间预选夜间背景。只切换这项偏好，随后恢复当前模式的选中状态。
        if (import.meta.env.DEV_SERVER) clearTestOverrideKeys('colorMode');
        writeLocalStorage(STORAGE_KEYS.amoledDark, String(!window.__argonTheme?.state?.amoledPref));
      } else if (nightMode.value === 'manual') {
        setManualMode(window.__argonTheme?.state?.isDark ? 'dark' : 'light');
      } else {
        setManualMode(null);
        writeLocalStorage(STORAGE_KEYS.colorMode, nightMode.value);
      }
      applyPreferences();
    });
  }
  if (markElementBound(darkSwitch)) {
    darkSwitch.addEventListener('change', () => {
      setManualMode(darkSwitch.checked ? 'dark' : 'light');
      applyPreferences();
    });
  }
  if (markElementBound(radius)) {
    radius.addEventListener('input', () => {
      if (import.meta.env.DEV_SERVER) clearTestOverrideKeys('cardRadius');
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
    const buttons = byId('float_action_buttons')!;
    if (buttons.hasAttribute('data-moving')) return true;
    const side = window.__argonTheme?.state?.floatingSide === 'left' ? 'right' : 'left';
    const move = () => {
      writeLocalStorage(STORAGE_KEYS.floatingSide, side);
      applyPreferences();
      buttons.removeAttribute('data-moving');
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) move();
    else {
      buttons.setAttribute('data-moving', '');
      // 在交换文档之前提交已选位置，防止动画结束后修改下一页的偏好。
      const finish = () => {
        window.clearTimeout(timer);
        document.removeEventListener('astro:before-swap', finish, true);
        move();
      };
      const timer = window.setTimeout(finish, 300);
      document.addEventListener('astro:before-swap', finish, { capture: true, once: true });
    }
    return true;
  }
  if (target.closest('#fabtn_night')) {
    setManualMode(window.__argonTheme?.state?.isDark ? 'light' : 'dark');
    applyPreferences();
    return true;
  }

  if (target.closest('#argon-radius-reset')) {
    if (import.meta.env.DEV_SERVER) clearTestOverrideKeys('cardRadius');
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
      if (import.meta.env.DEV_SERVER) clearTestOverrideKeys(key);
      writeLocalStorage(STORAGE_KEYS[key], value);
      applyPreferences();
      return true;
    }
  }
  return false;
}
