/** 只接收首屏需要的展示选项。传入已读取的偏好、时钟和系统状态，方便独立验证。 */
import type { SiteConfig } from '../../config/schema.ts';
import {
  colorModes, filterModes, fontOptions, layoutOptions, maxCardRadius, postListOptions, shadowOptions,
  type EffectivePreferences, type LayoutMode,
} from '../../config/preferences.ts';
import { isNightTime } from '../../utils/color.js';

export type ThemeDefaults = Pick<SiteConfig['theme'], 'frostedGlass' | 'cardRadius' | 'primaryColor' |
  'defaultColorMode' | 'nightStart' | 'nightEnd' | 'showSideButton' | 'defaultFont' | 'cardShadow' |
  'enableAmoledDark' | 'defaultAmoled' | 'allowUserColorPicker'> & {
  layoutMode: LayoutMode;
  postColumns: EffectivePreferences['postColumns'];
  showBannerWave: boolean;
  enableTestSwitcher: boolean;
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

interface PreferenceInput {
  saved: Partial<Record<'font' | 'cardShadow' | 'cardRadius' | 'filter' | 'colorMode' |
    'primaryColor' | 'amoledDark' | 'floatingSide' | 'testPrimaryColor', string | null>>;
  manual?: string | null;
  overrides?: Partial<Record<keyof EffectivePreferences, unknown>>;
  prefersDark: boolean;
  clock: string;
}

const columns = postListOptions.map(({ value }) => String(value) as EffectivePreferences['postColumns']);
const modes = colorModes.map(({ value }) => value).filter((mode) => mode !== 'amoled');

function validColor(color?: string | null) {
  return color && /^#[0-9a-f]{6}$/i.test(color) ? color : undefined;
}

export function resolvePreferences(cfg: ThemeDefaults, input: PreferenceInput): EffectivePreferences {
  const { manual, saved, prefersDark, clock } = input;
  const dev = cfg.enableTestSwitcher ? input.overrides ?? {} : {};
  const radius = Number(dev.cardRadius ?? saved.cardRadius ?? cfg.cardRadius);
  const baseMode = cfg.defaultColorMode === 'amoled' ? 'dark' : cfg.defaultColorMode;
  let colorMode = manual === 'light' || manual === 'dark' ? manual
    : modes.find((value) => value === saved.colorMode) ?? baseMode;
  let amoledPref = cfg.enableAmoledDark && (saved.amoledDark === 'true' ||
    (saved.amoledDark !== 'false' && (cfg.defaultColorMode === 'amoled' || cfg.defaultAmoled)));
  const mode = modes.find((value) => value === dev.colorMode);
  if (mode || dev.colorMode === 'amoled') {
    colorMode = mode ?? 'dark';
    amoledPref = dev.colorMode === 'amoled';
  }

  function option<T extends string>(items: readonly { value: T }[], override: unknown, stored: unknown, fallback: T) {
    return items.find(({ value }) => value === override)?.value
      ?? items.find(({ value }) => value === stored)?.value ?? fallback;
  }

  const preview = cfg.enableTestSwitcher ? validColor(saved.testPrimaryColor) : undefined;
  const visitor = cfg.allowUserColorPicker ? validColor(saved.primaryColor) : undefined;
  return Object.freeze({
    layoutMode: option(layoutOptions, dev.layoutMode, undefined, cfg.layoutMode),
    postColumns: columns.find((value) => value === dev.postColumns) ?? cfg.postColumns,
    hideWave: typeof dev.hideWave === 'boolean' ? dev.hideWave : !cfg.showBannerWave,
    frostedGlass: typeof dev.frostedGlass === 'boolean' ? dev.frostedGlass : cfg.frostedGlass,
    cardRadius: radius >= 0 && radius <= maxCardRadius ? radius : cfg.cardRadius,
    colorMode,
    amoledPref,
    isDark: colorMode === 'dark' || (colorMode === 'system' && prefersDark) ||
      (colorMode === 'schedule' && isNightTime(clock, cfg.nightStart, cfg.nightEnd)),
    floatingSide: cfg.showSideButton && saved.floatingSide === 'left' ? 'left' : 'right',
    font: option(fontOptions, dev.font, saved.font, cfg.defaultFont),
    cardShadow: option(shadowOptions, dev.cardShadow, saved.cardShadow, cfg.cardShadow),
    filter: option(filterModes, dev.filter, saved.filter, 'off'),
    primaryColor: preview ?? visitor ?? cfg.primaryColor,
  });
}
