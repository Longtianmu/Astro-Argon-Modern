/** Node 入口负责补齐默认值和校验配置。Vite 将结果直接交给页面和 Worker。 */
import input from '#argon/site-input';
import { siteConfigSchema } from './schema.ts';
import { migrateSiteSettings, withSiteDefaults } from './site-settings.ts';

export const siteConfig = siteConfigSchema.parse(withSiteDefaults(migrateSiteSettings(input)));
export const siteTimeZone = siteConfig.site.timeZone;
export const siteLanguage = siteConfig.site.lang;
