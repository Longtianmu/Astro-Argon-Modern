import { siteTimeZone } from '../config/site.config.ts';

// 固定输出格式，避免站点语言或部署机器时区改变文章路径。
const dateOptions = {
  timeZone: siteTimeZone,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
} as const;
const dateFormatter = new Intl.DateTimeFormat('en-CA', dateOptions);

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
  const date = input instanceof Date ? input : new Date(input);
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
