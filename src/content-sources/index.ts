/** 路由从这里取索引、当前页卡片和正文。构建时只保留选中的适配器。 */
import siteConfig from '@/config';

import { resolveMenus } from './menus';
import { groupByTerm } from './taxonomy';
import type { ContentRoutes, HomepageData, PostItem, TaxonomyItem } from './types';

export type * from './types';

function loadSource() {
  return import.meta.env.WORDPRESS ? import('./wordpress') : import('./markdown');
}

// 静态构建的全部路由共用一份索引。开发服务器及动态请求由内容源决定何时刷新。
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
      recentPosts: chronological.slice(0, 5).map(({ title, href, dateSegment }) => ({ title, href, dateSegment })),
      menus: resolveMenus(siteConfig, posts, categories, tags, index.menus),
    },
  };
}

export async function getPostPage(entries: PostItem[], page = 1) {
  const { pageSize } = siteConfig.pagination;
  const visible = entries.slice((page - 1) * pageSize, page * pageSize);
  const source = await loadSource();
  const posts = 'loadPreviews' in source ? await source.loadPreviews(visible) : visible;
  return { posts, totalPages: Math.ceil(entries.length / pageSize) };
}

export async function getSearchPosts() {
  const source = await loadSource();
  if ('loadSearchPosts' in source) return source.loadSearchPosts();
  return (await getHomepageData()).chronological;
}

export async function renderPostContent(post: PostItem, routes: ContentRoutes) {
  const source = await loadSource();
  return source.renderPost(post, routes);
}

export async function renderPageContent(id: string, routes: ContentRoutes) {
  const source = await loadSource();
  return source.renderPage(id, routes);
}
