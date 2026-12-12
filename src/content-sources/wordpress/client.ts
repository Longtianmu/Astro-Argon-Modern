/** 只在 Worker 内访问配置的源站。媒体请求不携带 WordPress 应用密码。 */
import { Buffer } from 'node:buffer';
import { env } from 'cloudflare:workers';

if (!env.WP_ORIGIN) throw new Error('请配置 WP_ORIGIN，填写 WordPress 源站地址。');
export const origin = new URL(env.WP_ORIGIN);

export function fetchOrigin(url: URL, headers = new Headers()) {
  if (env.CF_ACCESS_CLIENT_ID && env.CF_ACCESS_CLIENT_SECRET) {
    headers.set('CF-Access-Client-Id', env.CF_ACCESS_CLIENT_ID);
    headers.set('CF-Access-Client-Secret', env.CF_ACCESS_CLIENT_SECRET);
  }
  const init = { headers, redirect: 'manual' as const, signal: AbortSignal.timeout(10000) };
  return env.WP_VPC ? env.WP_VPC.fetch(url, init) : fetch(url, init);
}

export async function requestPublished(resource: 'posts' | 'pages', params: Record<string, string>) {
  const url = new URL(`/wp-json/wp/v2/${resource}`, origin);
  url.search = new URLSearchParams({ status: 'publish', ...params }).toString();
  const headers = new Headers({ Accept: 'application/json' });
  if (env.WP_USERNAME && env.WP_APP_PASSWORD) {
    const credentials = Buffer.from(`${env.WP_USERNAME}:${env.WP_APP_PASSWORD}`, 'utf8');
    headers.set('Authorization', `Basic ${credentials.toString('base64')}`);
  }

  const response = await fetchOrigin(url, headers);
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
    throw new Error(`WordPress ${resource} 接口未返回 JSON，HTTP ${response.status}，请检查源站和 Access 配置。`);
  }
  return response;
}
