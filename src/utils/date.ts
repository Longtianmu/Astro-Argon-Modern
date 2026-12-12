/** 站点时区日期格式化与 Argon PHP 日期短代码兼容。 */
import { siteTimeZone } from '../config/site.config.ts';

// 固定输出格式，避免站点语言或部署机器时区改变文章路径。
const dateOptions = {
  timeZone: siteTimeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
} as const;
const dateFormatter = new Intl.DateTimeFormat('en-CA', dateOptions);

/** 无时区的文章时间统一按 UTC 解释，集合字段和短代码共用。 */
export function parsePostDate(value: Date | string | number): Date {
  if (value instanceof Date) return value;
  if (typeof value === 'number') return new Date(value);
  const text = value.trim();
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/i.test(text)) {
    return new Date(text.replace(/[t ]/, 'T') + 'Z');
  }
  return new Date(text);
}

/** 格式化为 YYYY-MM-DD，供文章 URL 路由与归档分组使用。 */
export function formatDate(date: Date): string {
  const { year, month, day } = Object.fromEntries(
    dateFormatter.formatToParts(date).map(({ type, value }) => [type, value]),
  );
  return `${year}-${month}-${day}`;
}

const dateTimeFormatter = new Intl.DateTimeFormat('en-CA', {
  ...dateOptions,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

/** 兼容 Argon 时间短代码使用的 PHP 日期格式符和反斜杠转义。 */
export function formatPhpDate(
  input: Date | string | number | undefined,
  format = 'Y-n-d G:i:s',
): string {
  if (input == null || input === '') return '';
  const date = parsePostDate(input);
  if (Number.isNaN(date.getTime())) return '';

  const { year, month, day, hour, minute, second } = Object.fromEntries(
    dateTimeFormatter.formatToParts(date).map(({ type, value }) => [type, value]),
  );
  const tokens: Record<string, string> = {
    Y: year,
    m: month,
    n: String(Number(month)),
    d: day,
    j: String(Number(day)),
    H: hour,
    G: String(Number(hour)),
    i: minute,
    s: second,
  };
  return format.replace(/\\(.)|[YmndjHGis]/g, (token, escaped) => escaped ?? tokens[token]);
}
