/**
 * 分类与标签单源聚合模块：在单次遍历中完成名称清洗、按字典序分配确定性 Slug 与文章路由回填。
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
 * 清洗并去重单篇文章的分类或标签名称列表。
 */
function sanitizeTermNames(rawNames: string[], defaultFallback?: string): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const rawName of rawNames) {
    const trimmed = rawName.trim();
    if (!trimmed) {
      continue;
    }
    const key = trimmed.toLowerCase();
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    cleaned.push(trimmed);
  }

  if (cleaned.length === 0 && defaultFallback) {
    cleaned.push(defaultFallback);
  }

  return cleaned;
}

/**
 * 先按规范名称字典序分配基础 Slug 与碰撞后缀（保证与文章置顶/发布时间无关），
 * 再填充每个词条关联的文章列表并回填文章上的引用数据。
 */
function resolveTaxonomyBuckets(
  posts: PostItem[],
  routePrefix: 'categories' | 'tags',
  readNames: (post: PostItem) => string[],
  defaultFallback: string | undefined,
  assignRefs: (post: PostItem, refs: TaxonomyRef[]) => void,
): TaxonomyItem[] {
  const perPostNames = posts.map((post) =>
    sanitizeTermNames(readNames(post), defaultFallback),
  );

  // 先收集全局词条（保留按词条字典序稳定后的首见展示名）
  const canonicalDisplayByKey = new Map<string, string>();
  for (const names of perPostNames) {
    for (const displayName of names) {
      const key = displayName.toLowerCase();
      if (!canonicalDisplayByKey.has(key)) {
        canonicalDisplayByKey.set(key, displayName);
      }
    }
  }

  // 按规范名称字典序排序后再分配 Slug 与冲突后缀 `-2`…，确保永久链接不随 pinned/publishedAt 漂移
  const sortedEntries = Array.from(canonicalDisplayByKey.entries()).sort((a, b) =>
    a[1].localeCompare(b[1], 'zh-CN'),
  );

  const byKey = new Map<string, MutableTaxonomyBucket>();
  const usedSlugs = new Set<string>();

  for (const [key, displayName] of sortedEntries) {
    const baseSlug = slugify(displayName);
    let candidateSlug = baseSlug;
    let suffix = 2;
    while (usedSlugs.has(candidateSlug)) {
      candidateSlug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }
    usedSlugs.add(candidateSlug);

    byKey.set(key, {
      name: displayName,
      slug: candidateSlug,
      href: `/${routePrefix}/${candidateSlug}`,
      posts: [],
    });
  }

  for (let i = 0; i < posts.length; i += 1) {
    const post = posts[i];
    const names = perPostNames[i];
    const refsForPost: TaxonomyRef[] = [];

    for (const displayName of names) {
      const bucket = byKey.get(displayName.toLowerCase());
      if (!bucket) {
        continue;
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
 * 为全部文章构建幂等的单源分类与标签索引，并回填每篇文章的 `categoryItems`、`tagItems` 与最终 `href`。
 */
export function buildTaxonomyIndex(posts: PostItem[]): TaxonomyIndexResult {
  const categories = resolveTaxonomyBuckets(
    posts,
    'categories',
    (post) => post.categories,
    '未分类',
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
    undefined,
    (post, refs) => {
      post.tagItems = refs;
      post.tags = refs.map((item) => item.name);
    },
  );

  return { categories, tags };
}
