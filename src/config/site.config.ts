/** Node 入口负责补齐默认值和校验配置。Vite 将结果直接交给页面和 Worker。 */
import input from '#argon/site-input';
import { siteFileSchema } from './schema.ts';
import { siteConfigWarnings, withSiteDefaults } from './site-settings.ts';

export const siteConfig = siteFileSchema.parse(withSiteDefaults(input));
if (process.env.ARGON_CONFIG_REPORTED !== '1') {
  const warnings = siteConfigWarnings(input, siteConfig);
  if (warnings.length) console.warn('[配置警告] site.settings.json\n- ' + warnings.join('\n- '));
}

export const siteTimeZone = siteConfig.site.timeZone;
export const siteLanguage = siteConfig.site.lang;
