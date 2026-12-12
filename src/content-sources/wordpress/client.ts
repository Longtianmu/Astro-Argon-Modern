/** 只在 Worker 内访问配置的源站。媒体请求不携带 WordPress 应用密码。 */
import { Buffer } from 'node:buffer';
import { access, origin, restAuth, vpc } from '@/config/worker';
import { WordPressUnavailable } from './unavailable';

export function fetchOrigin(url: URL, headers = new Headers()) {
  if (url.origin !== origin.origin || url.username || url.password) {
    throw new Error('WordPress 请求地址与配置的源站不一致。');
  }
  if (access) {
    headers.set('CF-Access-Client-Id', access.id);
    headers.set('CF-Access-Client-Secret', access.secret);
  }
  const init = { headers, redirect: 'manual' as const, signal: AbortSignal.timeout(10000) };
  return vpc ? vpc.fetch(url, init) : fetch(url, init);
}

export async function requestPublished<T>(resource: 'posts' | 'pages', params: Record<string, string>) {
  const url = new URL(`/wp-json/wp/v2/${resource}`, origin);
  url.search = new URLSearchParams({ ...params, status: 'publish' }).toString();
  const headers = new Headers({ Accept: 'application/json' });
  if (restAuth) {
    const credentials = Buffer.from(`${restAuth.username}:${restAuth.password}`, 'utf8');
    headers.set('Authorization', `Basic ${credentials.toString('base64')}`);
  }

  const response = await fetchOrigin(url, headers).catch(() => {
    throw new WordPressUnavailable(`WordPress ${resource} 接口连接失败。`);
  });
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
    throw new WordPressUnavailable(`WordPress ${resource} 接口未返回 JSON，HTTP ${response.status}，请检查源站和 Access 配置。`);
  }
  const items = await response.json().catch(() => null);
  if (!Array.isArray(items)) throw new WordPressUnavailable(`WordPress ${resource} 接口未返回有效列表。`);
  return { items: items as T[], headers: response.headers };
}
