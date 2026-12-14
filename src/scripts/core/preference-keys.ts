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
