// @ts-check
/** 同一天和跨午夜都包含起始分钟，不包含结束分钟。参数统一为 HH:mm。
 * @param {string} clock
 * @param {string} start
 * @param {string} end
 */
export function isNightTime(clock, start, end) {
  return start <= end ? clock >= start && clock < end : clock >= start || clock < end;
}

/** 配置器预览与访客应用各自的覆盖项后按同一规则显示主题。
 * @param {string} mode
 * @param {boolean} prefersDark
 * @param {string} clock
 * @param {{ nightStart: string; nightEnd: string }} theme
 */
export function isDarkMode(mode, prefersDark, clock, theme) {
  return mode === 'dark' || mode === 'amoled' || (mode === 'system' && prefersDark) ||
    (mode === 'schedule' && isNightTime(clock, theme.nightStart, theme.nightEnd));
}

/** @param {{ enableAmoledDark: boolean; defaultAmoled: boolean; defaultColorMode: string }} theme
 * @param {string | null} [saved]
 */
export function amoledPreference(theme, saved) {
  return theme.enableAmoledDark && (saved === 'true' ||
    (saved !== 'false' && (theme.defaultColorMode === 'amoled' || theme.defaultAmoled)));
}
