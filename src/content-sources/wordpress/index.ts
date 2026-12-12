/** WordPress REST API。索引只取元数据，卡片和详情按 ID 成批读取正文。 */
import siteConfig from '@/config';
import { cacheTtl } from '@/config/worker';
import { buildExcerptFromPlain } from '@/utils/text';
import { pageHref } from '@/utils/url';

import { resolvePosts } from '../taxonomy';
import type { ContentIndex, ContentRoutes, PageItem, PostItem, SourcePost } from '../types';
import type { PostDates } from './argon';
import { invalidateMetadata, readIndex, writeIndex } from './cache';
import { requestPublished } from './client';
import { featuredImage, type FeaturedImage } from './media';
import { loadMenuDocument, resolveMenus } from './navigation';
import { mediaProxy } from './proxy';
import { parsePreview, plainText, searchText } from './text';

const pageSize = 100;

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
      slug: decodeURIComponent(term.slug),
      sourceUrl: term.link,
    }));
  const cover = post._embedded?.['wp:featuredmedia']?.[0];
  const excerpt = post.excerpt.rendered ? parsePreview(post.excerpt.rendered, dates).text : '';

  return {
    id: String(post.id),
    slug: decodeURIComponent(post.slug),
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
    const response = await requestPublished(resource, {
      per_page: String(pageSize),
      page: String(page),
      ...params,
    });
    const totalPages = Number(response.headers.get('X-WP-TotalPages') ?? 1);
    if (!Number.isSafeInteger(totalPages) || totalPages < 0) throw new Error('WordPress 分页信息无效');
    const items = await response.json() as T[];
    return { totalPages, items };
  }

  const { totalPages, items } = await readPage(1);
  // 文章、独立页面和首页导航会同时加载，每个集合最多并行读取两页。
  for (let page = 2; page <= totalPages; page += 2) {
    const batch = [readPage(page)];
    if (page < totalPages) batch.push(readPage(page + 1));
    for (const result of await Promise.all(batch)) items.push(...result.items);
  }
  const unique = new Map(items.map((item) => [item.id, item]));
  return Array.from(unique.values()).filter((item) => !item.content.protected);
}

export async function loadPosts(includeBody: boolean): Promise<PostItem[]> {
  // 搜索每次确认公开状态，首次随索引读正文，后续只取新增或修改的文章。
  const cached = includeBody ? await readIndex<Record<string, string>>('search') : undefined;
  const fields = 'id,slug,link,date_gmt,modified_gmt,title,excerpt,sticky,_links,_embedded';
  const items = await listPublished<WordPressPost>('posts', {
    _embed: includeBody ? 'wp:term' : 'wp:term,wp:featuredmedia',
    _fields: fields + (includeBody && !cached ? ',content' : ',content.protected'),
  });
  if (!includeBody) return resolvePosts(items.map(toPost));

  const version = (item: WordPressPost) => item.id + ':' + item.modified_gmt;
  const changed = cached ? items.filter((item) => !(version(item) in cached)) : [];
  const bodies = await loadBodies(changed);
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
    await writeIndex('search', texts);
  }

  // 分类改名可能只影响路由，正文版本不变。点击新搜索结果时应能找到对应的文章。
  const resolved = resolvePosts(posts);
  const metadata = await readIndex<ContentIndex>('metadata');
  if (metadata) {
    const routes = new Map(resolved.map(({ id, href }) => [id, href]));
    if (routes.size !== metadata.posts.length || metadata.posts.some(({ id, href }) => routes.get(id) !== href)) {
      await invalidateMetadata();
    }
  }
  return resolved;
}

export function loadSearchPosts() {
  return loadPosts(true);
}

async function loadPages(): Promise<PageItem[]> {
  type Page = Pick<WordPressPost, 'id' | 'slug' | 'link' | 'content'> & { parent: number };
  const pages = await listPublished<Page>('pages', { _fields: 'id,slug,link,parent,content.protected' });
  return pages.map(({ id, link, parent, slug }) => ({
    id: String(id),
    sourceUrl: link,
    href: pageHref(slug, String(id), Boolean(parent)),
  }));
}

/** 辅助接口故障时保留成功的列表，重试不延长文章元数据原有的有效期。 */
type CachedIndex = ContentIndex & { retry?: { after: number; expires: number } };

export async function loadIndex(): Promise<ContentIndex> {
  const cached = await readIndex<CachedIndex>('metadata');
  if (cached && (!cached.retry || Date.now() < cached.retry.after)) return cached;
  const useSourceMenu = siteConfig.wordpress.navigation === 'source';
  const [posts, pages, document] = await Promise.all([
    cached?.posts ?? loadPosts(false),
    cached?.pages ?? loadPages().catch((error) => {
      console.warn('无法读取 WordPress 独立页面索引', error);
      return undefined;
    }),
    useSourceMenu ? loadMenuDocument() : undefined,
  ]);
  const index: CachedIndex = { posts, pages, menus: resolveMenus(document, posts, pages ?? []) };
  const now = Date.now();
  const expires = cached?.retry?.expires ?? now + cacheTtl * 1000;
  if (!pages || (useSourceMenu && !document)) {
    index.retry = { after: now + 5000, expires };
  }
  await writeIndex('metadata', index, Math.floor((expires - now) / 1000));
  return index;
}

/** 只查询公开列表，撤稿或新加密码的正文不会进入页面。 */
async function loadBodies(posts: { id: string | number }[]) {
  const bodies = new Map<string, string>();
  for (let start = 0; start < posts.length; start += pageSize) {
    const ids = posts.slice(start, start + pageSize).map((post) => post.id);
    const response = await requestPublished('posts', {
      include: ids.join(','),
      per_page: String(ids.length),
      _fields: 'id,content',
    });
    const items = await response.json() as Pick<WordPressPost, 'id' | 'content'>[];
    for (const { id, content } of items) {
      if (!content.protected) bodies.set(String(id), content.rendered ?? '');
    }
  }
  if (posts.some((post) => !bodies.has(String(post.id)))) await invalidateMetadata();
  return bodies;
}

export async function loadPreviews(posts: PostItem[]): Promise<PostItem[]> {
  const bodies = await loadBodies(posts);
  const previews: PostItem[] = [];
  for (const post of posts) {
    const html = bodies.get(post.id);
    if (html === undefined) continue;
    const { text, metrics } = parsePreview(html, post);
    previews.push({
      ...post,
      excerpt: post.excerpt || buildExcerptFromPlain(text),
      metrics,
    });
  }
  return previews;
}

async function renderArticle(body: string, link: string, dates: PostDates, routes: ContentRoutes) {
  const { parseArticle } = await import('./html');
  const hasLanguage = /<(?:pre|code)\b[^>]*(?:\blang(?:uage)?-|\bdata-lang(?:uage)?=)/i.test(body);
  const highlight = hasLanguage ? (await import('./code')).highlight : undefined;
  return parseArticle(body, link, dates, routes, mediaProxy, highlight);
}

export async function renderPost(post: PostItem, data: ContentRoutes) {
  const bodies = await loadBodies([post]);
  const body = bodies.get(post.id);
  if (body === undefined || !post.sourceUrl) return null;

  const article = await renderArticle(body, post.sourceUrl, post, data);
  return { ...article, excerpt: post.excerpt || article.excerpt };
}

/** 独立页面与文章共用 HTML 清理、站内链接、图片和目录处理。 */
export async function renderPage(id: string, data: ContentRoutes) {
  const response = await requestPublished('pages', {
    include: id,
    _fields: 'link,title,content,date_gmt,modified_gmt',
  });
  type Page = Pick<WordPressPost, 'link' | 'title' | 'content' | 'date_gmt' | 'modified_gmt'>;
  const [page] = await response.json() as Page[];
  if (!page || page.content.protected) {
    await invalidateMetadata();
    return null;
  }

  return {
    title: plainText(page.title.rendered),
    ...await renderArticle(page.content.rendered ?? '', page.link, postDates(page), data),
  };
}
