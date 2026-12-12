/** 无法复核公开状态时禁止缓存错误页，保留真正的撤稿、设密和未知地址的 404。 */
import type { MiddlewareHandler } from 'astro';

export class WordPressUnavailable extends Error {}

export const onRequest: MiddlewareHandler = async (_, next) => {
  try {
    return await next();
  } catch (error) {
    if (!(error instanceof WordPressUnavailable)) throw error;
    console.warn(error.message);
    return new Response('暂时无法读取内容，请稍后重试。', {
      status: 503,
      headers: { 'Cache-Control': 'no-store', 'Retry-After': '5' },
    });
  }
};
