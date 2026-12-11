/**
 * Markdown 站点统计、侧边栏聚合与首页数据模块。
 */

import { slugify } from '@/utils';

import { getMarkdownPosts } from './posts';
import type { HomepageData, PostItem, SidebarData, TaxonomyItem } from './types';

/**
 * 将名称计数表转换为按文章数降序、名称升序排列的分类/标签列表。
 */
function buildTaxonomyList(counts: Map<string, number>): TaxonomyItem[] {
  return Array.from(counts.entries())
    .map(([name, count]) => ({ name, slug: slugify(name), count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'));
}

/**
 * 聚合侧边栏所需的站点统计、分类列表、标签列表与近期文章。
 * 可传入已获取的 `existingPosts` 以避免重复读取集合。
 */
export async function getMarkdownSidebarData(
  existingPosts?: PostItem[],
): Promise<SidebarData> {
  const posts = existingPosts ?? (await getMarkdownPosts());
  const categoryCounts = new Map<string, number>();
  const tagCounts = new Map<string, number>();

  for (const post of posts) {
    for (const category of post.categories) {
      categoryCounts.set(category, (categoryCounts.get(category) ?? 0) + 1);
    }
    for (const tag of post.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }

  const categories = buildTaxonomyList(categoryCounts);
  const tags = buildTaxonomyList(tagCounts);
  const recentPosts = [...posts]
    .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime() || a.slug.localeCompare(b.slug))
    .slice(0, 5);

  return {
    stats: {
      postCount: posts.length,
      categoryCount: categories.length,
      tagCount: tags.length,
    },
    categories,
    tags,
    recentPosts,
  };
}

/**
 * 获取首页渲染所需的完整数据，包含排序后的全部文章与侧边栏聚合数据。
 */
export async function getMarkdownHomepageData(): Promise<HomepageData> {
  const posts = await getMarkdownPosts();
  const sidebar = await getMarkdownSidebarData(posts);

  return {
    posts,
    ...sidebar,
  };
}
