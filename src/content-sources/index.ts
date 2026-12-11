/**
 * 站点内容源统一门面模块：根据 `siteConfig.contentSource` 分发至对应内容适配器，
 * 避免页面与 UI 组件直接硬编码依赖具体的 Markdown 或 WordPress 实现。
 */

import siteConfig from '@/config';

import {
  getAdjacentPosts as getMarkdownAdjacentPosts,
  getMarkdownHomepageData,
  getMarkdownPosts,
  getMarkdownSidebarData,
  type AdjacentPosts,
  type HomepageData,
  type PostItem,
  type ResolvedMenuLink,
  type ResolvedNavMenuItem,
  type SidebarData,
  type SiteStats,
  type TaxonomyItem,
  type TaxonomyRef,
} from './markdown';

export type {
  AdjacentPosts,
  HomepageData,
  PostItem,
  ResolvedMenuLink,
  ResolvedNavMenuItem,
  SidebarData,
  SiteStats,
  TaxonomyItem,
  TaxonomyRef,
};

function assertSupportedContentSource(): void {
  if (siteConfig.contentSource === 'wordpress') {
    throw new Error(
      'WordPress 内容源适配器尚未实现，请在 src/config/site.config.ts 中将 contentSource 设为 "markdown"。',
    );
  }
}

/** 获取排序后的全部文章列表 */
export async function getPosts(): Promise<PostItem[]> {
  assertSupportedContentSource();
  return getMarkdownPosts();
}

/** 获取侧边栏所需的站点统计、分类、标签与近期文章 */
export async function getSidebarData(existingPosts?: PostItem[]): Promise<SidebarData> {
  assertSupportedContentSource();
  return getMarkdownSidebarData(existingPosts);
}

/** 获取首页与归档页所需的完整聚合数据 */
export async function getHomepageData(): Promise<HomepageData> {
  assertSupportedContentSource();
  return getMarkdownHomepageData();
}

/** 根据文章唯一 `postId` 获取上一篇与下一篇文章引用 */
export async function getAdjacentPosts(
  postId: string,
  existingPosts?: PostItem[],
): Promise<AdjacentPosts> {
  assertSupportedContentSource();
  return getMarkdownAdjacentPosts(postId, existingPosts);
}
