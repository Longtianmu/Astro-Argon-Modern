/** 模板与交互脚本共用的控件 ID，保留无障碍关联和已有主题选择器。 */
export const drawerIds = {
  panel: 'leftbar',
  toggle: 'fabtn_open_sidebar',
  close: 'leftbar-drawer-close',
  backdrop: 'argon-drawer-backdrop',
} as const;

export const preferenceIds = {
  settings: 'fabtn_blog_settings_popup',
  settingsToggle: 'fabtn_toggle_blog_settings_popup',
} as const;

export const previewIds = {
  panel: 'argon-test-switcher-panel',
  toggle: 'argon-test-switcher-btn',
} as const;
