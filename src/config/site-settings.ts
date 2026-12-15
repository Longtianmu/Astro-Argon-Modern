/** 构建和本机配置服务共用。合并后由当前站点配置规则筛选字段并校验。 */
import defaults from './site.defaults.json' with { type: 'json' };
import type { SiteConfig } from './schema.ts';

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// 只递归合并两边共有的对象。数组整体替换。
export function withSiteDefaults(input: unknown, base: unknown = defaults): unknown {
  if (!isObject(base) || !isObject(input)) return input;
  const result = { ...base, ...input };
  for (const key of Object.keys(input)) {
    if (Object.hasOwn(base, key)) result[key] = withSiteDefaults(input[key], base[key]);
  }
  return result;
}

/** 只检查文件中显式写入的字段。被忽略的整组配置只报告组名，不输出其内容。 */
export function siteConfigWarnings(input: unknown, config: SiteConfig): string[] {
  const warnings: string[] = [];
  function visit(raw: unknown, parsed: unknown, prefix: string) {
    if (Array.isArray(raw) && Array.isArray(parsed)) {
      raw.forEach((item, i) => visit(item, parsed[i], `${prefix}[${i}]`));
      return;
    }
    if (!isObject(raw) || !isObject(parsed)) return;
    for (const key of Object.keys(raw)) {
      const path = /^[\w/-]+$/.test(key)
        ? (prefix ? prefix + '.' + key : key)
        : prefix + '[' + JSON.stringify(key) + ']';
      if (!Object.hasOwn(parsed, key)) {
        warnings.push(`未识别字段 ${path}，已忽略。`);
      } else if (path === 'theme.smoothScroll' && raw[key] !== parsed[key]) {
        warnings.push('theme.smoothScroll 使用了旧版滚动模式，已改用 native。');
      } else if (path !== 'posts.codePalettes.light.custom' && path !== 'posts.codePalettes.dark.custom') {
        // 导入的 VS Code 主题只提取配色所需的字段，其余元数据不属于站点配置。
        visit(raw[key], parsed[key], path);
      }
    }
  }
  visit(input, config, '');
  return warnings;
}
