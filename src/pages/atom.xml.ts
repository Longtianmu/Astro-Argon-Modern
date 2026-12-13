import type { APIRoute } from 'astro';
import { feedResponse } from '@/endpoints/feed';

export const GET: APIRoute = () => feedResponse('atom');
