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

/**
 * 经过 Zod 校验与默认值补全后的站点配置实例。
 */
export const siteConfig = siteConfigSchema.parse(rawSiteConfig);

export default siteConfig;
