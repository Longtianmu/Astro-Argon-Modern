/** 只接收首屏需要的展示选项。传入已读取的偏好、时钟和系统状态，方便独立验证。 */
import type { SiteConfig } from '../../config/schema.ts';
import {
  colorModes, filterModes, fontOptions, layoutOptions, maxCardRadius, postListOptions, shadowOptions,
  type ColorMode, type LayoutMode,
} from '../../config/preferences.ts';
import { amoledPreference, isDarkMode } from '../../utils/appearance.js';

/** 应用默认值、访客偏好和开发覆盖项之后的状态。 */
export type EffectivePreferences = Readonly<{
  layoutMode: LayoutMode;
  postColumns: `${(typeof postListOptions)[number]['value']}`;
  hideWave: boolean;
  frostedGlass: boolean;
  cardRadius: number;
  colorMode: Exclude<ColorMode, 'amoled'>;
  amoledPref: boolean;
  isDark: boolean;
  floatingSide: 'left' | 'right';
  font: (typeof fontOptions)[number]['value'];
  cardShadow: (typeof shadowOptions)[number]['value'];
  filter: (typeof filterModes)[number]['value'];
  primaryColor: string;
}>;

export type ThemeDefaults = Pick<SiteConfig['theme'], 'frostedGlass' | 'cardRadius' | 'primaryColor' |
  'defaultColorMode' | 'nightStart' | 'nightEnd' | 'showSideButton' | 'defaultFont' | 'cardShadow' |
  'enableAmoledDark' | 'defaultAmoled' | 'allowUserColorPicker'> & {
  layoutMode: LayoutMode;
  postColumns: EffectivePreferences['postColumns'];
  showBannerWave: boolean;
  enableTestSwitcher?: boolean;
};

declare global {
  interface Window {
    __argonTheme?: {
      state?: EffectivePreferences;
      manualMode?: 'dark' | 'light' | null;
      memory?: Record<string, string | null>;
      apply?: (doc?: Document) => void;
    };
  }
  interface WindowEventMap {
    'argon:state-change': CustomEvent<EffectivePreferences>;
  }
}

export interface PreferenceInput {
  saved: Partial<Record<'font' | 'cardShadow' | 'cardRadius' | 'filter' | 'colorMode' |
    'primaryColor' | 'amoledDark' | 'floatingSide', string | null>>;
  manual?: string | null;
  overrides?: Partial<Record<keyof EffectivePreferences, unknown>>;
  prefersDark: boolean;
  clock: string;
}

const modes = colorModes.map(({ value }) => value).filter((mode) => mode !== 'amoled');

function validColor(color: unknown) {
  return typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? color : undefined;
}

function option<T extends string>(items: readonly { value: T }[], value: unknown, fallback: T) {
  return items.find((item) => item.value === value)?.value ?? fallback;
}

export function resolvePreferences(cfg: ThemeDefaults, input: PreferenceInput): EffectivePreferences {
  const { manual, saved, prefersDark, clock } = input;
  let radius = Number(saved.cardRadius ?? cfg.cardRadius);
  const baseMode = cfg.defaultColorMode === 'amoled' ? 'dark' : cfg.defaultColorMode;
  let colorMode = manual === 'light' || manual === 'dark' ? manual
    : modes.find((value) => value === saved.colorMode) ?? baseMode;
  let amoledPref = amoledPreference(cfg, saved.amoledDark);
  let layoutMode = cfg.layoutMode;
  let postColumns = cfg.postColumns;
  let hideWave = !cfg.showBannerWave;
  let frostedGlass = cfg.frostedGlass;
  let font = option(fontOptions, saved.font, cfg.defaultFont);
  let cardShadow = option(shadowOptions, saved.cardShadow, cfg.cardShadow);
  let filter = option(filterModes, saved.filter, 'off');
  let primaryColor = (cfg.allowUserColorPicker && validColor(saved.primaryColor)) || cfg.primaryColor;

  // 开发面板的候选值校验和覆盖逻辑随开发入口一起裁剪。
  if (import.meta.env.DEV_SERVER && input.overrides) {
    const dev = input.overrides;
    layoutMode = option(layoutOptions, dev.layoutMode, layoutMode);
    const column = postListOptions.find(({ value }) => String(value) === dev.postColumns);
    if (column) postColumns = `${column.value}`;
    if (typeof dev.hideWave === 'boolean') hideWave = dev.hideWave;
    if (typeof dev.frostedGlass === 'boolean') frostedGlass = dev.frostedGlass;
    radius = Number(dev.cardRadius ?? radius);
    const mode = modes.find((value) => value === dev.colorMode);
    if (mode || dev.colorMode === 'amoled') {
      colorMode = mode ?? 'dark';
      amoledPref = dev.colorMode === 'amoled';
    }
    font = option(fontOptions, dev.font, font);
    cardShadow = option(shadowOptions, dev.cardShadow, cardShadow);
    filter = option(filterModes, dev.filter, filter);
    primaryColor = validColor(dev.primaryColor) ?? primaryColor;
  }

  return Object.freeze({
    layoutMode, postColumns, hideWave, frostedGlass, font, cardShadow, filter, primaryColor,
    cardRadius: radius >= 0 && radius <= maxCardRadius ? radius : cfg.cardRadius,
    colorMode,
    amoledPref,
    isDark: isDarkMode(colorMode, prefersDark, clock, cfg),
    floatingSide: cfg.showSideButton && saved.floatingSide === 'left' ? 'left' : 'right',
  });
}
