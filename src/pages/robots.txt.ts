/** robots.txt 输出路由：声明站点地图绝对地址。 */
import type { APIRoute } from 'astro';
import siteConfig from '@/config';

export const GET: APIRoute = () => new Response(
  'Sitemap: ' + new URL('/sitemap.xml', siteConfig.site.url).href + '\n',
  { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
);
