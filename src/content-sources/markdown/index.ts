/**
 * Markdown 内容源统一导出入口。
 */

export { resolveMenus } from './menus';
export { getAdjacentPosts, getMarkdownPosts } from './posts';
export { getMarkdownHomepageData, getMarkdownSidebarData } from './stats';
export { buildTaxonomyIndex } from './taxonomy';
export type {
  AdjacentPosts,
  HomepageData,
  HomepageStats,
  NormalizedPost,
  PostItem,
  ResolvedMenuLink,
  ResolvedNavMenuItem,
  SidebarData,
  SiteStats,
  TaxonomyItem,
  TaxonomyRef,
  TaxonomyTerm,
} from './types';
