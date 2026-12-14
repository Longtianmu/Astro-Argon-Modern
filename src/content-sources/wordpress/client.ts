/** 仅在 Worker 内请求配置的源站；媒体请求不附带 WordPress 应用密码。 */
import { Buffer } from 'node:buffer';

import { ContentUnavailable } from '../errors';
import { getRuntime } from './runtime';

/** WordPress REST 列表和批量查询共用每页上限。 */
export const pageSize = 100;

export function fetchOrigin(url: URL, headers = new Headers()) {
  const { access, origin, vpc } = getRuntime();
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

// 普通固定链接的站点通过 rest_route 提供 API，复用当前 Worker 实例已验证的入口。
let useQueryRoute = false;

export async function requestPublished<T>(
  resource: 'posts' | 'pages' | 'categories' | 'tags',
  params: Record<string, string>,
) {
  const { origin, restAuth } = getRuntime();
  const headers = new Headers({ Accept: 'application/json' });
  if (restAuth) {
    const credentials = Buffer.from(`${restAuth.username}:${restAuth.password}`, 'utf8');
    headers.set('Authorization', `Basic ${credentials.toString('base64')}`);
  }

  async function request(queryRoute: boolean) {
    const route = `/wp/v2/${resource}`;
    const url = new URL(queryRoute ? '/' : '/wp-json' + route, origin);
    url.search = new URLSearchParams(params).toString();
    if (resource === 'posts' || resource === 'pages') url.searchParams.set('status', 'publish');
    if (queryRoute) url.searchParams.set('rest_route', route);
    try {
      return await fetchOrigin(url, headers);
    } catch {
      throw new ContentUnavailable(`WordPress ${resource} 接口连接失败。`);
    }
  }

  let queryRoute = useQueryRoute;
  let response = await request(queryRoute);
  if (response.status === 404 || (response.ok && response.headers.get('content-type')?.includes('text/html'))) {
    await response.body?.cancel();
    queryRoute = !queryRoute;
    response = await request(queryRoute);
  }
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
    throw new ContentUnavailable(`WordPress ${resource} 接口未返回 JSON，HTTP ${response.status}，请检查源站和 Access 配置。`);
  }
  const items = await response.json().catch(() => null);
  if (!Array.isArray(items)) throw new ContentUnavailable(`WordPress ${resource} 接口未返回有效列表。`);
  useQueryRoute = queryRoute;
  return { items: items as T[], headers: response.headers };
}
