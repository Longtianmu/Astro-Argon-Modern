/** WordPress REST API。索引只取元数据，卡片和详情按 ID 成批读取正文。 */
import siteConfig from '@/config';
import { buildExcerptFromPlain } from '@/utils/text';
import { decodeSegment, pageHref } from '@/utils/url';

import { resolvePosts } from '../taxonomy';
import type { ContentIndex, ContentRoutes, PageItem, PostItem, SourcePost } from '../types';
import type { PostDates } from './argon';
import { bindSnapshot, loadBodies, loadPageBody, pageSize, type Snapshot } from './bodies';
import { indexTtl, invalidateMetadata, readCache, reuseBodies, writeCache } from './cache';
import { requestPublished } from './client';
import { featuredImage, type FeaturedImage } from './media';
import { loadMenuDocument, resolveMenus } from './navigation';
import { mediaProxy } from './proxy';
import { parsePreview, plainText, searchText } from './text';
import { WordPressUnavailable } from './unavailable';

interface WordPressTerm {
  name: string;
  slug: string;
  link: string;
  taxonomy: string;
}

interface WordPressPost {
  id: number;
  slug: string;
  link: string;
  date_gmt: string;
  modified_gmt: string;
  title: { rendered: string };
  excerpt: { rendered: string };
  content: { protected: boolean; rendered?: string };
  sticky: boolean;
  _embedded?: {
    'wp:term'?: WordPressTerm[][];
    'wp:featuredmedia'?: FeaturedImage[];
  };
}

function postDates(post: Pick<WordPressPost, 'date_gmt' | 'modified_gmt'>) {
  return {
    publishedAt: new Date(`${post.date_gmt}Z`),
    updatedAt: new Date(`${post.modified_gmt}Z`),
  };
}

function toPost(post: WordPressPost) {
  const dates = postDates(post);
  const terms = post._embedded?.['wp:term']?.flat() ?? [];
  const taxonomy = (kind: string) => terms
    .filter((term) => term.taxonomy === kind)
    .map((term) => ({
      name: plainText(term.name),
      slug: decodeSegment(term.slug),
      sourceUrl: term.link,
    }));
  const cover = post._embedded?.['wp:featuredmedia']?.[0];
  const excerpt = post.excerpt.rendered ? parsePreview(post.excerpt.rendered, dates).text : '';

  return {
    id: String(post.id),
    slug: decodeSegment(post.slug),
    sourceUrl: post.link,
    title: plainText(post.title.rendered),
    ...dates,
    // 默认截断标记表示 WordPress 已自动生成摘要，等读取正文后按站点规则截取。
    excerpt: excerpt.endsWith('[…]') ? '' : excerpt,
    ...(cover?.source_url && featuredImage(cover, new URL(post.link), mediaProxy)),
    categories: taxonomy('category'),
    tags: taxonomy('post_tag'),
    pinned: post.sticky,
  };
}

async function listPublished<T extends Pick<WordPressPost, 'id' | 'content'>>(
  resource: 'posts' | 'pages',
  params: Record<string, string>,
) {
  async function readPage(page: number) {
    const { items, headers } = await requestPublished<T>(resource, {
      per_page: String(pageSize),
      page: String(page),
      ...params,
    });
    const totalPages = Number(headers.get('X-WP-TotalPages') ?? 1);
    if (!Number.isSafeInteger(totalPages) || totalPages < 0) throw new WordPressUnavailable('WordPress 分页信息无效');
    const total = headers.get('X-WP-Total');
    return { totalPages, total: total === null ? undefined : Number(total), items };
  }

  const { totalPages, total, items } = await readPage(1);
  // 文章、独立页面和首页导航会同时加载，每个集合最多并行读取两页。
  for (let page = 2; page <= totalPages; page += 2) {
    const batch = [readPage(page)];
    if (page < totalPages) batch.push(readPage(page + 1));
    for (const result of await Promise.all(batch)) {
      if (result.totalPages !== totalPages || result.total !== total) throw new WordPressUnavailable('WordPress 分页期间内容已变化');
      items.push(...result.items);
    }
  }
  const unique = new Map(items.map((item) => [item.id, item]));
  if (total !== undefined && (total !== items.length || total !== unique.size)) {
    throw new WordPressUnavailable('WordPress 返回的公开列表不完整');
  }
  return Array.from(unique.values()).filter((item) => item.content.protected === false);
}

export async function loadPosts(includeBody: boolean): Promise<PostItem[]> {
  if (includeBody && reuseBodies) return searchFromIndex();
  // 严格模式下每次搜索都核验公开状态，后续只取新增或修改的正文。
  const cached = includeBody ? await readCache<Record<string, string>>('search') : undefined;
  const fields = 'id,slug,link,date_gmt,modified_gmt,title,excerpt,sticky,_links,_embedded';
  const items = await listPublished<WordPressPost>('posts', {
    _embed: includeBody ? 'wp:term' : 'wp:term,wp:featuredmedia',
    _fields: fields + (includeBody && !cached ? ',content' : ',content.protected'),
  });
  if (!includeBody) return resolvePosts(items.map(toPost));

  const version = (item: WordPressPost) => item.id + ':' + item.modified_gmt;
  const changed = cached ? items.filter((item) => !(version(item) in cached)) : [];
  const { bodies } = await loadBodies(changed);
  const texts: Record<string, string> = {};
  const posts: SourcePost[] = [];
  for (const item of items) {
    const key = version(item);
    const body = cached ? bodies.get(String(item.id)) : item.content.rendered;
    if (cached?.[key] === undefined && body === undefined) continue;
    const post = toPost(item);
    texts[key] = cached?.[key] ?? searchText(body ?? '', post);
    posts.push({ ...post, plainText: texts[key] });
  }
  if (!cached || changed.length || Object.keys(cached).length !== posts.length) {
    await writeCache('search', texts);
  }

  // 分类改名会改变路由，修改标题或正文则可能只改变版本。
  const resolved = resolvePosts(posts);
  const metadata = await readCache<ContentIndex>('metadata');
  if (metadata) {
    const latest = new Map(resolved.map((post) => [post.id, post]));
    const stale = metadata.posts.some(({ id, href, updatedAt }) => {
      const post = latest.get(id);
      return post?.href !== href || post.updatedAt?.getTime() !== updatedAt?.getTime();
    });
    if (stale || latest.size !== metadata.posts.length) await invalidateMetadata();
  }
  return resolved;
}

export function loadSearchPosts() {
  return loadPosts(true);
}

/** 每版目录至多缓存一份检索文字。命中后无需逐篇查 Cache API。 */
async function searchFromIndex(retry = true): Promise<PostItem[]> {
  const { posts, generation, expiresAt } = await loadIndex();
  const key = `texts/${generation}` as const;
  let texts = await readCache<Record<string, string>>(key, expiresAt);
  if (!texts) {
    const { bodies, changed } = await loadBodies(posts);
    // 读取期间发生修改或撤稿时按新目录重试一次，避免把新正文和旧路由组装成搜索缓存。
    if (changed && retry) return searchFromIndex(false);
    texts = {};
    for (const post of posts) {
      const body = bodies.get(post.id);
      if (body !== undefined) texts[post.id] = searchText(body, post);
    }
    if (!changed) await writeCache(key, texts, expiresAt);
  }
  return posts.flatMap((post) => {
    const plainText = texts[post.id];
    return plainText === undefined ? [] : [{ ...post, plainText }];
  });
}

async function loadPages(): Promise<PageItem[]> {
  type Page = Pick<WordPressPost, 'id' | 'slug' | 'link' | 'modified_gmt' | 'content'> & { parent: number };
  const pages = await listPublished<Page>('pages', { _fields: 'id,slug,link,parent,modified_gmt,content.protected' });
  return pages.map(({ id, link, parent, slug, modified_gmt }) => ({
    id: String(id),
    sourceUrl: link,
    updatedAt: new Date(modified_gmt + 'Z'),
    href: pageHref(encodeURIComponent(decodeSegment(slug)), String(id), Boolean(parent)),
  }));
}

/** 辅助接口故障时保留成功的列表，重试不延长文章元数据原有的有效期。 */
type CachedIndex = ContentIndex & Snapshot & { retryAfter?: number };

export async function loadIndex(): Promise<CachedIndex> {
  const stored = await readCache<CachedIndex>('metadata');
  const started = Date.now();
  const cached = stored && started < stored.expiresAt ? stored : undefined;
  if (cached && (!cached.retryAfter || started < cached.retryAfter)) {
    bindSnapshot(cached);
    return cached;
  }
  const useSourceMenu = siteConfig.wordpress.navigation === 'source';
  const [posts, pages, document] = await Promise.all([
    cached?.posts ?? loadPosts(false),
    cached?.pages ?? loadPages().catch((error) => {
      console.warn('无法读取 WordPress 独立页面索引', error);
      return undefined;
    }),
    useSourceMenu ? loadMenuDocument() : undefined,
  ]);
  const index: CachedIndex = {
    posts, pages, menus: resolveMenus(document, posts, pages ?? []),
    generation: cached?.generation ?? (reuseBodies ? crypto.randomUUID() : ''),
    expiresAt: cached?.expiresAt ?? started + indexTtl * 1000,
  };
  if (!pages || (useSourceMenu && !document)) {
    index.retryAfter = Date.now() + 5000;
  }
  await writeCache('metadata', index, index.expiresAt);
  bindSnapshot(index);
  return index;
}

/** 正文已被修改时，沿用刚失效的索引会把旧标题和摘要配到新正文上。 */
async function visiblePosts(entries: PostItem[]) {
  const { bodies, modified } = await loadBodies(entries);
  const latest = modified ? new Map((await loadIndex()).posts.map((post) => [post.id, post])) : undefined;
  return entries.flatMap((entry) => {
    const post = latest ? latest.get(entry.id) : entry;
    const html = bodies.get(entry.id);
    return post && html !== undefined ? [{ post, html }] : [];
  });
}

export async function loadPreviews(posts: PostItem[]): Promise<PostItem[]> {
  const visible = await visiblePosts(posts);
  return visible.map(({ post, html }) => {
    const { text, metrics } = parsePreview(html, post);
    return { ...post, excerpt: post.excerpt || buildExcerptFromPlain(text), metrics };
  });
}

async function renderArticle(body: string, link: string, dates: PostDates, routes: ContentRoutes) {
  const { parseArticle } = await import('./html');
  const hasLanguage = /<(?:pre|code)\b[^>]*(?:\blang(?:uage)?-|\bdata-lang(?:uage)?=)/i.test(body);
  const highlight = hasLanguage ? (await import('./code')).highlight : undefined;
  const renderMath = body.includes('katex') ? (await import('katex')).renderToString : undefined;
  return parseArticle(body, link, dates, routes, mediaProxy, highlight, renderMath);
}

export async function renderPost(entry: PostItem, data: ContentRoutes) {
  const [current] = await visiblePosts([entry]);
  if (!current?.post.sourceUrl) return null;
  const { post, html } = current;
  const article = await renderArticle(html, current.post.sourceUrl, post, data);
  return { ...article, post, excerpt: post.excerpt || article.excerpt };
}

/** 独立页面与文章共用 HTML 清理、站内链接、图片和目录处理。 */
export async function renderPage(id: string, data: ContentRoutes) {
  const page = await loadPageBody(id, data);
  if (!page) return null;

  return {
    title: plainText(page.title.rendered),
    ...await renderArticle(page.content.rendered ?? '', page.link, postDates(page), data),
  };
}
