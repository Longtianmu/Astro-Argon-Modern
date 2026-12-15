/** 配置服务的校验与响应数据，不读取磁盘或启动 HTTP 服务。 */
import { isDeepStrictEqual } from 'node:util';
import { z } from 'astro/zod';
import { siteConfigSchema, siteFileSchema } from '../../src/config/schema.ts';
import { siteConfigWarnings, withSiteDefaults } from '../../src/config/site-settings.ts';
import { contentSourceOverride } from '../../src/config/content-source.ts';
import { articleIdPattern } from '../../src/utils/article-id.ts';
import { codeThemeOptions } from '../../src/config/code-theme-catalog.ts';
import { readingOptions } from '../../src/config/reading-options.ts';
import { placeholders } from '../../src/config/placeholders.ts';
import { gradients } from '../../src/config/gradients.ts';
import { colorModes, layoutOptions, postListOptions, shadowOptions } from '../../src/config/preferences.ts';

// 只导出表单用到的数值约束。自定义转换、联动校验仍由站点 Schema 执行。
const numberLimits = {};
function collectLimits(schema, prefix = '') {
  for (const [key, field] of Object.entries(schema.properties)) {
    const name = prefix + key;
    if (field.properties) collectLimits(field, name + '.');
    if (field.type !== 'number' && field.type !== 'integer') continue;
    const integer = field.type === 'integer';
    numberLimits[name] = {
      min: integer && field.exclusiveMinimum != null ? field.exclusiveMinimum + 1 : field.minimum,
      max: field.maximum,
      step: field.multipleOf ?? (integer ? 1 : 'any'),
    };
  }
}
collectLimits(z.toJSONSchema(siteConfigSchema, { io: 'input' }));

// 写入默认使用严格校验，只有读取旧文件时才忽略已移除的字段。
export function validateConfig(input, schema = siteConfigSchema) {
  const result = schema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue.path.join('.');
    if (issue.code === 'unrecognized_keys') return { path, error: '配置中有无法识别的字段。' };
    if (issue.code === 'custom') return { path, error: issue.message };
    if (path === 'site.url') return { path, error: '请填写 HTTP 或 HTTPS 站点地址。' };
    return { path, error: path ? '请检查 ' + path + ' 的格式或取值范围。' : '配置文件的顶层必须是 JSON 对象。' };
  }

  return { config: result.data };
}

// 旧版完整文件可能缺少后来新增的可选字段。原本就能单独通过校验时，保留完整保存方式。
export function loadConfig(input, defaults) {
  const checked = validateConfig(withSiteDefaults(input, defaults), siteFileSchema);
  if (checked.error) return checked;
  const storage = siteFileSchema.safeParse(input).success ? 'full' : 'overrides';
  return { ...checked, storage, warnings: siteConfigWarnings(input, checked.config) };
}

// 仅比较通过校验的配置。数组顺序属于配置的一部分，空数组、false、0、空字符串都可覆盖默认值。
export function configDiff(config, defaults) {
  const diff = {};
  for (const [key, value] of Object.entries(config)) {
    const original = defaults[key];
    if (isDeepStrictEqual(value, original)) continue;
    diff[key] = original && typeof original === 'object' && !Array.isArray(original)
      ? configDiff(value, original) : value;
  }
  return diff;
}

export function editorPayload(config, { CONTENT_SOURCE, WP_CACHE_TTL }, storage = 'full') {
  const source = contentSourceOverride.safeParse(CONTENT_SOURCE);
  const overrides = { source: source.success ? source.data : 'invalid', cacheTtl: Boolean(WP_CACHE_TTL) };
  return {
    apiVersion: 1, config, storage, overrides, placeholders, readingOptions, codeThemeOptions, gradients,
    colorModes, layoutOptions, postListOptions, shadowOptions, numberLimits, articleIdPattern: articleIdPattern.source,
  };
}
