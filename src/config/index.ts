/**
 * 站点配置统一导出入口，负责执行 Schema 校验并对外提供类型安全的配置实例。
 */

import { siteConfigSchema } from './schema';
import { rawSiteConfig } from './site.config';

export type {
  ColorMode,
  LayoutMode,
  LeftbarMenuItem,
  NavMenuItem,
  SiteConfig,
  SocialLink,
} from './schema';

export { siteConfigSchema } from './schema';

/**
 * 经过 Zod 校验与默认值补全后的站点配置实例。
 */
export const siteConfig = siteConfigSchema.parse(rawSiteConfig);

export default siteConfig;
