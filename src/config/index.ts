/** 站点配置统一入口。消费配置时不加载校验器或完整的主题目录。 */
export type { NavMenuItem, SiteConfig } from './schema.ts';
export { siteConfig, siteConfig as default } from '#argon/site-config';
