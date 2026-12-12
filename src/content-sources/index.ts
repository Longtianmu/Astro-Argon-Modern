/** 内容入口。页面只消费标准文章和索引，正文由对应的内容源按需渲染。 */
import siteConfig from '@/config';

import { resolveMenus } from './menus';
import { groupByTerm, resolvePosts } from './taxonomy';
import type { HomepageData, PostItem } from './types';

export type * from './types';

function loadSource() {
  return import.meta.env.WORDPRESS ? import('./wordpress') : import('./markdown');
}

export async function getPosts(includeBody = false): Promise<PostItem[]> {
  const source = await loadSource();
  return resolvePosts(await source.loadPosts(includeBody));
}

export async function getHomepageData(): Promise<HomepageData> {
  const source = await loadSource();
  const [entries, navigation] = await Promise.all([
    source.loadPosts(false),
    'loadNavigation' in source ? source.loadNavigation() : undefined,
  ]);
  const chronological = resolvePosts(entries).sort(
    (a, b) => b.publishedAt.getTime() - a.publishedAt.getTime() || a.id.localeCompare(b.id),
  );
  const posts = [...chronological].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  const categories = groupByTerm(posts, 'categories');
  const tags = groupByTerm(posts, 'tags');

  return {
    posts,
    chronological,
    pages: navigation?.pages,
    categories,
    tags,
    stats: {
      postCount: posts.length,
      categoryCount: categories.length,
      tagCount: tags.length,
    },
    recentPosts: chronological.slice(0, 5),
    menus: navigation?.resolveMenus(posts) ?? resolveMenus(siteConfig, posts, categories, tags),
  };
}

export async function getPostPreviews(posts: PostItem[]) {
  const source = await loadSource();
  return 'loadPreviews' in source ? source.loadPreviews(posts) : posts;
}

export async function renderPostContent(post: PostItem, data: HomepageData) {
  const source = await loadSource();
  return source.renderPost(post, data);
}
