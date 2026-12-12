/** 无法确认公开状态时返回 503 并禁止缓存，避免误缓存；真正的撤稿、加密或不存在路径仍返回 404。 */
import type { MiddlewareHandler } from 'astro';
import { ContentUnavailable } from '../errors.ts';

export { ContentUnavailable as WordPressUnavailable };

export const onRequest: MiddlewareHandler = async (_, next) => {
  try {
    return await next();
  } catch (error) {
    if (!(error instanceof ContentUnavailable)) throw error;
    console.warn(error.message);
    return new Response('暂时无法读取内容，请稍后重试。', {
      status: 503,
      headers: { 'Cache-Control': 'no-store', 'Retry-After': '5' },
    });
  }
};
