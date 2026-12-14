/** robots.txt 输出路由：声明站点地图绝对地址。 */
import type { APIRoute } from 'astro';
import { absoluteUrl } from '@/server/site-url';

export const GET: APIRoute = () => new Response(
  'Sitemap: ' + absoluteUrl('/sitemap.xml').href + '\n',
  { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
);
