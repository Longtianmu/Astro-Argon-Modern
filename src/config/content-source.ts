/** 构建与部署使用生效值。配置器只报告覆盖状态，文件值保持独立。 */
import { siteConfigSchema, type SiteConfig } from './schema.ts';

export const contentSourceOverride = siteConfigSchema.shape.contentSource.optional();

export function resolveContentSource(configured: SiteConfig['contentSource'], override?: string) {
  const source = contentSourceOverride.safeParse(override);
  if (!source.success) throw new Error('CONTENT_SOURCE 必须是 markdown 或 wordpress。');
  return source.data ?? configured;
}
