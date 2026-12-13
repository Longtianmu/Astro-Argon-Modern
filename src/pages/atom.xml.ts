/** Atom 1.0 订阅输出路由（/atom.xml）。 */
import type { APIRoute } from 'astro';
import { feedResponse } from '@/endpoints/feed';

export const GET: APIRoute = () => feedResponse('atom');
