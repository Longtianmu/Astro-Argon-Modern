/** 只接收首屏需要的展示选项。传入已读取的偏好、时钟和系统状态，方便独立验证。 */
import type { ThemeDefaults } from '../../config/theme-defaults.ts';
import {
  colorModes, filterModes, fontOptions, maxCardRadius, shadowOptions,
  type ColorMode,
} from '../../config/preferences.ts';
import { amoledPreference, isDarkMode } from '../../utils/appearance.js';

/** 应用站点默认值和访客偏好之后的状态。 */
export type EffectivePreferences = Readonly<{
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
  const radius = Number(saved.cardRadius ?? cfg.cardRadius);
  const baseMode = cfg.defaultColorMode === 'amoled' ? 'dark' : cfg.defaultColorMode;
  const colorMode = manual === 'light' || manual === 'dark' ? manual
    : modes.find((value) => value === saved.colorMode) ?? baseMode;
  const amoledPref = amoledPreference(cfg, saved.amoledDark);
  const font = option(fontOptions, saved.font, cfg.defaultFont);
  const cardShadow = option(shadowOptions, saved.cardShadow, cfg.cardShadow);
  const filter = option(filterModes, saved.filter, 'off');
  const primaryColor = (cfg.allowUserColorPicker && validColor(saved.primaryColor)) || cfg.primaryColor;

  return Object.freeze({
    font, cardShadow, filter, primaryColor,
    cardRadius: radius >= 0 && radius <= maxCardRadius ? radius : cfg.cardRadius,
    colorMode,
    amoledPref,
    isDark: isDarkMode(colorMode, prefersDark, clock, cfg),
    floatingSide: cfg.showSideButton && saved.floatingSide === 'left' ? 'left' : 'right',
  });
}
