/** 构建和本机配置服务共用。合并后仍由站点 Schema 严格校验。 */
import defaults from './site.defaults.json' with { type: 'json' };

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// 只递归合并两边共有的对象。数组整体替换，未知字段及错误类型留给校验器报错。
export function withSiteDefaults(input: unknown, base: unknown = defaults): unknown {
  if (!isObject(base) || !isObject(input)) return input;
  const result = { ...base, ...input };
  for (const key of Object.keys(input)) {
    if (Object.hasOwn(base, key)) result[key] = withSiteDefaults(input[key], base[key]);
  }
  return result;
}

/** 历史配置只在读取时迁移。表单提交仍必须使用当前支持的值。 */
export function migrateSiteSettings(input: unknown) {
  if (!isObject(input)) return input;
  const { theme, posts } = input;
  const settings = { ...input };
  if (isObject(theme) && (theme.smoothScroll === 'ease' || theme.smoothScroll === 'pulse')) {
    settings.theme = { ...theme, smoothScroll: 'native' };
  }
  if (isObject(posts) && typeof posts.argonCounting === 'boolean') {
    const current = { ...posts };
    delete current.argonCounting;
    settings.posts = current;
  }
  return settings;
}
