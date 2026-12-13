/** RSS 2.0 订阅输出路由（/rss.xml）。 */
import type { APIRoute } from 'astro';
import { feedResponse } from '@/endpoints/feed';

export const GET: APIRoute = () => feedResponse('rss');
