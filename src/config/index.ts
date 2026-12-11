import { rawSiteConfig } from './site.config';
import { siteConfigSchema } from './schema';

export type {
  SiteConfig,
  NavMenuItem,
  LeftbarMenuItem,
  SocialLink,
  LayoutMode,
  ColorMode,
} from './schema';

export { siteConfigSchema } from './schema';

export const siteConfig = siteConfigSchema.parse(rawSiteConfig);

export default siteConfig;
