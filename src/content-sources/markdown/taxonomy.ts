/**
 * 分类与标签单源聚合模块：在单次遍历中完成名称归一化、Slug 冲突消解与文章路由回填。
 */

import { slugify } from '@/utils';

import type { PostItem, TaxonomyItem, TaxonomyRef } from './types';

/**
 * 分类与标签聚合索引结果。
 */
export interface TaxonomyIndexResult {
  /** 按文章数降序、名称升序排列的分类列表 */
  categories: TaxonomyItem[];
  /** 按文章数降序、名称升序排列的标签列表 */
  tags: TaxonomyItem[];
}

interface MutableTaxonomyBucket {
  name: string;
  slug: string;
  href: string;
  posts: PostItem[];
}

/**
 * 按首见展示名称合并大小写与空白差异，并为任何剩余的 Slug 碰撞分配递增后缀（`-2`、`-3`...）。
 */
function resolveTaxonomyBuckets(
  posts: PostItem[],
  routePrefix: 'categories' | 'tags',
  readNames: (post: PostItem) => string[],
  assignRefs: (post: PostItem, refs: TaxonomyRef[]) => void,
): TaxonomyItem[] {
  const byKey = new Map<string, MutableTaxonomyBucket>();
  const usedSlugs = new Set<string>();

  for (const post of posts) {
    const rawNames = readNames(post);
    const seenKeysInPost = new Set<string>();
    const refsForPost: TaxonomyRef[] = [];

    for (const rawName of rawNames) {
      const displayName = rawName.trim();
      if (!displayName) {
        continue;
      }

      const canonicalKey = displayName.toLowerCase();
      if (seenKeysInPost.has(canonicalKey)) {
        continue;
      }
      seenKeysInPost.add(canonicalKey);

      let bucket = byKey.get(canonicalKey);
      if (!bucket) {
        const baseSlug = slugify(displayName);
        let candidateSlug = baseSlug;
        let suffix = 2;
        while (usedSlugs.has(candidateSlug)) {
          candidateSlug = `${baseSlug}-${suffix}`;
          suffix += 1;
        }
        usedSlugs.add(candidateSlug);

        bucket = {
          name: displayName,
          slug: candidateSlug,
          href: `/${routePrefix}/${candidateSlug}`,
          posts: [],
        };
        byKey.set(canonicalKey, bucket);
      }

      bucket.posts.push(post);
      refsForPost.push({
        name: bucket.name,
        slug: bucket.slug,
        href: bucket.href,
      });
    }

    assignRefs(post, refsForPost);
  }

  return Array.from(byKey.values())
    .map((bucket) => ({
      name: bucket.name,
      slug: bucket.slug,
      href: bucket.href,
      count: bucket.posts.length,
      posts: bucket.posts,
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'zh-CN'));
}

/**
 * 为全部文章构建单源分类与标签索引，并回填每篇文章的 `categoryItems`、`tagItems` 与最终 `href`。
 */
export function buildTaxonomyIndex(posts: PostItem[]): TaxonomyIndexResult {
  const categories = resolveTaxonomyBuckets(
    posts,
    'categories',
    (post) => (post.categories.length > 0 ? post.categories : ['未分类']),
    (post, refs) => {
      const primary = refs[0] ?? {
        name: '未分类',
        slug: '未分类',
        href: '/categories/未分类',
      };
      post.categoryItems = refs;
      post.categories = refs.map((item) => item.name);
      post.primaryCategory = primary.name;
      post.categorySlug = primary.slug;
      post.href = `/${post.categorySlug}/${post.dateSegment}/${post.slug}`;
    },
  );

  const tags = resolveTaxonomyBuckets(
    posts,
    'tags',
    (post) => post.tags,
    (post, refs) => {
      post.tagItems = refs;
      post.tags = refs.map((item) => item.name);
    },
  );

  return { categories, tags };
}
