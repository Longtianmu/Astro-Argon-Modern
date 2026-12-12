/**
 * Argon 短代码属性解析与颜色归一化工具。
 */

import { parseHttpUrl } from '../../../utils/url.ts';

/** 仅用基准地址判定协议，输出时保留相对路径交由当前内容源解析。 */
export function shortcodeUrl(value?: string): string | undefined {
  if (parseHttpUrl(value, 'https://example.invalid/')) return value?.trim();
}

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
 * WordPress 会将引号转成弯引号，数字后的结束引号还可能变成撇号或双撇号。
 */
function normalizeQuotes(raw: string): string {
  return raw
    .replace(/[\u201c\u201d\u2033]/g, '"')
    .replace(/[\u2018\u2019\u2032]/g, "'");
}

/**
 * 解析短代码标签内的属性字符串，兼容双引号、单引号、中文弯引号、无引号值及布尔标志。
 */
export function parseShortcodeAttributes(rawAttrs: string): Record<string, string> {
  const result: Record<string, string> = Object.create(null);
  const normalized = normalizeQuotes(rawAttrs).trim();
  if (!normalized) {
    return result;
  }

  const attrPattern =
    /([a-zA-Z_][\w-]*)\s*(?:=\s*(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|([^\s"']+)))?/g;

  let match: RegExpExecArray | null;
  while ((match = attrPattern.exec(normalized)) !== null) {
    const key = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? 'true';
    result[key] = value.trim().replace(/\\(["'\\])/g, '$1');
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
  return Object.hasOwn(COLOR_ALIASES, key) ? COLOR_ALIASES[key] : fallback;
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
  if (
    normalized === 'true' ||
    normalized === '1' ||
    normalized === 'yes' ||
    normalized === 'on'
  ) {
    return true;
  }
  if (
    normalized === 'false' ||
    normalized === '0' ||
    normalized === 'no' ||
    normalized === 'off'
  ) {
    return false;
  }
  return fallback;
}
