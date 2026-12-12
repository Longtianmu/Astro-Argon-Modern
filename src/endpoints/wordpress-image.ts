/** 在 WordPress 模式下将上传图片以同源路径提供给读者。 */
import type { APIRoute } from 'astro';

import { fetchOrigin, origin } from '@/content-sources/wordpress/client';
import { isUploadedImage } from '@/content-sources/wordpress/media';

export const GET: APIRoute = async ({ url }) => {
  const image = new URL(origin);
  image.pathname = url.pathname;
  if (!isUploadedImage(image.pathname)) return new Response(null, { status: 404 });
  const response = await fetchOrigin(image);
  const type = response.headers.get('content-type');
  if (!response.ok || !type?.startsWith('image/')) {
    return new Response(null, { status: response.status === 404 ? 404 : 502 });
  }
  return new Response(response.body, {
    headers: {
      'Content-Type': type,
      'Cache-Control': 'public, max-age=3600',
      'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'",
      'X-Content-Type-Options': 'nosniff',
    },
  });
};
