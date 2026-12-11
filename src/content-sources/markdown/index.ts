/**
 * Markdown 内容源统一导出入口。
 */

export { resolveMenus } from './menus';
export {
  comparePostsByDateDesc,
  comparePostsForFeed,
  getAdjacentPosts,
  getMarkdownAdjacentPostsMap,
  getMarkdownPosts,
  renderMarkdownPostContent,
} from './posts';
export {
  getMarkdownHomepageData,
  getMarkdownSidebarData,
  getMarkdownTaxonomyIndex,
} from './stats';
export { buildTaxonomyIndex, type TaxonomyIndexResult } from './taxonomy';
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
