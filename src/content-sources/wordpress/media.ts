/** 以文章原始链接解析相对路径，上传图片改用本站的同源路由。 */
import type { Element } from 'hast';

import siteConfig from '@/config';

const publicHost = new URL(siteConfig.site.url).hostname;

export function isUploadedImage(path: string): boolean {
  return path.startsWith('/wp-content/uploads/') && /\.(?:avif|gif|jpe?g|png|svg|webp|ico)$/i.test(path);
}

export function isLocal(url: URL, base: URL): boolean {
  return url.hostname === base.hostname || url.hostname === publicHost;
}

export function publicUrl(url: URL, base: URL): string {
  return isLocal(url, base) && isUploadedImage(url.pathname) ? url.pathname : url.href;
}

export function mediaUrl(src: string, base: URL): string | undefined {
  const url = URL.parse(src, base);
  if (url && ['https:', 'http:'].includes(url.protocol)) return publicUrl(url, base);
}

export function restoreImage({ tagName, properties }: Element, base: URL) {
  const src = properties.dataOriginal || properties.dataSrc || properties.dataLazySrc || properties.src || properties.dataFullUrl;
  if (typeof src === 'string') {
    properties.src = mediaUrl(src, base);
    if (tagName === 'img') properties.loading = 'lazy';
  }

  const srcset = properties.dataSrcset ?? properties.dataLazySrcset ?? properties.srcSet;
  if (typeof srcset === 'string') {
    properties.srcSet = srcset.split(/,\s*/).map((candidate) => {
      const [url, descriptor] = candidate.trim().split(/\s+/);
      const resolved = mediaUrl(url, base);
      return resolved && [resolved, descriptor].filter(Boolean).join(' ');
    }).filter(Boolean).join(', ');
  }
}
