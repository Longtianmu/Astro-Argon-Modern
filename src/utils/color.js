/** 站点配色已由配置 Schema 校验为六位十六进制格式。
 * @param {string} hex
 */
export function hexToRgb(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `${r}, ${g}, ${b}`;
}

/** 同一天和跨午夜都包含起始分钟，不包含结束分钟。参数统一为 HH:mm。
 * @param {string} clock
 * @param {string} start
 * @param {string} end
 */
export function isNightTime(clock, start, end) {
  return start <= end ? clock >= start && clock < end : clock >= start || clock < end;
}
