/** 配置服务的校验与响应数据，不读取磁盘或启动 HTTP 服务。 */
import { z } from 'astro/zod';
import { siteConfigSchema } from '../../src/config/schema.ts';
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

// 仅保留通过 Schema 校验的字段，遇到未知字段时直接报错。
export function validateConfig(input) {
  const result = siteConfigSchema.safeParse(input);
  if (!result.success) {
    const issue = result.error.issues[0];
    const path = issue.path.join('.');
    if (issue.code === 'unrecognized_keys') return { path, error: '配置中有无法识别的字段。' };
    if (issue.code === 'custom') return { path, error: issue.message };
    if (path === 'site.url') return { path, error: '请填写 HTTP 或 HTTPS 站点地址。' };
    return { path, error: '请检查 ' + path + ' 的格式或取值范围。' };
  }

  return { config: result.data };
}

export function editorPayload(config, { CONTENT_SOURCE, WP_CACHE_TTL }) {
  const source = contentSourceOverride.safeParse(CONTENT_SOURCE);
  const overrides = { source: source.success ? source.data : 'invalid', cacheTtl: Boolean(WP_CACHE_TTL) };
  return {
    apiVersion: 1, config, overrides, placeholders, readingOptions, codeThemeOptions, gradients,
    colorModes, layoutOptions, postListOptions, shadowOptions, numberLimits, articleIdPattern: articleIdPattern.source,
  };
}
