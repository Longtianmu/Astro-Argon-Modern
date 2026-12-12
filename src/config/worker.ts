/** 仅供 Worker 使用。构建配置和浏览器脚本不读取运行时凭据。 */
import { env } from 'cloudflare:workers';

import { parseHttpUrl } from '@/utils/url';
import siteConfig from './index';

function configuredOrigin() {
  const url = parseHttpUrl(env.WP_ORIGIN);
  if (!url || url.href !== url.origin + '/' || url.username || url.password) {
    throw new Error('请配置 WP_ORIGIN，填写 WordPress 源站地址（仅协议、域名及可选端口）。');
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(import.meta.env.DEV && local)) {
    throw new Error('WP_ORIGIN 必须使用 HTTPS。');
  }
  return url;
}

export const origin = configuredOrigin();
export const cacheTtl = Number(env.WP_CACHE_TTL ?? siteConfig.wordpress.cacheTtl);
export const vpc = env.WP_VPC;

export const access = env.CF_ACCESS_CLIENT_ID && env.CF_ACCESS_CLIENT_SECRET
  ? { id: env.CF_ACCESS_CLIENT_ID, secret: env.CF_ACCESS_CLIENT_SECRET }
  : undefined;

export const restAuth = env.WP_USERNAME && env.WP_APP_PASSWORD
  ? { username: env.WP_USERNAME, password: env.WP_APP_PASSWORD }
  : undefined;

// 公开站点默认直连。私有源站的媒体可以单独签名，REST 应用密码仅用于文章和页面接口。
export const mediaSecret = siteConfig.wordpress.media === 'direct'
  ? undefined
  : env.WP_MEDIA_SECRET || access?.secret;

if (!mediaSecret && (siteConfig.wordpress.media === 'proxy' ||
    (siteConfig.wordpress.media === 'auto' && vpc))) {
  throw new Error('使用 WordPress 媒体代理需要配置 WP_MEDIA_SECRET 或 Cloudflare Access 服务凭据。');
}
