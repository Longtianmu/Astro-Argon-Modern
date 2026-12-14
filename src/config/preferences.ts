/** 访客设置与测试面板共用的显示选项。 */
export const colorModes = [
  { value: 'light', label: '日间' },
  { value: 'dark', label: '夜间' },
  { value: 'amoled', label: 'AMOLED 纯黑' },
  { value: 'system', label: '跟随系统' },
  { value: 'schedule', label: '定时切换' },
] as const;

// 字体和阴影支持设置站点默认值，访客可自行切换。
export const fontOptions = [
  { value: 'sans', label: 'Sans Serif', className: '' },
  { value: 'serif', label: 'Serif', className: 'font-serif' },
] as const;

export const shadowOptions = [
  { value: 'default', label: '浅阴影' },
  { value: 'big', label: '深阴影' },
] as const;

export const filterModes = [
  { value: 'off', label: '关闭', message: '关闭滤镜' },
  { value: 'sunset', label: '日落' },
  { value: 'dark', label: '暗化' },
  { value: 'grayscale', label: '灰度' },
] as const;

export const layoutOptions = [
  { value: 'single', label: '单栏' },
  { value: 'double', label: '双栏' },
  { value: 'double-reverse', label: '双栏反转' },
  { value: 'triple', label: '三栏' },
] as const;

export const postListOptions = [
  { value: 1, label: '单列' },
  { value: 2, label: '双列' },
  { value: 'masonry', label: '双列瀑布流' },
  { value: 'masonry-3', label: '三列瀑布流' },
  { value: 'masonry-auto', label: '自适应瀑布流' },
] as const;

export const maxCardRadius = 30;

export type LayoutMode = (typeof layoutOptions)[number]['value'];
export type ColorMode = (typeof colorModes)[number]['value'];

/** 同源标签页共享的外观偏好，开发预览色与访客选色分别保存。 */
export const STORAGE_KEYS = {
  colorMode: 'argon-color-mode',
  amoledDark: 'argon-amoled-dark',
  font: 'argon-font',
  cardShadow: 'argon-card-shadow',
  cardRadius: 'argon-card-radius',
  filter: 'argon-filter',
  floatingSide: 'argon-floating-side',
  primaryColor: 'argon-primary-color',
} as const;

/** 手动日夜切换和按钮折叠仅影响当前标签页。 */
export const SESSION_KEYS = {
  manualMode: 'argon-manual-mode',
  collapsed: 'argon-buttons-collapsed',
} as const;

export const preferenceIds = {
  settings: 'fabtn_blog_settings_popup',
  settingsToggle: 'fabtn_toggle_blog_settings_popup',
} as const;

// 开发预览单独编译，生产环境的跨标签页监听不收集这些键。
export const previewKeys = {
  primaryColor: 'argon-dev-primary-color',
  overrides: 'argon-dev-test-overrides',
} as const;

export const previewIds = {
  panel: 'argon-test-switcher-panel',
  toggle: 'argon-test-switcher-btn',
} as const;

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
