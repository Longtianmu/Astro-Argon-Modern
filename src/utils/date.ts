/**
 * 日期格式化工具模块，提供统一的日期与月日字符串输出。
 */

/**
 * 将日期对象格式化为 `YYYY-MM-DD` 字符串。
 */
export function formatDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * 将日期对象格式化为 `MM-DD` 字符串，用于归档时间线展示。
 */
export function formatMonthDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${month}-${day}`;
}
