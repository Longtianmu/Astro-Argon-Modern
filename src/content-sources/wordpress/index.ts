/** WordPress REST API。索引只取元数据，卡片和详情按 ID 成批读取正文。 */
import { buildExcerptFromPlain } from '@/utils/text';

import type { HomepageData, PageItem, PostItem, SourcePost } from '../types';
import { requestPublished } from './client';
import { parseArticle, parsePreview, plainText } from './html';
import { mediaUrl } from './media';
import { loadMenuDocument, resolveMenus } from './navigation';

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
    'wp:featuredmedia'?: { source_url: string }[];
  };
}

function postDates(post: Pick<WordPressPost, 'date_gmt' | 'modified_gmt'>) {
  return {
    publishedAt: new Date(`${post.date_gmt}Z`),
    updatedAt: new Date(`${post.modified_gmt}Z`),
  };
}

function toPost(post: WordPressPost): SourcePost {
  const dates = postDates(post);
  const terms = post._embedded?.['wp:term']?.flat() ?? [];
  const taxonomy = (kind: string) => terms
    .filter((term) => term.taxonomy === kind)
    .map((term) => ({
      name: plainText(term.name),
      slug: decodeURIComponent(term.slug),
      sourceUrl: term.link,
    }));
  const cover = post._embedded?.['wp:featuredmedia']?.[0]?.source_url;

  return {
    id: String(post.id),
    slug: decodeURIComponent(post.slug),
    sourceUrl: post.link,
    title: plainText(post.title.rendered),
    ...dates,
    excerpt: plainText(post.excerpt.rendered, dates),
    cover: cover ? mediaUrl(cover, new URL(post.link)) : undefined,
    categories: taxonomy('category'),
    tags: taxonomy('post_tag'),
    pinned: post.sticky,
    plainText: post.content.rendered ? plainText(post.content.rendered, dates) : undefined,
  };
}

async function listPublished<T extends Pick<WordPressPost, 'content'>>(
  resource: 'posts' | 'pages',
  params: Record<string, string>,
) {
  const items: T[] = [];
  let totalPages = 1;
  for (let page = 1; page <= totalPages; page++) {
    const response = await requestPublished(resource, {
      per_page: String(pageSize),
      page: String(page),
      ...params,
    });
    totalPages = Number(response.headers.get('X-WP-TotalPages') ?? 1);
    const batch = await response.json() as T[];
    items.push(...batch.filter((item) => !item.content.protected));
  }
  return items;
}

export async function loadPosts(includeBody: boolean): Promise<SourcePost[]> {
  const fields = 'id,slug,link,date_gmt,modified_gmt,title,excerpt,sticky,_links,_embedded';
  const posts = await listPublished<WordPressPost>('posts', {
    _embed: 'wp:term,wp:featuredmedia',
    _fields: fields + (includeBody ? ',content' : ',content.protected'),
  });
  return posts.map(toPost);
}

async function loadPages(): Promise<PageItem[]> {
  type Page = Pick<WordPressPost, 'id' | 'slug' | 'link' | 'content'> & { parent: number };
  const pages = await listPublished<Page>('pages', { _fields: 'id,slug,link,parent,content.protected' });
  return pages.map(({ id, link, parent, slug }) => ({
    id: String(id),
    sourceUrl: link,
    // 子页面可能重名，归档和搜索已由 Astro 占用。
    href: parent || slug === 'archives' || slug === 'search' ? `/pages/${id}` : `/${slug}`,
  }));
}

/** 首页导航和公开页面索引与文章列表并行获取，文章路由生成后再解析菜单链接。 */
export async function loadNavigation() {
  const [pages, document] = await Promise.all([
    loadPages().catch((error) => {
      console.warn('无法读取 WordPress 独立页面索引', error);
      return undefined;
    }),
    loadMenuDocument(),
  ]);
  return { pages, resolveMenus: (posts: PostItem[]) => resolveMenus(document, posts, pages ?? []) };
}

/** 只查询公开列表，撤稿或新加密码的正文不会进入页面。 */
async function loadBodies(posts: PostItem[]) {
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
  return bodies;
}

export async function loadPreviews(posts: PostItem[]): Promise<PostItem[]> {
  const bodies = await loadBodies(posts);
  const previews: PostItem[] = [];
  for (const post of posts) {
    const html = bodies.get(post.id);
    if (html === undefined) continue;
    const { text, metrics } = parsePreview(html, post);
    // WordPress 自动摘要只有约 55 字。Argon 默认截取 175 字，手写摘要优先。
    const autoExcerpt = !post.excerpt || post.excerpt.endsWith('[…]');
    previews.push({
      ...post,
      excerpt: autoExcerpt ? buildExcerptFromPlain(text, 175) : post.excerpt,
      metrics,
    });
  }
  return previews;
}

export async function renderPost(post: PostItem, data: HomepageData) {
  const bodies = await loadBodies([post]);
  const body = bodies.get(post.id);
  if (body === undefined || !post.sourceUrl) return null;

  return parseArticle(body, post.sourceUrl, post, data);
}

/** 独立页面与文章共用 HTML 清理、站内链接、图片和目录处理。 */
export async function renderPage(id: string, data: HomepageData) {
  const response = await requestPublished('pages', {
    include: id,
    _fields: 'link,title,content,date_gmt,modified_gmt',
  });
  type Page = Pick<WordPressPost, 'link' | 'title' | 'content' | 'date_gmt' | 'modified_gmt'>;
  const [page] = await response.json() as Page[];
  if (!page || page.content.protected) return null;

  return {
    title: plainText(page.title.rendered),
    ...parseArticle(page.content.rendered ?? '', page.link, postDates(page), data),
  };
}
