/** Node 选择站点文件，Vite 将同一份 JSON 直接打包，不引入文件系统依赖。 */
import settings from './site-input.ts';

export const rawSiteConfig = settings;

// Vite 构建时内联时区，避免浏览器的时间短代码打包整份设置。Node 直接读取 JSON。
export const siteTimeZone = import.meta.env?.SITE_TIME_ZONE ?? settings.site.timeZone;
