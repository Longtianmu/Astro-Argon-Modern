/** 仅缓存公开内容的派生索引。独立的 Cache Storage 空间与站点 HTTP 缓存隔离。 */
import siteConfig from '@/config';
import { siteTimeZone } from '@/config/site.config';
import { cacheTtl as ttl, origin } from '@/config/worker';
import { mediaProxy } from './proxy';

type IndexName = 'metadata' | 'search';
const enabled = Number.isSafeInteger(ttl) && ttl > 0 && typeof caches !== 'undefined';

function cacheKey(name: IndexName) {
  const key = new URL('/__argon/wordpress/v2/' + name, siteConfig.site.url);
  key.searchParams.set('source', origin.origin);
  key.searchParams.set('zone', siteTimeZone);
  if (name === 'metadata') {
    key.searchParams.set('media', mediaProxy.revision);
    key.searchParams.set('navigation', siteConfig.wordpress.navigation);
  }
  return key.href;
}

export async function readIndex<T>(name: IndexName): Promise<T | undefined> {
  if (!enabled) return;
  try {
    const cache = await caches.open('argon-wordpress');
    const response = await cache.match(cacheKey(name));
    if (!response) return;
    return JSON.parse(await response.text(), (key, value) => {
      if ((key === 'publishedAt' || key === 'updatedAt') && typeof value === 'string') return new Date(value);
      return value;
    });
  } catch (error) {
    console.warn('读取 WordPress 索引缓存失败', error);
  }
}

export async function writeIndex(name: IndexName, value: unknown) {
  if (!enabled) return;
  try {
    const cache = await caches.open('argon-wordpress');
    await cache.put(cacheKey(name), Response.json(value, {
      headers: { 'Cache-Control': 'max-age=' + ttl },
    }));
  } catch (error) {
    console.warn('写入 WordPress 索引缓存失败', error);
  }
}
