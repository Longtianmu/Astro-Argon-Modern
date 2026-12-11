/**
 * 日期格式化工具模块，统一使用固定时区提取年月日，避免 UTC 与本地时区混用导致的跨年或偏移问题。
 */

const DEFAULT_TIME_ZONE = 'Asia/Shanghai';

interface DateParts {
  year: number;
  month: string;
  day: string;
}

/**
 * 按统一时区提取日期的年、月、日片段。
 */
function getDateParts(date: Date, timeZone = DEFAULT_TIME_ZONE): DateParts {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  const parts = formatter.formatToParts(date);
  const year = Number(parts.find((part) => part.type === 'year')?.value ?? date.getUTCFullYear());
  const month = parts.find((part) => part.type === 'month')?.value ?? '01';
  const day = parts.find((part) => part.type === 'day')?.value ?? '01';

  return { year, month, day };
}

/**
 * 获取日期所属年份（与 `formatDate` / `formatMonthDay` 保持严格同源）。
 */
export function getDateYear(date: Date): number {
  return getDateParts(date).year;
}

/**
 * 将日期对象格式化为 `YYYY-MM-DD` 字符串。
 */
export function formatDate(date: Date): string {
  const { year, month, day } = getDateParts(date);
  return `${year}-${month}-${day}`;
}

/**
 * 将日期对象格式化为 `MM-DD` 字符串，用于归档时间线展示。
 */
export function formatMonthDay(date: Date): string {
  const { month, day } = getDateParts(date);
  return `${month}-${day}`;
}
