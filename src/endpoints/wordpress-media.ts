/** 在 Worker 中流式转发源站媒体，仅透传 Range 和缓存协商头，下载文件不允许作为本站页面执行。 */
import type { APIRoute } from 'astro';

import { fetchMedia, mediaTarget } from '@/content-sources/wordpress/proxy';

export const GET: APIRoute = async ({ params, request, url }) => {
  const target = mediaTarget(url, `${params.expires}.${params.signature}`);
  if (!target) return new Response(null, { status: 404 });

  const upstream = new Headers();
  for (const name of ['Range', 'If-Range', 'If-None-Match', 'If-Modified-Since']) {
    const value = request.headers.get(name);
    if (value) upstream.set(name, value);
  }
  const response = await fetchMedia(target, upstream).catch(() => null);
  if (!response) return new Response(null, { status: 502 });
  const { status } = response;
  const type = response.headers.get('Content-Type') ?? '';
  const inline = /^(image|audio|video)\//i.test(type);
  const download = /^application\/(?:octet-stream|pdf|zip|gzip|x-(?:zip-compressed|7z-compressed|rar-compressed|tar)|vnd\.[\w.+-]+|msword)(?:;|$)/i.test(type);
  if (status !== 304 && status !== 416 && (!response.ok || (!inline && !download))) {
    await response.body?.cancel();
    return new Response(null, { status: status === 404 || status === 410 ? status : 502 });
  }

  const headers = new Headers({
    'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'",
    'X-Content-Type-Options': 'nosniff',
  });
  if (status !== 416) {
    const policy = response.headers.get('Cache-Control') ?? '';
    const maxAge = Number(/(?:^|,)\s*max-age=(\d+)/i.exec(policy)?.[1] ?? 3600);
    headers.set('Cache-Control', /no-store|private|no-cache/i.test(policy)
      ? policy
      : 'public, max-age=' + Math.min(maxAge, 3600));
    if (type) headers.set('Content-Type', type);
    if (download) headers.set('Content-Disposition', 'attachment');
  }
  for (const name of ['Accept-Ranges', 'Content-Range', 'ETag', 'Last-Modified']) {
    const value = response.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new Response(status === 416 ? null : response.body, { status, headers });
};
