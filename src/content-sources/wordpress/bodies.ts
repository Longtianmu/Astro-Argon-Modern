/** 仅缓存并复用本轮公开目录中的文章正文，避免将缓存版本暴露给路由、模板或客户端。 */
import siteConfig from '@/config';
import type { parsePreview } from './text';
import type { FeaturedImage } from './media';
import type { ContentIndex, ContentRoutes } from '../types';
import { invalidateMetadata, readCache, writeCache } from './cache';
import { pageSize, requestPublished } from './client';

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
type Preview = ReturnType<typeof parsePreview>;
type CachedBody = { html: string; preview?: Preview };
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

export function loadBodies<T extends Item>(posts: T[], preview?: (html: string, post: T) => Preview) {
  return readBodies('posts', posts, (_, body) => body, preview);
}

/** 逐批核对公开状态与版本。检索只保留提取结果，列表和详情保留原文。 */
export async function readBodies<T extends Item, R>(
  resource: 'posts' | 'pages',
  posts: T[],
  select: (post: T, body: CachedBody) => R,
  preview?: (html: string, post: T) => Preview,
) {
  // 独立页详情缓存包含标题和特色图等完整字段，检索不能用正文片段覆盖它。
  const slots = resource === 'posts' ? posts.slice(0, maxCachedBodies).map((post) => bodySlot('post', post)) : [];
  const hits = await Promise.all(slots.map((slot) => slot && readCache<CachedBody>(slot.key, slot.expiresAt)));
  const bodies = new Map<string, R>();
  const writes: Promise<void>[] = [];

  // 详情或搜索先命中时，首次列表访问才补齐预览。正文与预览共用一次写入和原截止时间。
  function accept(post: T, body: CachedBody, hit: boolean) {
    if (!hit || (preview && !body.preview)) {
      const slot = bodySlot('post', post);
      if (slot && slots.some((candidate) => candidate?.key === slot.key)) {
        if (preview) body.preview = preview(body.html, post);
        writes.push(writeCache(slot.key, body, slot.expiresAt));
      }
    }
    bodies.set(String(post.id), select(post, body));
  }

  for (const [i, hit] of hits.entries()) {
    if (hit) accept(posts[i], hit, true);
  }
  const missing = posts.filter((post) => !bodies.has(String(post.id)));

  async function fetchBatch(batch: T[]) {
    const requested = new Map(batch.map((post) => [String(post.id), post]));
    const { items } = await requestPublished<Body>(resource, {
      include: [...requested.keys()].join(','),
      per_page: String(requested.size),
      _fields: 'id,link,modified_gmt,content',
    });
    for (const body of items) {
      const { content } = body;
      const key = String(body.id);
      const item = requested.get(key);
      if (!item || content.protected !== false || typeof content.rendered !== 'string') continue;
      if (!matchesIndex(item, body)) continue;
      accept(item, { html: content.rendered }, false);
    }
  }

  for (let start = 0; start < missing.length; start += pageSize) {
    await fetchBatch(missing.slice(start, start + pageSize));
  }
  await Promise.all(writes);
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
