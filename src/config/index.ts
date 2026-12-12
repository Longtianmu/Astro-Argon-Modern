/**
 * 站点配置统一导出入口，负责执行 Schema 校验并对外提供类型安全的配置实例。
 */

import { siteConfigSchema } from './schema.ts';
import { rawSiteConfig } from './site.config.ts';

export type {
  ColorMode,
  LayoutMode,
  LeftbarMenuItem,
  MenuLeafItem,
  NavMenuItem,
  SiteConfig,
  SiteConfigInput,
  SocialLink,
} from './schema.ts';

export { siteConfigSchema } from './schema.ts';

export const siteConfig = siteConfigSchema.parse({
  ...rawSiteConfig,
  contentSource: process.env.CONTENT_SOURCE ?? rawSiteConfig.contentSource,
});

export default siteConfig;
