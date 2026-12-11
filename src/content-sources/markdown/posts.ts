/**
 * Markdown 文章查询、单次文本处理、路由冲突校验、正文渲染与上下篇导航模块。
 */

import { getCollection, render } from 'astro:content';

import {
  buildExcerptFromPlain,
  computeReadingMetricsFromPlain,
  formatDate,
  slugify,
  stripMarkdown,
} from '@/utils';

import { buildTaxonomyIndex } from './taxonomy';
import type { AdjacentPosts, PostItem } from './types';

/**
 * 统一文章时间排序比较器：`publishedAt` 降序，同时间按 `id` 升序。
 */
export function comparePostsByDateDesc(a: PostItem, b: PostItem): number {
  const timeDiff = b.publishedAt.getTime() - a.publishedAt.getTime();
  if (timeDiff !== 0) {
    return timeDiff;
  }
  return a.id.localeCompare(b.id);
}

/**
 * 首页与列表页排序比较器：置顶文章优先，其次按 `publishedAt` 降序、`id` 升序。
 */
export function comparePostsForFeed(a: PostItem, b: PostItem): number {
  if (a.pinned !== b.pinned) {
    return a.pinned ? -1 : 1;
  }
  return comparePostsByDateDesc(a, b);
}

/**
 * 校验所有文章的最终路由 `href` 是否唯一，存在碰撞时在构建期直接报错。
 */
function assertUniquePostUrls(posts: PostItem[]): void {
  const seenByHref = new Map<string, PostItem>();

  for (const post of posts) {
    const existing = seenByHref.get(post.href);
    if (existing) {
      throw new Error(
        `检测到重复的文章路由 "${post.href}"：文章 "${existing.id}" 与 "${post.id}" 生成了相同路径，请修改文件名或 Frontmatter 中的 slug。`,
      );
    }
    seenByHref.set(post.href, post);
  }
}

/**
 * 读取并标准化全部 Markdown 文章，按置顶优先、发布时间倒序、ID 升序排列。
 */
export async function getMarkdownPosts(): Promise<PostItem[]> {
  const entries = await getCollection('posts');

  const posts: PostItem[] = entries
    .map((entry) => {
      const body = entry.body ?? '';
      const plainText = stripMarkdown(body);
      const { wordCount, readingMinutes } = computeReadingMetricsFromPlain(plainText);
      const id = entry.id.replace(/\.md$/i, '');
      const slug = entry.data.slug
        ? slugify(entry.data.slug)
        : id.split('/').pop() || id;
      const dateSegment = formatDate(entry.data.publishedAt);
      const primaryCategory = entry.data.categories[0] || '未分类';

      return {
        id,
        slug,
        title: entry.data.title,
        publishedAt: entry.data.publishedAt,
        updatedAt: entry.data.updatedAt,
        excerpt: entry.data.excerpt ?? buildExcerptFromPlain(plainText),
        plainText,
        cover: entry.data.cover,
        categories: entry.data.categories,
        categoryItems: [],
        primaryCategory,
        categorySlug: '',
        dateSegment,
        tags: entry.data.tags,
        tagItems: [],
        pinned: entry.data.pinned,
        wordCount,
        readingMinutes,
        href: '',
        entry,
      };
    })
    .sort(comparePostsForFeed);

  buildTaxonomyIndex(posts);
  assertUniquePostUrls(posts);

  return posts;
}

/**
 * 通过单次按时间排序遍历，生成以 `post.id` 为键的上下篇导航映射表。
 */
export function getMarkdownAdjacentPostsMap(
  posts: PostItem[],
): Map<string, AdjacentPosts> {
  const chronological = [...posts].sort(comparePostsByDateDesc);
  const adjacentMap = new Map<string, AdjacentPosts>();

  for (let index = 0; index < chronological.length; index += 1) {
    const current = chronological[index];
    adjacentMap.set(current.id, {
      next: index > 0 ? chronological[index - 1] : undefined,
      prev: index < chronological.length - 1 ? chronological[index + 1] : undefined,
    });
  }

  return adjacentMap;
}

/**
 * 根据文章唯一 `postId` 获取按发布时间排序的上一篇与下一篇文章。
 * 可传入已获取的 `existingPosts` 以避免重复读取集合。
 */
export async function getAdjacentPosts(
  postId: string,
  existingPosts?: PostItem[],
): Promise<AdjacentPosts> {
  const posts = existingPosts ?? (await getMarkdownPosts());
  return getMarkdownAdjacentPostsMap(posts).get(postId) ?? {};
}

/**
 * 渲染单篇 Markdown 文章正文与标题目录数据。
 */
export async function renderMarkdownPostContent(post: PostItem) {
  return render(post.entry);
}
