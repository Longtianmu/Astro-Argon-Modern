/** 内容源、路由和组件共用的数据结构。 */
import type { ReadingMetrics } from '@/utils/text';

/** WordPress 提供固定短名，Markdown 按词条名称生成。 */
export interface Term {
  name: string;
  slug?: string;
  sourceUrl?: string;
}

export interface TaxonomyRef extends Term {
  slug: string;
  href: string;
}

export interface SourcePost {
  /** 内容源内的唯一标识，独立于公开路由 */
  id: string;
  /** 未进行 URL 编码的文章短名 */
  slug: string;
  title: string;
  publishedAt: Date;
  updatedAt?: Date;
  excerpt: string;
  cover?: string;
  categories: Term[];
  tags: Term[];
  pinned: boolean;
  /** 供全文检索使用，远程元数据索引省略此字段 */
  plainText?: string;
  metrics?: ReadingMetrics;
  /** 用于解析正文中的站内链接 */
  sourceUrl?: string;
}

/** 已生成站内链接的文章。 */
export interface PostItem extends SourcePost {
  categories: TaxonomyRef[];
  tags: TaxonomyRef[];
  dateSegment: string;
  href: string;
}

/** 已发布独立页面的源地址和站内路由。 */
export interface PageItem {
  id: string;
  sourceUrl: string;
  href: string;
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
  children?: ResolvedNavMenuItem[];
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
    brandText?: string;
    navbar: ResolvedNavMenuItem[];
    leftbar: ResolvedNavMenuItem[];
  };
}

/**
 * 首页渲染所需的完整数据，包含全部文章与侧边栏汇总信息。
 */
export interface HomepageData extends SidebarData {
  /** 远程独立页面，仅加载路由信息。 */
  pages?: PageItem[];
  /** 排序后的文章列表（置顶优先，其次按发布时间倒序） */
  posts: PostItem[];
  /** 按时间倒序排列，供归档和上下篇导航使用 */
  chronological: PostItem[];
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
