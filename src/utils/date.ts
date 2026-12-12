/**
 * 日期格式化工具模块，统一使用固定时区提取年月日，避免 UTC 与本地时区混用导致的跨年或偏移问题。
 */

import { siteTimeZone } from '../config/site.config.ts';

interface DateParts {
  year: number;
  month: string;
  day: string;
}

/**
 * 按统一时区提取日期的年、月、日片段。
 */
const dateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: siteTimeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function getDateParts(date: Date): DateParts {
  const parts = dateFormatter.formatToParts(date);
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

function dateTimeFormatter(timeZone: string) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
}

const siteDateTime = dateTimeFormatter(siteTimeZone);

/**
 * 按指定时区与 PHP `date()` 常用格式符（`Y, m, n, d, j, H, G, i, s`）格式化日期时间。
 */
export function formatPhpDate(
  dateInput: Date | string | number | undefined,
  format = 'Y-n-d G:i:s',
  timeZone = siteTimeZone,
): string {
  if (dateInput === undefined || dateInput === null || dateInput === '') {
    return '';
  }

  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const formatter = timeZone === siteTimeZone ? siteDateTime : dateTimeFormatter(timeZone);
  const parts = formatter.formatToParts(date);
  const readPart = (type: Intl.DateTimeFormatPartTypes, fallback: string): string =>
    parts.find((part) => part.type === type)?.value ?? fallback;

  const year = readPart('year', String(date.getUTCFullYear()));
  const monthNum = Number(readPart('month', '1'));
  const dayNum = Number(readPart('day', '1'));
  const rawHour = Number(readPart('hour', '0'));
  const hourNum = rawHour === 24 ? 0 : rawHour;
  const minuteNum = Number(readPart('minute', '0'));
  const secondNum = Number(readPart('second', '0'));

  const tokens: Record<string, string> = {
    Y: year,
    m: String(monthNum).padStart(2, '0'),
    n: String(monthNum),
    d: String(dayNum).padStart(2, '0'),
    j: String(dayNum),
    H: String(hourNum).padStart(2, '0'),
    G: String(hourNum),
    i: String(minuteNum).padStart(2, '0'),
    s: String(secondNum).padStart(2, '0'),
  };

  let output = '';
  for (let idx = 0; idx < format.length; idx += 1) {
    const ch = format[idx];
    if (ch === '\\' && idx + 1 < format.length) {
      output += format[idx + 1];
      idx += 1;
      continue;
    }
    output += tokens[ch] ?? ch;
  }

  return output;
}
