/**
 * Markdown 文章查询与上下篇导航模块。
 */

import { getCollection } from 'astro:content';

import { buildExcerpt, computeReadingMetrics } from '@/utils';

import type { AdjacentPosts, PostItem } from './types';

/**
 * 读取并标准化全部 Markdown 文章，按置顶优先、发布时间倒序排列。
 */
export async function getMarkdownPosts(): Promise<PostItem[]> {
  const entries = await getCollection('posts');

  return entries
    .map((entry) => {
      const body = entry.body ?? '';
      const { wordCount, readingMinutes } = computeReadingMetrics(body);
      const slug = entry.id.replace(/\.md$/i, '');

      return {
        id: entry.id,
        slug,
        title: entry.data.title,
        publishedAt: entry.data.publishedAt,
        updatedAt: entry.data.updatedAt,
        excerpt: entry.data.excerpt ?? buildExcerpt(body),
        cover: entry.data.cover,
        categories: entry.data.categories,
        tags: entry.data.tags,
        pinned: entry.data.pinned,
        wordCount,
        readingMinutes,
        href: `/posts/${slug}`,
        entry,
      };
    })
    .sort((a, b) => {
      if (a.pinned !== b.pinned) {
        return a.pinned ? -1 : 1;
      }
      return b.publishedAt.getTime() - a.publishedAt.getTime();
    });
}

/**
 * 根据文章 `slug` 获取按发布时间排序的上一篇与下一篇文章。
 * 可传入已获取的 `existingPosts` 以避免重复读取集合。
 */
export async function getAdjacentPosts(
  slug: string,
  existingPosts?: PostItem[],
): Promise<AdjacentPosts> {
  const posts = existingPosts ?? (await getMarkdownPosts());
  const chronological = [...posts].sort(
    (a, b) => b.publishedAt.getTime() - a.publishedAt.getTime(),
  );
  const index = chronological.findIndex((post) => post.slug === slug);

  if (index === -1) {
    return {};
  }

  return {
    next: index > 0 ? chronological[index - 1] : undefined,
    prev: index < chronological.length - 1 ? chronological[index + 1] : undefined,
  };
}
