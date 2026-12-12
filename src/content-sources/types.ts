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
  coverSrcset?: string;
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

/** 独立页面只在索引里保存路由，正文按需加载。 */
export interface PageItem {
  id: string;
  sourceUrl?: string;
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

export type TaxonomySummary = Pick<TaxonomyItem, 'name' | 'href' | 'count'>;
export type RecentPost = Pick<PostItem, 'title' | 'href' | 'publishedAt'>;

/**
 * 侧边栏与全局导航所需的汇总数据。
 */
export interface SidebarData {
  /** 站点文章、分类与标签数量统计 */
  stats: SiteStats;
  /** 按文章数降序排列的分类列表 */
  categories: TaxonomySummary[];
  /** 按文章数降序排列的标签列表 */
  tags: TaxonomySummary[];
  /** 按发布时间倒序排列的最近文章（最多 5 篇） */
  recentPosts: RecentPost[];
  /** 解析后的顶部导航栏与左侧边栏菜单 */
  menus: {
    brandText?: string;
    navbar: ResolvedNavMenuItem[];
    leftbar: ResolvedNavMenuItem[];
  };
}

export interface ContentRoutes {
  posts: PostItem[];
  /** 远端页面索引暂时不可用时为 undefined。 */
  pages?: PageItem[];
}

export interface ContentIndex extends ContentRoutes {
  menus?: SidebarData['menus'];
}

/** 渲染列表所需的数据，文章按置顶和发布时间排序。 */
export interface HomepageData extends ContentRoutes {
  /** 仅包含展示字段，布局与侧栏无需持有完整文章或分类分组。 */
  sidebar: SidebarData;
  categories: TaxonomyItem[];
  tags: TaxonomyItem[];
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
