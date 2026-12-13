/** Markdown 模式下在构建期生成静态搜索索引，WordPress 模式下按请求动态读取。 */
import type { APIRoute } from 'astro';

import { getSearchIndex } from '@/content-sources';

export const GET: APIRoute = async () => {
  const payload = await getSearchIndex();
  return Response.json(payload, {
    headers: import.meta.env.WORDPRESS ? { 'Cache-Control': 'no-store' } : {},
  });
};
