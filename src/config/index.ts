/** 站点配置统一入口，在导入阶段完成 Schema 校验。 */
import { siteConfigSchema } from './schema.ts';
import { rawSiteConfig } from './site.config.ts';

export type { NavMenuItem, SiteConfig } from './schema.ts';
export { siteConfigSchema };

export const siteConfig = siteConfigSchema.parse(rawSiteConfig);

export default siteConfig;
