/** 仅在 Worker 内缓存公开数据，与浏览器和站点的 HTTP 缓存头相互独立。 */
import siteConfig from '@/config';
import { cacheTtl, origin, publicWindow } from '@/config/worker';
import { mediaProxy } from './proxy';
import { absoluteUrl } from '@/server/site-url';

type CacheKey = 'metadata' | 'search' | `texts/${string}` | `body/${string}`;
const enabled = cacheTtl > 0 && typeof caches !== 'undefined';
export const reuseBodies = enabled && publicWindow > 0;
export const indexTtl = reuseBodies ? Math.min(cacheTtl, publicWindow) : cacheTtl;

function cacheKey(name: CacheKey) {
  const key = absoluteUrl('/__argon/wordpress/v12/' + name);
  key.searchParams.set('source', origin.origin);
  key.searchParams.set('zone', siteConfig.site.timeZone);
  // 空标题和短代码的缺省文案已写入目录或检索文本，切换语言后需重新提取。
  if (!name.startsWith('body/')) key.searchParams.set('lang', siteConfig.site.lang);
  const { han, words, lines } = siteConfig.posts.readingSpeed;
  key.searchParams.set('reading', [han, words, lines, siteConfig.posts.argonCounting].join('-'));
  key.searchParams.set('ttl', String(indexTtl));
  key.searchParams.set('mode', reuseBodies ? 'window' : 'strict');
  if (name === 'search' || name.startsWith('texts/')) {
    // 行内代码分词与引用截断已更新，只刷新提取出的文本和统计。
    key.searchParams.set('metrics', '2');
    key.searchParams.set('excerpt', siteConfig.posts.excerptLength + '-' + siteConfig.posts.excerptShortcodes);
  }
  if (name.startsWith('body/') && name.includes('/page/')) {
    key.searchParams.set('cover', String(siteConfig.pages.showCover));
  }
  if (name === 'metadata') {
    key.searchParams.set('media', mediaProxy.revision);
    key.searchParams.set('homepage', siteConfig.wordpress.homepage);
    key.searchParams.set('navigation', siteConfig.wordpress.navigation);
  }
  return key.href;
}

export async function readCache<T>(name: CacheKey, expiresAt = Infinity): Promise<T | undefined> {
  if (!enabled || Date.now() >= expiresAt) return;
  try {
    const cache = await caches.open('argon-wordpress');
    const response = await cache.match(cacheKey(name));
    if (!response) return;
    const data = JSON.parse(await response.text(), (key, value) => {
      if ((key === 'publishedAt' || key === 'updatedAt') && typeof value === 'string') return new Date(value);
      return value;
    });
    if (Date.now() < expiresAt) return data;
  } catch (error) {
    console.warn('读取 WordPress 缓存失败', error);
  }
}

/** 正文、检索文本和辅助接口重试共用首次校验的截止时间，命中缓存不续期。 */
export async function writeCache(name: CacheKey, value: unknown, expiresAt?: number) {
  if (!enabled) return;
  try {
    const cache = await caches.open('argon-wordpress');
    // HTTP 有效期只支持整数秒，读取时另查绝对时限，避免 1 秒配置始终无法命中。
    const maxAge = expiresAt === undefined ? indexTtl : Math.ceil((expiresAt - Date.now()) / 1000);
    if (maxAge < 1) return;
    await cache.put(cacheKey(name), Response.json(value, {
      headers: { 'Cache-Control': 'max-age=' + Math.min(indexTtl, maxAge) },
    }));
  } catch (error) {
    console.warn('写入 WordPress 缓存失败', error);
  }
}

/** 公开状态或文章地址改变后，下一次访问重新生成路由、归档和导航。 */
export async function invalidateMetadata() {
  if (!enabled) return;
  try {
    const cache = await caches.open('argon-wordpress');
    await cache.delete(cacheKey('metadata'));
  } catch (error) {
    console.warn('清除 WordPress 元数据缓存失败', error);
  }
}
