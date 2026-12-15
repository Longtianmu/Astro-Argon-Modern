/** 仅在 Worker 内缓存公开数据，与浏览器和站点的 HTTP 缓存头相互独立。 */
import siteConfig from '@/config';
import { absoluteUrl } from '@/server/site-url';
import { mediaProxy } from './proxy';
import { getRuntime } from './runtime';

type CacheKey = 'metadata' | 'search/posts' | 'search/pages' | `texts/${string}` | `body/${string}`;

function cacheKey(name: CacheKey) {
  const { origin, indexTtl, reuseBodies } = getRuntime();
  const key = absoluteUrl('/__argon/wordpress/v12/' + name);
  key.searchParams.set('source', origin.origin);
  key.searchParams.set('zone', siteConfig.site.timeZone);
  const postBody = name.startsWith('body/') && name.includes('/post/');
  // 只有独立页缓存不含本地生成的文案。
  if (!name.startsWith('body/') || postBody) key.searchParams.set('lang', siteConfig.site.lang);
  key.searchParams.set('ttl', String(indexTtl));
  key.searchParams.set('mode', reuseBodies ? 'window' : 'strict');
  if (postBody || name.startsWith('search/') || name.startsWith('texts/')) {
    const { han, words, lines } = siteConfig.posts.readingSpeed;
    // 正文槽位现在也可能包含预览。与搜索共用提取规则，并隔离旧的纯 HTML 缓存。
    key.searchParams.set('metrics', '3');
    key.searchParams.set('reading', [han, words, lines].join('-'));
    key.searchParams.set('excerpt', siteConfig.posts.excerptLength + '-' + siteConfig.posts.excerptShortcodes);
  }
  if (name.startsWith('body/') && name.includes('/page/')) {
    key.searchParams.set('cover', String(siteConfig.pages.showCover));
  }
  if (name === 'metadata') {
    // 旧目录可能给独立页分配了资源路径，只刷新目录的缓存版本。
    key.searchParams.set('routes', '2');
    key.searchParams.set('media', mediaProxy.revision);
    key.searchParams.set('homepage', siteConfig.wordpress.homepage);
    key.searchParams.set('navigation', siteConfig.wordpress.navigation);
  }
  return key.href;
}

export async function readCache<T>(name: CacheKey, expiresAt = Infinity): Promise<T | undefined> {
  if (!getRuntime().cacheEnabled || Date.now() >= expiresAt) return;
  try {
    const cache = await caches.open('argon-wordpress');
    const response = await cache.match(cacheKey(name));
    if (!response) return;
    // 只有路由目录要还原 Date，避免在大份检索文本上逐个字段运行 reviver。
    const data = name === 'metadata' ? JSON.parse(await response.text(), (key, value) => {
      if ((key === 'publishedAt' || key === 'updatedAt') && typeof value === 'string') return new Date(value);
      return value;
    }) : await response.json();
    if (Date.now() < expiresAt) return data;
  } catch (error) {
    console.warn('读取 WordPress 缓存失败', error);
  }
}

/** 正文、检索文本和辅助接口重试共用首次校验的截止时间，命中缓存不续期。 */
export async function writeCache(name: CacheKey, value: unknown, expiresAt?: number) {
  const { cacheEnabled, indexTtl } = getRuntime();
  if (!cacheEnabled) return;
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
  if (!getRuntime().cacheEnabled) return;
  try {
    const cache = await caches.open('argon-wordpress');
    await cache.delete(cacheKey('metadata'));
  } catch (error) {
    console.warn('清除 WordPress 元数据缓存失败', error);
  }
}
