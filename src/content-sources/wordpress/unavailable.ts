/** 无法确认公开状态时返回 503 并禁止缓存，避免误缓存；真正的撤稿、加密或不存在路径仍返回 404。 */
import type { MiddlewareHandler } from 'astro';
import { WordPressConfigError } from '../../config/wordpress-env.ts';
import { t } from '../../utils/i18n.ts';
import { withoutBase } from '../../utils/url.ts';
import { ContentUnavailable } from '../errors.ts';
import { isAssetPath } from './links.ts';

export { ContentUnavailable as WordPressUnavailable };

export const onRequest: MiddlewareHandler = async ({ url, request, routePattern }, next) => {
  try {
    // 静态资源和媒体代理有独立入口，缺失的文件不必再查页面目录。
    if (routePattern === '/[...page]' && (request.method === 'GET' || request.method === 'HEAD') &&
        isAssetPath(withoutBase(url.pathname))) {
      return new Response(null, { status: 404 });
    }
    return await next();
  } catch (error) {
    if (!(error instanceof ContentUnavailable || error instanceof WordPressConfigError)) throw error;
    console.warn(error.message);
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    // 配置错误需站长修正，只有临时回源故障才建议客户端短时重试。
    if (error instanceof ContentUnavailable) headers.set('Retry-After', '5');
    return new Response(t('暂时无法读取内容，请稍后重试。'), { status: 503, headers });
  }
};
