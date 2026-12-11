/**
 * Markdown 站点统计、侧边栏聚合与首页数据模块。
 */

import siteConfig from '@/config';

import { resolveMenus } from './menus';
import { getMarkdownPosts } from './posts';
import { buildTaxonomyIndex } from './taxonomy';
import type { HomepageData, PostItem, SidebarData } from './types';

/**
 * 聚合侧边栏所需的站点统计、分类列表、标签列表、近期文章与解析后的导航菜单。
 * 可传入已获取的 `existingPosts` 以避免重复读取集合。
 */
export async function getMarkdownSidebarData(
  existingPosts?: PostItem[],
): Promise<SidebarData> {
  const posts = existingPosts ?? (await getMarkdownPosts());
  const { categories, tags } = buildTaxonomyIndex(posts);
  const recentPosts = [...posts]
    .sort((a, b) => {
      const timeDiff = b.publishedAt.getTime() - a.publishedAt.getTime();
      if (timeDiff !== 0) {
        return timeDiff;
      }
      return a.id.localeCompare(b.id);
    })
    .slice(0, 5);

  const menus = resolveMenus(siteConfig, posts, categories, tags);

  return {
    stats: {
      postCount: posts.length,
      categoryCount: categories.length,
      tagCount: tags.length,
    },
    categories,
    tags,
    recentPosts,
    menus,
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
