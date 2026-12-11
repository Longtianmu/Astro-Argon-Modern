/**
 * Argon 短代码属性解析、颜色归一化与 PHP 风格日期格式化工具。
 */

/**
 * Argon 短代码支持的标准语义颜色名称。
 */
export type ShortcodeColor =
  | 'indigo'
  | 'green'
  | 'red'
  | 'blue'
  | 'orange'
  | 'black';

const COLOR_ALIASES: Record<string, ShortcodeColor> = {
  indigo: 'indigo',
  primary: 'indigo',
  purple: 'indigo',
  green: 'green',
  success: 'green',
  red: 'red',
  danger: 'red',
  blue: 'blue',
  info: 'blue',
  orange: 'orange',
  warning: 'orange',
  black: 'black',
  dark: 'black',
};

/**
 * 将中文弯引号统一规范化为 ASCII 直引号，便于属性解析。
 */
function normalizeQuotes(raw: string): string {
  return raw
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2018\u2019]/g, "'");
}

/**
 * 解析短代码标签内的属性字符串，兼容双引号、单引号、中文弯引号、无引号值及布尔标志。
 */
export function parseShortcodeAttributes(rawAttrs: string): Record<string, string> {
  const result: Record<string, string> = {};
  const normalized = normalizeQuotes(rawAttrs).trim();
  if (!normalized) {
    return result;
  }

  const attrPattern =
    /([a-zA-Z_][\w-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"']+)))?/g;

  let match: RegExpExecArray | null;
  while ((match = attrPattern.exec(normalized)) !== null) {
    const key = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? 'true';
    result[key] = value.trim();
  }

  return result;
}

/**
 * 将 Argon / Bootstrap 颜色别名归一化为标准短代码颜色类后缀。
 */
export function normalizeShortcodeColor(
  raw?: string,
  fallback: ShortcodeColor = 'indigo',
): ShortcodeColor {
  if (!raw) {
    return fallback;
  }
  const key = raw.trim().toLowerCase();
  return COLOR_ALIASES[key] ?? fallback;
}

/**
 * 解析布尔型短代码属性值。
 */
export function parseBooleanAttr(
  raw: string | undefined,
  fallback = false,
): boolean {
  if (raw === undefined) {
    return fallback;
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1' || normalized === 'yes' || normalized === 'on') {
    return true;
  }
  if (normalized === 'false' || normalized === '0' || normalized === 'no' || normalized === 'off') {
    return false;
  }
  return fallback;
}

/**
 * 按 PHP `date()` 常用格式符（`Y, m, n, d, j, H, G, i, s`）格式化日期。
 */
export function formatPhpDate(
  dateInput: Date | string | number | undefined,
  format = 'Y-n-d G:i:s',
): string {
  if (dateInput === undefined || dateInput === null || dateInput === '') {
    return '';
  }

  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const year = String(date.getFullYear());
  const monthNum = date.getMonth() + 1;
  const dayNum = date.getDate();
  const hourNum = date.getHours();
  const minuteNum = date.getMinutes();
  const secondNum = date.getSeconds();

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
