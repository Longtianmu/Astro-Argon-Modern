/** 仅供服务端生成订阅、分享和站点地图地址。客户端路径工具不依赖整份站点配置。 */
import siteConfig from '@/config';
import { routeHref } from '@/utils/url';

export function absoluteUrl(path: string) {
  return new URL(routeHref(path), import.meta.env.SITE ?? siteConfig.site.url);
}

/** 静态页按目录输出，Worker 详情页使用不带尾斜杠的路由。 */
export function pageUrl(path: string) {
  const url = absoluteUrl(path);
  if (!import.meta.env.WORDPRESS && !url.pathname.endsWith('/')) url.pathname += '/';
  return url.href;
}
