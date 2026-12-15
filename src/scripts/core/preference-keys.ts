/** 同源标签页共享的外观偏好。 */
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
