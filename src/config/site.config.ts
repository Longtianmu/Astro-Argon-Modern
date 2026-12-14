/** Node 入口负责补齐默认值、迁移旧字段和校验。Vite 将结果直接交给页面和 Worker。 */
import input from '#argon/site-input';
import { siteConfigSchema } from './schema.ts';

export const siteConfig = siteConfigSchema.parse(input);
export const siteTimeZone = siteConfig.site.timeZone;
export const siteLanguage = siteConfig.site.lang;
