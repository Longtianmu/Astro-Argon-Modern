/** 无法确认公开状态时返回 503 并禁止缓存，避免误缓存；真正的撤稿、加密或不存在路径仍返回 404。 */
import type { MiddlewareHandler } from 'astro';
import { t } from '../../utils/i18n.ts';
import { routeHref, withoutBase } from '../../utils/url.ts';
import { ContentUnavailable } from '../errors.ts';
import type { ContentRoutes } from '../types';
import { isAssetPath, legacyRequest } from './links.ts';

export { ContentUnavailable as WordPressUnavailable };

declare global {
  namespace App {
    interface Locals {
      /** 未命中的文章与页面共用本次请求的目录，即使缓存关闭也不重复回源。 */
      unmatchedRoutes?: ContentRoutes;
    }
  }
}

export const onRequest: MiddlewareHandler = async ({ url, request, routePattern, locals }, next) => {
  try {
    if (!request || !['GET', 'HEAD'].includes(request.method) || routePattern === '/404') return await next();
    // 静态资源和媒体代理有独立入口，缺失的文件不必再查页面目录。
    const local = new URL(url);
    local.pathname = withoutBase(url.pathname);
    if (routePattern === '/[...page]' && isAssetPath(local.pathname)) return new Response(null, { status: 404 });
    // 首页普通查询链接优先匹配，其他路径优先使用现有路由，避免别名覆盖新页面。
    const home = local.pathname === '/';
    if (home && !url.search) return await next();
    const response = home ? undefined : await next();
    if (response && response.status !== 404) return response;
    const location = await legacyRequest(local, async () => locals.unmatchedRoutes ?? (await import('./index')).loadIndex());
    if (location === null) return new Response(null, { status: 404 });
    if (location) return new Response(null, { status: 302, headers: { Location: routeHref(location), 'Cache-Control': 'no-store' } });
    return response ?? await next();
  } catch (error) {
    if (!(error instanceof ContentUnavailable)) throw error;
    console.warn(error.message);
    return new Response(t('暂时无法读取内容，请稍后重试。'), {
      status: 503,
      headers: { 'Cache-Control': 'no-store', 'Retry-After': '5' },
    });
  }
};
