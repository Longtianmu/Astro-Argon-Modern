/**
 * Markdown 内容源的数据类型定义模块。
 */

import type { CollectionEntry } from 'astro:content';

/**
 * 规范化后的分类或标签引用，用于文章卡片、详情页与链接渲染。
 */
export interface TaxonomyRef {
  /** 分类或标签展示名称 */
  name: string;
  /** URL 友好的唯一规范化标识 */
  slug: string;
  /** 对应的归档路由地址（如 `/categories/...` 或 `/tags/...`） */
  href: string;
}

/**
 * 标准化后的文章数据结构，供列表页、详情页、搜索与归档页统一消费。
 */
export interface PostItem {
  /** Astro 内容集合条目的唯一相对路径 ID（去除 `.md` 后缀） */
  id: string;
  /** 文章路由短名（优先取 Frontmatter `slug`，否则取文件名） */
  slug: string;
  /** 文章标题 */
  title: string;
  /** 发布时间 */
  publishedAt: Date;
  /** 最近更新时间 */
  updatedAt?: Date;
  /** 文章摘要 */
  excerpt: string;
  /** 去除 Markdown 标记后的纯文本正文，供客户端兜底搜索使用 */
  plainText: string;
  /** 封面图 URL */
  cover?: string;
  /** 所属分类名称列表 */
  categories: string[];
  /** 规范化后的分类引用列表 */
  categoryItems: TaxonomyRef[];
  /** 主分类名称（取第一个分类，默认为“未分类”） */
  primaryCategory: string;
  /** 主分类 URL 规范化标识 */
  categorySlug: string;
  /** 发布日期路径片段（`YYYY-MM-DD`） */
  dateSegment: string;
  /** 文章标签名称列表 */
  tags: string[];
  /** 规范化后的标签引用列表 */
  tagItems: TaxonomyRef[];
  /** 是否置顶 */
  pinned: boolean;
  /** 文章总字数 */
  wordCount: number;
  /** 预估阅读分钟数 */
  readingMinutes: number;
  /** 文章详情页链接路径（`/${categorySlug}/${dateSegment}/${slug}`） */
  href: string;
  /** 原始 Astro 内容集合条目 */
  entry: CollectionEntry<'posts'>;
}

/**
 * 分类或标签统计项，关联其下属全部文章。
 */
export interface TaxonomyItem extends TaxonomyRef {
  /** 关联的文章数量（与 `posts.length` 保持一致） */
  count: number;
  /** 该分类或标签下属的文章列表 */
  posts: PostItem[];
}

/**
 * 解析后的导航链接项。
 */
export interface ResolvedMenuLink {
  /** 菜单显示文本 */
  label: string;
  /** 解析后的目标路由或外链地址 */
  href: string;
  /** 可选图标类名 */
  icon?: string;
  /** 是否为外部链接 */
  external?: boolean;
}

/**
 * 解析后的顶部导航栏菜单项（支持可选链接与下拉子菜单）。
 */
export interface ResolvedNavMenuItem {
  /** 菜单显示文本 */
  label: string;
  /** 可选目标路由或外链地址（纯分组下拉菜单可省略） */
  href?: string;
  /** 可选图标类名 */
  icon?: string;
  /** 是否为外部链接 */
  external?: boolean;
  /** 下拉子菜单列表 */
  children?: ResolvedMenuLink[];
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
 * 侧边栏与全局导航所需的汇总数据。
 */
export interface SidebarData {
  /** 站点文章、分类与标签数量统计 */
  stats: SiteStats;
  /** 按文章数降序排列的分类列表 */
  categories: TaxonomyItem[];
  /** 按文章数降序排列的标签列表 */
  tags: TaxonomyItem[];
  /** 按发布时间倒序排列的最近文章（最多 5 篇） */
  recentPosts: PostItem[];
  /** 解析后的顶部导航栏与左侧边栏菜单 */
  menus: {
    navbar: ResolvedNavMenuItem[];
    leftbar: ResolvedMenuLink[];
  };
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
  /** 时间顺序上更早的一篇文章（对应上一篇） */
  prev?: PostItem;
  /** 时间顺序上更新的一篇文章（对应下一篇） */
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
