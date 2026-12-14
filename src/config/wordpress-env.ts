/** 部署脚本和 Worker 共用的 WordPress 连接配置。 */
import { parseHttpUrl } from '../utils/url.ts';
import type { SiteConfig } from './schema.ts';

export interface WordPressEnv {
  WP_ORIGIN?: string;
  /** 部署脚本生成，区分本次配置与 Cloudflare 保留的旧机密。 */
  WP_ACTIVE_SECRETS?: string;
  WP_CACHE_TTL?: string;
  WP_PUBLIC_WINDOW?: string;
  WP_MEDIA_SECRET?: string;
  VPC_SERVICE?: Pick<typeof globalThis, 'fetch'>;
  WP_VPC?: Pick<typeof globalThis, 'fetch'>;
  WP_USER?: string;
  WP_USERNAME?: string;
  WP_APP_PASSWORD?: string;
  WP_PASSWORD?: string;
  CF_ACCESS_CLIENT_ID?: string;
  CF_ACCESS_CLIENT_SECRET?: string;
}

export class WordPressConfigError extends Error {}

type Options = Pick<SiteConfig['wordpress'], 'cacheTtl' | 'media'> & {
  development?: boolean;
  binding?: 'VPC_SERVICE' | 'WP_VPC';
};
type TextBinding = keyof Omit<WordPressEnv, 'VPC_SERVICE' | 'WP_VPC'>;

export function parseWordPressOrigin(value?: string) {
  const origin = parseHttpUrl(value);
  if (!origin || origin.href !== origin.origin + '/' || origin.username || origin.password) {
    throw new WordPressConfigError('请配置 WP_ORIGIN，填写 WordPress 源站地址（仅协议、域名及可选端口）。');
  }
  return origin;
}

export function readWordPressEnv(env: WordPressEnv, { cacheTtl: defaultTtl, media, development = false, binding }: Options) {
  const origin = parseWordPressOrigin(env.WP_ORIGIN);
  if (env.VPC_SERVICE && env.WP_VPC) throw new WordPressConfigError('VPC_SERVICE 和 WP_VPC 只能配置一个。');
  const vpc = env.VPC_SERVICE ?? env.WP_VPC;
  if (vpc !== undefined && typeof vpc?.fetch !== 'function') {
    throw new WordPressConfigError('VPC_SERVICE 或 WP_VPC 必须是支持 fetch 的 Worker 绑定。');
  }
  // VPC Service 固定连接目标和端口，URL 的主机名用于 WordPress 虚拟主机。
  // 构建时检查生成配置，运行时缺少真实绑定则禁止通过普通 fetch 请求 HTTP。
  const viaService = binding === 'VPC_SERVICE' || Boolean(env.VPC_SERVICE);
  const viaVpc = Boolean(binding || vpc);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
  if (origin.protocol !== 'https:' && !(development && local) && !viaService) {
    throw new WordPressConfigError('WP_ORIGIN 必须使用 HTTPS。HTTP 私网回源需要 VPC_SERVICE 绑定。');
  }

  const cacheTtl = env.WP_CACHE_TTL ? Number(env.WP_CACHE_TTL) : defaultTtl;
  if (!Number.isSafeInteger(cacheTtl) || cacheTtl < 0) {
    throw new WordPressConfigError('WP_CACHE_TTL 请填写非负整数，单位为秒。');
  }
  // 只有明确允许短暂缓存公开正文时，才跳过逐请求的公开状态校验。
  const publicWindow = Number(env.WP_PUBLIC_WINDOW || 0);
  if (!Number.isSafeInteger(publicWindow) || publicWindow < 0) {
    throw new WordPressConfigError('WP_PUBLIC_WINDOW 请填写非负整数，单位为秒。');
  }

  // 手工配置的 Worker 绑定可能是 JSON。只检查实际使用的值，错误中仅报告键名。
  function readText(key: TextBinding) {
    const value = env[key];
    if (value !== undefined && typeof value !== 'string') {
      throw new WordPressConfigError(`${key} 必须是字符串。`);
    }
    return value;
  }
  // Wrangler 会保留旧版本的 Secrets，部署脚本通过该清单标记本次实际启用的凭据。
  const active = readText('WP_ACTIVE_SECRETS')?.split(',');
  function secret(key: TextBinding) {
    if (active && !active.includes(key)) return;
    return readText(key);
  }
  const id = secret('CF_ACCESS_CLIENT_ID')?.trim();
  const clientSecret = secret('CF_ACCESS_CLIENT_SECRET')?.trim();
  const user = secret('WP_USER')?.trim();
  const username = user ?? secret('WP_USERNAME')?.trim();
  // 仅显式使用 WP_USER 时接受短名，避免给旧配置自动配上环境中的其他密码。
  const password = (secret('WP_APP_PASSWORD') ?? (user ? secret('WP_PASSWORD') : undefined))?.trim();

  const access = id && clientSecret ? { id, secret: clientSecret } : undefined;
  const restAuth = username && password ? { username, password } : undefined;

  // 私网源站的媒体必须走代理；公网源站仅在配置了签名密钥时自动启用代理。
  const mediaSecret = media === 'direct' ? undefined : secret('WP_MEDIA_SECRET') || access?.secret;
  if (!mediaSecret && (media === 'proxy' || (media === 'auto' && viaVpc))) {
    throw new WordPressConfigError('使用 WordPress 媒体代理需要配置 WP_MEDIA_SECRET 或 Cloudflare Access 服务凭据。');
  }

  return { origin, vpc, cacheTtl, publicWindow, access, restAuth, mediaSecret };
}
