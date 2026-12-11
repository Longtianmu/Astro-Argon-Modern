/**
 * Markdown 内容源的数据类型定义模块。
 */

import type { CollectionEntry } from 'astro:content';

/**
 * 标准化后的文章数据结构，供列表页、详情页与归档页统一消费。
 */
export interface PostItem {
  /** Astro 内容集合条目的原始 ID */
  id: string;
  /** 去除 `.md` 后缀的文章路由标识 */
  slug: string;
  /** 文章标题 */
  title: string;
  /** 发布时间 */
  publishedAt: Date;
  /** 最近更新时间 */
  updatedAt?: Date;
  /** 文章摘要 */
  excerpt: string;
  /** 封面图 URL */
  cover?: string;
  /** 所属分类列表 */
  categories: string[];
  /** 文章标签列表 */
  tags: string[];
  /** 是否置顶 */
  pinned: boolean;
  /** 文章总字数 */
  wordCount: number;
  /** 预估阅读分钟数 */
  readingMinutes: number;
  /** 文章详情页链接路径 */
  href: string;
  /** 原始 Astro 内容集合条目 */
  entry: CollectionEntry<'posts'>;
}

/**
 * 分类或标签统计项。
 */
export interface TaxonomyItem {
  /** 分类或标签名称 */
  name: string;
  /** URL 友好的规范化标识 */
  slug: string;
  /** 关联的文章数量 */
  count: number;
}

/**
 * 站点内容总体统计数据。
 */
export interface SiteStats {
  /** 文章总数 */
  postCount: number;
  /** 分类总数 */
  categoryCount: number;
  /** 标签总数 */
  tagCount: number;
}

/**
 * 侧边栏所需的汇总数据。
 */
export interface SidebarData {
  /** 站点文章、分类与标签数量统计 */
  stats: SiteStats;
  /** 按文章数降序排列的分类列表 */
  categories: TaxonomyItem[];
  /** 按文章数降序排列的标签列表 */
  tags: TaxonomyItem[];
  /** 按发布时间倒序排列的近期文章（最多 5 篇） */
  recentPosts: PostItem[];
}

/**
 * 首页渲染所需的完整数据，包含全部文章与侧边栏汇总信息。
 */
export interface HomepageData extends SidebarData {
  /** 排序后的文章列表（置顶优先，其次按发布时间倒序） */
  posts: PostItem[];
}

/**
 * 文章详情页上下篇导航数据。
 */
export interface AdjacentPosts {
  /** 时间上较早的一篇文章（对应上一篇） */
  prev?: PostItem;
  /** 时间上较新的一篇文章（对应下一篇） */
  next?: PostItem;
}

/**
 * 兼容旧引用的文章类型别名。
 * @deprecated 请改用 `PostItem`。
 */
export type NormalizedPost = PostItem;

/**
 * 兼容旧引用的分类/标签类型别名。
 * @deprecated 请改用 `TaxonomyItem`。
 */
export type TaxonomyTerm = TaxonomyItem;

/**
 * 兼容旧引用的站点统计类型别名。
 * @deprecated 请改用 `SiteStats`。
 */
export type HomepageStats = SiteStats;
