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

export function createDateFormatters(timeZone: string) {
  // 固定输出格式，避免站点语言或部署机器时区改变文章路径。
  const dateOptions = {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  } as const;
  const dateFormatter = new Intl.DateTimeFormat('en-CA', dateOptions);

  /** 格式化为 YYYY-MM-DD，供文章 URL 路由与归档分组使用。 */
  function formatDate(date: Date): string {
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
  function formatPhpDate(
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
    if (/[^YmndjHGis0-9: ./_-]/.test(format)) {
      // 以站点日历日期计算星期、年内天数和 ISO 周，避免受服务器时区及夏令时影响。
      const y = Number(year), m = Number(month), d = Number(day), hours = Number(hour);
      const local = Date.UTC(y, m - 1, d);
      const weekday = new Date(local).getUTCDay();
      const thursday = local + (4 - (weekday || 7)) * 86400000;
      const weekYear = new Date(thursday).getUTCFullYear();
      const pad = (n: number) => String(n).padStart(2, '0');
      const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
        'August', 'September', 'October', 'November', 'December'];
      const offset = Math.round((Date.UTC(y, m - 1, d, hours, +minute, +second) - date.getTime()) / 60000);
      const zone = (offset < 0 ? '-' : '+') + pad(Math.floor(Math.abs(offset) / 60)) + ':' + pad(Math.abs(offset) % 60);
      Object.assign(tokens, {
        y: year.slice(-2), D: days[weekday].slice(0, 3), l: days[weekday],
        N: String(weekday || 7), w: String(weekday), z: String((local - Date.UTC(y, 0, 1)) / 86400000),
        S: d >= 11 && d <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][d % 10] ?? 'th'),
        W: pad(Math.floor((thursday - Date.UTC(weekYear, 0, 1)) / 604800000) + 1), o: String(weekYear),
        F: months[m - 1], M: months[m - 1].slice(0, 3), t: String(new Date(Date.UTC(y, m, 0)).getUTCDate()),
        L: new Date(Date.UTC(y, 1, 29)).getUTCDate() === 29 ? '1' : '0',
        a: hours < 12 ? 'am' : 'pm', A: hours < 12 ? 'AM' : 'PM',
        h: pad(hours % 12 || 12), g: String(hours % 12 || 12),
        e: timeZone, P: zone, O: zone.replace(':', ''), Z: String(offset * 60),
        U: String(Math.floor(date.getTime() / 1000)),
        c: year + '-' + month + '-' + day + 'T' + hour + ':' + minute + ':' + second + zone,
        r: days[weekday].slice(0, 3) + ', ' + day + ' ' + months[m - 1].slice(0, 3) + ' ' + year +
          ' ' + hour + ':' + minute + ':' + second + ' ' + zone.replace(':', ''),
      });
    }
    return format.replace(/\\(.)|[a-zA-Z]/g, (token, escaped) => escaped ?? tokens[token] ?? token);
  }

  return { formatDate, formatPhpDate };
}
