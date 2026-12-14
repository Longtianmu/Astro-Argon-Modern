/** 只转交当前站点语言对应的必应图片 ID，浏览器从必应直接加载图片。 */
import type { APIRoute } from 'astro';
import siteConfig from '@/config';
import { requestBingImage } from '@/utils/bing.js';

export const GET: APIRoute = async () => {
  const id = await requestBingImage(siteConfig.site.lang);
  return Response.json({ id }, { status: id ? 200 : 502, headers: { 'Cache-Control': 'no-store' } });
};
