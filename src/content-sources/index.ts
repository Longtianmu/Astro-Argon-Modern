/** 路由从这里取索引、当前页卡片和正文。构建时只保留选中的适配器。 */
import siteConfig from '@/config';
import { normalizePath } from '@/utils/url';

import { ContentUnavailable } from './errors';
import { resolveMenus } from './menus';
import { groupByTerm } from './taxonomy';
import type { HomepageData, PageItem, PostItem, TaxonomyItem } from './types';

export type * from './types';

function loadSource() {
  return import.meta.env.WORDPRESS ? import('./wordpress') : import('./markdown');
}

// 静态构建的所有页面共用同一份内容索引；开发模式和动态请求由各自的内容源控制刷新。
let buildHomepage: Promise<HomepageData> | undefined;

export function getHomepageData(): Promise<HomepageData> {
  if (import.meta.env.WORDPRESS || import.meta.env.DEV) return buildHomepageData();
  return buildHomepage ??= buildHomepageData();
}

function termSummary({ name, href, count }: TaxonomyItem) {
  return { name, href, count };
}

async function buildHomepageData(): Promise<HomepageData> {
  const source = await loadSource();
  const index = await source.loadIndex();
  const chronological = [...index.posts].sort(
    (a, b) => b.publishedAt.getTime() - a.publishedAt.getTime() || a.id.localeCompare(b.id),
  );
  const posts = [...chronological].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  const categories = groupByTerm(posts, 'categories');
  const tags = groupByTerm(posts, 'tags');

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
      menus: resolveMenus(siteConfig, posts, categories, tags, index.menus),
    },
  };
}

/** 仅首次读取可复用静态路由的匹配结果。未命中返回 undefined，版本变化返回 null 并重选一次。 */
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
  const posts = 'loadPreviews' in source ? await source.loadPreviews(visible) : visible;
  if (posts.length !== visible.length) return null;
  return { posts, totalPages: Math.ceil(entries.length / pageSize) };
}

export function getPostPage(page = 1, initial: { data?: HomepageData } = {}) {
  return readWithIndex(initial, async (data) => {
    const list = await listPosts(data.posts, page);
    return list && { ...list, sidebar: data.sidebar };
  });
}

export function getTaxonomyPage(
  taxonomy: 'categories' | 'tags',
  pathname: string,
  page: number,
  initial: { data?: HomepageData; term?: TaxonomyItem },
) {
  const path = normalizePath(pathname).replace(/\/page\/\d+$/, '');
  return readWithIndex(initial, async (data, match) => {
    const term = match?.term ?? data[taxonomy].find((item) => normalizePath(item.href) === path);
    if (!term || page > Math.ceil(term.count / siteConfig.pagination.pageSize)) return;
    const list = await listPosts(term.posts, page);
    return list && { ...list, term, sidebar: data.sidebar };
  });
}

export async function getSearchPosts() {
  const source = await loadSource();
  if ('loadSearchPosts' in source) return source.loadSearchPosts();
  return (await getHomepageData()).chronological;
}

export function getPostDetail(pathname: string, initial: { data?: HomepageData; index?: number }) {
  const path = normalizePath(pathname);
  return readWithIndex(initial, async (data, match) => {
    const index = match?.index ?? data.chronological.findIndex((post) => normalizePath(post.href) === path);
    const entry = data.chronological[index];
    if (!entry) return;
    const source = await loadSource();
    const body = await source.renderPost(entry, data);
    if (!body) return null;
    const adjacent = { prev: data.chronological[index + 1], next: data.chronological[index - 1] };
    return { body, adjacent, sidebar: data.sidebar };
  });
}

export async function getPageDetail(pathname: string, initial: { data?: HomepageData; target?: PageItem }) {
  const path = normalizePath(pathname);
  if (path.includes('/', 1) && !path.startsWith('/pages/')) return;
  return readWithIndex(initial, async (data, match) => {
    if (!data.pages) throw new ContentUnavailable('暂时无法读取独立页面目录。');
    const target = match?.target ?? data.pages.find((item) => normalizePath(item.href) === path);
    if (!target) return;
    const source = await loadSource();
    const page = await source.renderPage(target.id, data);
    if (!page) return page;
    return { page, sidebar: data.sidebar };
  });
}
