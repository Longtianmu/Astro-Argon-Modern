/** 内容源、路由和组件共用的数据结构。 */
import type { DisplayOptions, SiteConfig } from '@/config/schema';
import type { ReadingMetrics } from '@/utils/text';

/** WordPress 提供固定别名（slug），Markdown 按词条名称生成。 */
export interface Term {
  name: string;
  slug?: string;
  description?: string;
  sourceId?: number;
  sourceUrl?: string;
}

export interface TaxonomyRef extends Term {
  /** 系统补出的分类只有 slug 稳定，显示名会随站点语言变化。 */
  fallback?: true;
  slug: string;
  href: string;
}

export interface SourcePost {
  /** 用于读取正文的源内标识（Markdown 文件移动路径后会变化）。 */
  id: string;
  /** 永久文章 ID，本地开发预览尚未生成时可为空。 */
  articleId?: string;
  /** 未进行 URL 编码的文章 slug */
  slug: string;
  title: string;
  author?: string;
  display?: DisplayOptions;
  publishedAt: Date;
  updatedAt?: Date;
  excerpt: string;
  cover?: string;
  coverSrcset?: string;
  categories: Term[];
  /** 父级归档也收录本篇，但不把继承关系显示为作者直接指定的分类。 */
  categoryAncestors?: Term[];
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
  categoryAncestors?: TaxonomyRef[];
  tags: TaxonomyRef[];
  dateSegment: string;
  href: string;
}

/** 独立页面只在索引里保存路由，正文按需加载。 */
export interface PageItem {
  id: string;
  sourceUrl?: string;
  frontPage?: boolean;
  updatedAt?: Date;
  href: string;
}

/** Pagefind 和 JSON 搜索索引共享的可序列化卡片字段。 */
type CardLink = Pick<TaxonomyRef, 'name' | 'href'>;
export interface SearchCard {
  cardStyle: SiteConfig['posts']['cardStyle'];
  showExcerpt: boolean;
  excerptLines: number;
  tags?: CardLink[];
  visible: {
    id: SiteConfig['posts']['metaOrder'][number];
    icon: string;
    text: string;
    links?: CardLink[];
  }[];
  split: number;
  simpleMeta: boolean;
  dateTitle?: string;
  date?: string;
  pinned?: boolean;
}

/** 独立页与文章共用搜索结果展示，独立页不参与文章排序、归档和统计。 */
export interface SearchEntry {
  card?: SearchCard;
  type: 'post' | 'page';
  articleId?: string;
  cover?: string;
  title: string;
  href: string;
  excerpt: string;
  plainText: string;
  date: string;
  categories: string[];
  tags: string[];
}

export type SearchPage = Pick<SearchEntry, 'title' | 'href' | 'excerpt' | 'plainText' | 'cover' | 'card'>;

export interface TaxonomyItem extends TaxonomyRef {
  /** 关联的文章数量（与 `posts.length` 保持一致） */
  count: number;
  posts: PostItem[];
}

/** 顶栏和侧栏共用的菜单项。纯分组可以省略链接。 */
export interface ResolvedNavMenuItem {
  label: string;
  href?: string;
  icon?: string;
  external?: boolean;
  children?: ResolvedNavMenuItem[];
}

export interface SiteStats {
  postCount: number;
  categoryCount: number;
  tagCount: number;
}

export type TaxonomySummary = Pick<TaxonomyItem, 'name' | 'href' | 'count'>;
export type RecentPost = Pick<PostItem, 'title' | 'href' | 'dateSegment'>;

export interface SidebarData {
  stats: SiteStats;
  /** 按文章数降序排列 */
  categories: TaxonomySummary[];
  /** 按文章数降序排列 */
  tags: TaxonomySummary[];
  /** 按发布时间倒序排列，数量由站点设置决定 */
  recentPosts: RecentPost[];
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

export interface AdjacentPosts {
  /** 时间顺序上更早的一篇文章（对应上一篇） */
  prev?: PostItem;
  /** 时间顺序上更新的一篇文章（对应下一篇） */
  next?: PostItem;
}
