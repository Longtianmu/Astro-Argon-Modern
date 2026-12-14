/** 路由从这里取索引、当前页卡片和正文。构建时只保留选中的适配器。 */
import siteConfig from '@/config';
import { normalizePath, withoutBase, routeHref } from '@/utils/url';

import { archiveCollections, homePosts, type ArchiveCollection } from './archives';
import { hasCover, postOptions } from './display';
import { searchCard } from './post-meta';
import { ContentUnavailable } from './errors';
import { resolveMenus } from './menus';
import { groupByTerm, relatedPosts } from './taxonomy';
import type { ContentRoutes, HomepageData, PageItem, PostItem, SearchEntry, SearchPage, TaxonomyItem } from './types';
import type { ContentSourceAdapter } from './adapter';

export type * from './types';
export type { ArticleBody } from './adapter';

function loadSource(): Promise<ContentSourceAdapter> {
  return import.meta.env.WORDPRESS ? import('./wordpress') : import('./markdown');
}

// 静态构建的所有页面共用同一份内容索引；开发模式和动态请求由各自的内容源控制刷新。
let buildHomepage: Promise<HomepageData> | undefined;

export function getHomepageData(): Promise<HomepageData> {
  if (import.meta.env.WORDPRESS || import.meta.env.DEV_SERVER) return buildHomepageData();
  return buildHomepage ??= buildHomepageData();
}

function termSummary({ name, href, count }: TaxonomyItem) {
  return { name, href, count };
}

function newestFirst(posts: PostItem[]) {
  return [...posts].sort(
    (a, b) => b.publishedAt.getTime() - a.publishedAt.getTime() || a.id.localeCompare(b.id),
  );
}

async function buildHomepageData(): Promise<HomepageData> {
  const source = await loadSource();
  const index = await source.loadIndex();
  const chronological = newestFirst(index.posts);
  const posts = [...chronological].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  // 置顶只影响博客首页，归档、分类和上下篇统一遵循发布时间。
  const categories = groupByTerm(chronological, 'categories');
  const tags = groupByTerm(chronological, 'tags');

  return {
    posts,
    chronological,
    pages: index.pages,
    categories,
    tags,
    sidebar: {
      stats: {
        postCount: posts.length,
        categoryCount: categories.length,
        tagCount: tags.length,
      },
      categories: categories.map(termSummary),
      tags: tags.map(termSummary),
      recentPosts: chronological
        .slice(0, siteConfig.rightbar.recentPostsCount)
        .map(({ title, href, dateSegment }) => ({ title, href, dateSegment })),
      menus: resolveMenus(siteConfig, posts, categories, tags, {
        // 源站可独立撤稿，即使用本地菜单也要跳过失效引用。静态构建仍报告配置错误。
        missingTarget: import.meta.env.WORDPRESS ? 'skip' : 'error',
        source: index.menus,
      }),
    },
  };
}

/** 仅首次读取可复用静态路由的匹配结果。版本变化返回 null 并重选一次。 */
async function readWithIndex<T, Match extends { data?: HomepageData }>(
  initial: Match,
  read: (data: HomepageData, match?: Match) => Promise<T | null>,
) {
  const result = await read(initial.data ?? await getHomepageData(), initial);
  if (result !== null) return result;
  const refreshed = await read(await getHomepageData());
  if (refreshed === null) throw new ContentUnavailable('读取期间内容持续变化，无法取得一致的版本。');
  return refreshed;
}

async function listPosts(entries: PostItem[], page: number) {
  const { pageSize } = siteConfig.pagination;
  const visible = entries.slice((page - 1) * pageSize, page * pageSize);
  const source = await loadSource();
  const posts = source.loadPreviews ? await source.loadPreviews(visible) : visible;
  if (posts.length !== visible.length) return null;
  return { posts, totalPages: Math.ceil(entries.length / pageSize) };
}

export function getPostPage(page = 1, initial: { data?: HomepageData } = {}) {
  return readWithIndex(initial, async (data) => {
    const list = await listPosts(homePosts(data.posts), page);
    return list && { ...list, sidebar: data.sidebar, hasFrontPage: data.pages?.some((item) => item.frontPage) };
  });
}

export function getArchivePage(pathname: string, initial: { data?: HomepageData; group?: ArchiveCollection }) {
  const path = normalizePath(withoutBase(pathname));
  const suffix = path.match(/\/page\/([1-9]\d*)$/);
  const currentPage = Number(suffix?.[1] ?? 1);
  if (suffix && currentPage < 2) return;
  return readWithIndex(initial, async (data, match) => {
    const group = match?.group ?? archiveCollections(data.chronological).get(path.slice(0, suffix?.index));
    if (!group || currentPage > Math.ceil(group.posts.length / siteConfig.pagination.pageSize)) return;
    const list = await listPosts(group.posts, currentPage);
    return list && { ...list, currentPage, group, sidebar: data.sidebar };
  });
}

export function getTaxonomyPage(
  taxonomy: 'categories' | 'tags',
  pathname: string,
  page: number,
  initial: { data?: HomepageData; term?: TaxonomyItem },
) {
  const path = normalizePath(withoutBase(pathname)).replace(/\/page\/\d+$/, '');
  return readWithIndex(initial, async (data, match) => {
    const term = match?.term ?? data[taxonomy].find((item) => normalizePath(item.href) === path);
    if (!term || page > Math.ceil(term.count / siteConfig.pagination.pageSize)) return;
    const list = await listPosts(term.posts, page);
    return list && { ...list, term, sidebar: data.sidebar };
  });
}

/** 构建时复用首页索引。开发服务器允许预览草稿，但订阅和站点地图始终只列公开内容。 */
async function publicationIndex(includePages: boolean): Promise<ContentRoutes> {
  if (!import.meta.env.WORDPRESS && !import.meta.env.DEV_SERVER) return getHomepageData();
  const source = await loadSource();
  return source.loadPublicationIndex
    ? source.loadPublicationIndex(includePages)
    : source.loadIndex({ includeDrafts: false });
}

export async function getFeedPosts(): Promise<PostItem[]> {
  const source = await loadSource();
  // WordPress 只批量读取入选文章的正文，使用与卡片相同的摘要和剧透处理。
  for (let attempt = 0; attempt < 2; attempt++) {
    const index = await publicationIndex(false);
    const latest = newestFirst(index.posts).slice(0, 20);
    if (!source.loadPreviews) return latest;
    const posts = await source.loadPreviews(latest);
    if (posts.length === latest.length) return posts;
  }
  throw new ContentUnavailable('生成订阅期间文章持续变化。');
}

export async function getSitemapData() {
  const { posts, pages } = await publicationIndex(true);
  if (!pages) throw new ContentUnavailable('暂时无法读取完整的站点地图。');
  const terms = [...groupByTerm(posts, 'categories'), ...groupByTerm(posts, 'tags')];
  return { posts, pages, terms };
}

export async function getSearchIndex(): Promise<SearchEntry[]> {
  const source = await loadSource();
  let posts: PostItem[];
  let pages: SearchPage[] = [];
  if (source.loadSearchPosts) {
    [posts, pages] = await Promise.all([
      source.loadSearchPosts(),
      siteConfig.search.includePages ? source.loadSearchPages().catch((error) => {
        console.warn('无法读取 WordPress 独立页面搜索内容', error);
        return [];
      }) : [],
    ]);
  } else {
    const data = await getHomepageData();
    posts = data.chronological;
    if (siteConfig.search.includePages) pages = await source.loadSearchPages(data.pages ?? []);
  }
  const entries: SearchEntry[] = posts.map((post) => {
    const options = postOptions(post);
    return {
      type: 'post',
      articleId: post.articleId,
      card: searchCard(post, options),
      cover: hasCover(options.cover, false) ? post.cover : undefined,
      title: post.title,
      href: routeHref(post.href),
      // 两种内容源均已选好摘要。检索正文还包含代码，不能用它再次生成摘要。
      excerpt: post.excerpt,
      categories: post.categories.map((term) => term.name),
      tags: post.tags.map((term) => term.name),
      plainText: post.plainText ?? '',
    };
  });
  for (const page of pages) entries.push({ ...page, href: routeHref(page.href), type: 'page', categories: [], tags: [] });
  return entries;
}

const missingDetail = { found: false } as const;

export function getPostDetail(pathname: string, initial: { data?: HomepageData; index?: number }) {
  const path = normalizePath(withoutBase(pathname));
  return readWithIndex(initial, async (data, match) => {
    const index = match?.index ?? data.chronological.findIndex((post) => normalizePath(post.href) === path);
    const entry = data.chronological[index];
    if (!entry) return missingDetail;
    const source = await loadSource();
    const related = relatedPosts(entry, data.chronological, siteConfig.posts.relatedCount);
    const body = await source.renderPost(entry, data, related);
    if (!body) return null;
    const adjacent = { prev: data.chronological[index + 1], next: data.chronological[index - 1] };
    return { found: true as const, body, adjacent, related: body.related ?? related, sidebar: data.sidebar };
  });
}

export async function getPageDetail(pathname: string, initial: { data?: HomepageData; target?: PageItem }) {
  const path = normalizePath(withoutBase(pathname));
  if (path.includes('/', 1) && !path.startsWith('/pages/')) return missingDetail;
  return readWithIndex(initial, async (data, match) => {
    if (!data.pages) throw new ContentUnavailable('暂时无法读取独立页面目录。');
    const target = match?.target ?? data.pages.find((item) =>
      path === '/' ? item.frontPage : normalizePath(item.href) === path,
    );
    if (!target) return missingDetail;
    const source = await loadSource();
    const page = await source.renderPage(target.id, data);
    if (page === null) return null;
    if (!page) return missingDetail;
    return { found: true as const, page, sidebar: data.sidebar, frontPage: target.frontPage };
  });
}
