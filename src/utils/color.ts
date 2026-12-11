/**
 * 颜色格式转换工具模块，统一提供十六进制主色到 RGB 三元组的解析。
 */

/**
 * 将六位十六进制颜色值（如 `#5e72e4`）转换为逗号分隔的 RGB 字符串（如 `94, 114, 228`）。
 * 非法格式时回退到 Argon 默认主题色 `94, 114, 228`。
 */
export function hexToRgb(hex: string): string {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) {
    return '94, 114, 228';
  }
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `${r}, ${g}, ${b}`;
}
