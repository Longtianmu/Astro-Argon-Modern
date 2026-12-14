/** 仅缓存并复用本轮公开目录中的文章正文，避免将缓存版本暴露给路由、模板或客户端。 */
import siteConfig from '@/config';
import type { FeaturedImage } from './media';
import type { ContentIndex, ContentRoutes } from '../types';
import { invalidateMetadata, readCache, writeCache } from './cache';
import { requestPublished } from './client';

export const pageSize = 100;
// 每篇文章最多执行一次 match 和一次 put；大列表与全文搜索的其余文章仍按每批 100 篇请求。
const maxCachedBodies = 10;
type Kind = 'post' | 'page';
export type Snapshot = { generation: string; expiresAt: number };
// 普通对象展开保留 Symbol，JSON 输出忽略它。只在适配器内识别本轮目录中的版本。
const publication = Symbol('wordpress-publication');
type Item = {
  id: string | number;
  updatedAt?: Date;
  sourceUrl?: string;
  [publication]?: { snapshot: Snapshot; kind: Kind; id: string | number; modified: number; sourceUrl?: string };
};
type Body = { id: number; link: string; modified_gmt: string; content: { protected: boolean; rendered?: string } };
export type WordPressContent = Body & {
  title: { rendered: string };
  date_gmt: string;
  excerpt?: { rendered?: string };
  _embedded?: { author?: { name?: string }[]; 'wp:featuredmedia'?: FeaturedImage[] };
};

export function bindSnapshot(index: ContentIndex & Snapshot) {
  if (!index.generation) return;
  const snapshot = { generation: index.generation, expiresAt: index.expiresAt };
  function bind(kind: Kind, item: Item) {
    const modified = item.updatedAt?.getTime();
    if (modified === undefined || !Number.isFinite(modified)) return;
    item[publication] = { snapshot, kind, id: item.id, modified, sourceUrl: item.sourceUrl };
  }
  for (const item of index.posts) bind('post', item);
  for (const item of index.pages ?? []) bind('page', item);
}

function bodySlot(kind: Kind, item: Item) {
  const binding = item[publication];
  if (!binding || binding.kind !== kind || binding.id !== item.id || binding.sourceUrl !== item.sourceUrl ||
      binding.modified !== item.updatedAt?.getTime() || Date.now() >= binding.snapshot.expiresAt) return;
  const { snapshot, modified } = binding;
  const key = `body/${snapshot.generation}/${kind}/${item.id}/${modified}` as const;
  return { key, expiresAt: snapshot.expiresAt };
}

function matchesIndex(item: Item, body: Body) {
  return item.sourceUrl === body.link && item.updatedAt?.getTime() === Date.parse(body.modified_gmt + 'Z');
}

/** 只查询未命中的公开正文，不把撤稿、设密或版本不一致的结果写入旧目录。 */
export async function loadBodies(posts: Item[]) {
  const slots = posts.slice(0, maxCachedBodies).map((post) => bodySlot('post', post));
  const hits = await Promise.all(slots.map((slot) => slot && readCache<string>(slot.key, slot.expiresAt)));
  const bodies = new Map<string, string>();
  for (const [i, hit] of hits.entries()) {
    if (hit !== undefined) bodies.set(String(posts[i].id), hit);
  }
  const missing = posts.filter((post) => !bodies.has(String(post.id)));

  async function fetchBatch(batch: Item[]) {
    const requested = new Map(batch.map((post) => [String(post.id), post]));
    const { items } = await requestPublished<Body>('posts', {
      include: [...requested.keys()].join(','),
      per_page: String(requested.size),
      _fields: 'id,link,modified_gmt,content',
    });
    const writes: Promise<void>[] = [];
    for (const body of items) {
      const { content } = body;
      const key = String(body.id);
      const item = requested.get(key);
      if (!item || content.protected !== false || typeof content.rendered !== 'string') continue;
      if (!matchesIndex(item, body)) continue;
      bodies.set(key, content.rendered);
      const slot = bodySlot('post', item);
      if (slot && slots.some((candidate) => candidate?.key === slot.key)) {
        writes.push(writeCache(slot.key, content.rendered, slot.expiresAt));
      }
    }
    await Promise.all(writes);
  }

  for (let start = 0; start < missing.length; start += pageSize) {
    await fetchBatch(missing.slice(start, start + pageSize));
  }
  // 等待缺项时可能已超过截止时间，只重新校验此前命中的文章，撤稿文章不能沿用旧缓存。
  const expired = posts.slice(0, hits.length).filter((_, i) =>
    hits[i] !== undefined && slots[i]!.expiresAt <= Date.now());
  if (expired.length) {
    for (const item of expired) bodies.delete(String(item.id));
    await fetchBatch(expired);
  }
  const changed = bodies.size !== posts.length;
  if (changed) await invalidateMetadata();
  return { bodies, changed };
}

export async function loadPageBody(id: string, data: ContentRoutes) {
  const item = data.pages?.find((page) => page.id === id);
  if (!item) return null;
  const slot = bodySlot('page', item);
  const cached = slot && await readCache<WordPressContent>(slot.key, slot.expiresAt);
  if (cached) return cached;

  const { items: [page] } = await requestPublished<WordPressContent>('pages', {
    include: id,
    excerpt_length: '0',
    _embed: siteConfig.pages.showCover ? 'author,wp:featuredmedia' : 'author',
    _fields: 'id,link,title,excerpt,content,date_gmt,modified_gmt,featured_media,_links,_embedded',
  });
  if (!page || String(page.id) !== id || page.content.protected !== false ||
      typeof page.content.rendered !== 'string' || !matchesIndex(item, page)) {
    await invalidateMetadata();
    return null;
  }
  if (slot) await writeCache(slot.key, page, slot.expiresAt);
  return page;
}
