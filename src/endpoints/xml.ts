/** XML 响应构造、XML 1.0 非法字符过滤与页面 canonical 地址拼接。 */
import siteConfig from '@/config';

/** 与页面的 canonical 一致。静态站按目录输出，Worker 使用不带尾斜杠的站内路由。 */
export function pageUrl(href: string) {
  const url = new URL(href, siteConfig.site.url);
  if (!import.meta.env.WORDPRESS && !url.pathname.endsWith('/')) url.pathname += '/';
  return url.href;
}

/** XML 1.0 不接受部分控制字符或孤立的 UTF-16 代理项，即使写成字符引用也不合法。 */
export function xml(value: string) {
  return value.replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

export function xmlResponse(type: string, body: string) {
  const headers = new Headers({ 'Content-Type': type + '; charset=utf-8' });
  if (import.meta.env.WORDPRESS) headers.set('Cache-Control', 'no-store');
  return new Response('<?xml version="1.0" encoding="UTF-8"?>\n' + body + '\n', { headers });
}
