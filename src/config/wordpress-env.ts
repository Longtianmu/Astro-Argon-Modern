/** 部署脚本和 Worker 共用的 WordPress 连接配置。 */
import { parseHttpUrl } from '../utils/url.ts';
import { rawSiteConfig } from './site.config.ts';

type Variables = typeof import('cloudflare:workers').env;

export function readWordPressEnv(env: Variables, { development = false, hasVpc = Boolean(env.WP_VPC) } = {}) {
  const origin = parseHttpUrl(env.WP_ORIGIN);
  if (!origin || origin.href !== origin.origin + '/' || origin.username || origin.password) {
    throw new Error('请配置 WP_ORIGIN，填写 WordPress 源站地址（仅协议、域名及可选端口）。');
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
  if (origin.protocol !== 'https:' && !(development && local)) {
    throw new Error('WP_ORIGIN 必须使用 HTTPS。');
  }

  const settings = rawSiteConfig.wordpress;
  const cacheTtl = env.WP_CACHE_TTL ? Number(env.WP_CACHE_TTL) : settings.cacheTtl;
  if (!Number.isSafeInteger(cacheTtl) || cacheTtl < 0) {
    throw new Error('WP_CACHE_TTL 请填写非负整数，单位为秒。');
  }
  // 只有明确允许短暂缓存公开正文时，才跳过逐请求的公开状态校验。
  const publicWindow = Number(env.WP_PUBLIC_WINDOW || 0);
  if (!Number.isSafeInteger(publicWindow) || publicWindow < 0) {
    throw new Error('WP_PUBLIC_WINDOW 请填写非负整数，单位为秒。');
  }

  // Wrangler 会保留旧版本的 Secrets，部署脚本通过该清单标记本次实际启用的凭据。
  const active = env.WP_ACTIVE_SECRETS?.split(',');
  function secret(key: keyof Omit<Variables, 'WP_VPC'>) {
    if (active && !active.includes(key)) return;
    return env[key];
  }
  const id = secret('CF_ACCESS_CLIENT_ID')?.trim();
  const clientSecret = secret('CF_ACCESS_CLIENT_SECRET')?.trim();
  const username = secret('WP_USERNAME')?.trim();
  const password = secret('WP_APP_PASSWORD')?.trim();

  const access = id && clientSecret ? { id, secret: clientSecret } : undefined;
  const restAuth = username && password ? { username, password } : undefined;

  // 私网源站的媒体必须走代理；公网源站仅在配置了签名密钥时自动启用代理。
  const mediaSecret = settings.media === 'direct' ? undefined : secret('WP_MEDIA_SECRET') || access?.secret;
  if (!mediaSecret && (settings.media === 'proxy' || (settings.media === 'auto' && hasVpc))) {
    throw new Error('使用 WordPress 媒体代理需要配置 WP_MEDIA_SECRET 或 Cloudflare Access 服务凭据。');
  }

  return { origin, cacheTtl, publicWindow, access, restAuth, mediaSecret };
}
