/** 只有本轮公开目录中的对象可以复用正文。路由、模板和客户端无需知道缓存版本。 */
import type { ContentIndex, ContentRoutes } from '../types';
import { invalidateMetadata, readCache, writeCache } from './cache';
import { requestPublished } from './client';

export const pageSize = 100;
// 每篇最多一次 match 和一次 put。大列表和全文搜索的其余部分仍按 100 篇批量取。
const maxCachedBodies = 10;
type Item = { id: string | number; updatedAt?: Date };
type Body = { id: number; modified_gmt: string; content: { protected: boolean; rendered?: string } };
type Page = Body & { link: string; title: { rendered: string }; date_gmt: string };
export type Snapshot = { generation: string; expiresAt: number };
const snapshots = new WeakMap<Item, Snapshot>();

export function bindSnapshot(index: ContentIndex & Snapshot) {
  if (!index.generation) return;
  const snapshot = { generation: index.generation, expiresAt: index.expiresAt };
  for (const item of index.posts) snapshots.set(item, snapshot);
  for (const item of index.pages ?? []) snapshots.set(item, snapshot);
}

function bodySlot(kind: 'post' | 'page', item: Item) {
  const snapshot = snapshots.get(item);
  const modified = item.updatedAt?.getTime();
  if (!snapshot || modified === undefined || !Number.isFinite(modified) || Date.now() >= snapshot.expiresAt) return;
  const key = `body/${snapshot.generation}/${kind}/${item.id}/${modified}` as const;
  return { key, modified, expiresAt: snapshot.expiresAt };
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
  let modified = false;

  async function fetchBatch(batch: Item[]) {
    const requested = new Map(batch.map((post) => [String(post.id), post]));
    const { items } = await requestPublished<Body>('posts', {
      include: [...requested.keys()].join(','),
      per_page: String(requested.size),
      _fields: 'id,modified_gmt,content',
    });
    const writes: Promise<void>[] = [];
    for (const { id, content, modified_gmt } of items) {
      const key = String(id);
      const item = requested.get(key);
      if (!item || content.protected !== false || typeof content.rendered !== 'string') continue;
      bodies.set(key, content.rendered);
      if (item.updatedAt && Date.parse(modified_gmt + 'Z') !== item.updatedAt.getTime()) {
        modified = true;
        continue;
      }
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
  // 等待缺项时可能越过截止时间。只重查此前命中的部分，撤稿项不能沿用旧值。
  const expired = posts.slice(0, hits.length).filter((_, i) =>
    hits[i] !== undefined && slots[i]!.expiresAt <= Date.now());
  if (expired.length) {
    for (const item of expired) bodies.delete(String(item.id));
    await fetchBatch(expired);
  }
  const changed = modified || posts.some((item) => !bodies.has(String(item.id)));
  if (changed) await invalidateMetadata();
  return { bodies, changed, modified };
}

export async function loadPageBody(id: string, data: ContentRoutes) {
  const item = data.pages?.find((page) => page.id === id);
  if (!item) return null;
  const slot = bodySlot('page', item);
  const cached = slot && await readCache<Page>(slot.key, slot.expiresAt);
  if (cached) return cached;

  const { items: [page] } = await requestPublished<Page>('pages', {
    include: id,
    _fields: 'id,link,title,content,date_gmt,modified_gmt',
  });
  if (!page || String(page.id) !== id || page.content.protected !== false || typeof page.content.rendered !== 'string') {
    await invalidateMetadata();
    return null;
  }
  if (slot) {
    if (Date.parse(page.modified_gmt + 'Z') !== slot.modified) await invalidateMetadata();
    else await writeCache(slot.key, page, slot.expiresAt);
  }
  return page;
}
