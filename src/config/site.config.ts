/** 由 Node 端选择配置文件，Vite 直接打包同一份 JSON，不在客户端引入文件系统依赖。 */
import settings from './site-input.ts';

export const rawSiteConfig = settings;

// 构建时由 Vite 内联时区，避免浏览器的时间短代码打包整份站点配置；Node 端直接读取 JSON。
export const siteTimeZone = import.meta.env?.SITE_TIME_ZONE ?? settings.site.timeZone;
