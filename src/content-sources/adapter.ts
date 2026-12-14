/** 构建仅加载选中的内容源。两种载体均保留正文目录和阅读信息。 */
import type { RenderResult } from 'astro:content';
import type { ContentIndex, ContentRoutes, PageItem, PostItem, SearchPage, SourcePost } from './types';

export type ArticleBody = Pick<RenderResult, 'Content'> | { html: string };

type RenderedArticle = ArticleBody & Pick<RenderResult, 'headings'> & Pick<SourcePost, 'excerpt' | 'metrics'> & {
  hasMath: boolean;
};
type RenderedPost = RenderedArticle & { post: PostItem; related?: PostItem[] };
type RenderedPage = RenderedArticle & Pick<SourcePost, 'title' | 'author' | 'cover' | 'coverSrcset' | 'display' | 'updatedAt'> & {
  publishedAt?: Date;
};

/** 本地全文已在索引中，远程按需批量获取并单独处理独立页故障。 */
type SearchSource = {
  loadSearchPosts?: never;
  loadSearchPages(pages: PageItem[]): Promise<SearchPage[]>;
} | {
  loadSearchPosts(): Promise<PostItem[]>;
  loadSearchPages(): Promise<SearchPage[]>;
};

export type ContentSourceAdapter = SearchSource & {
  loadIndex(options?: { includeDrafts?: boolean }): Promise<ContentIndex>;
  loadPublicationIndex?(includePages: boolean): Promise<ContentRoutes>;
  loadPreviews?(posts: PostItem[]): Promise<PostItem[]>;
  /** 版本变化返回 null，调用者用新索引重试。 */
  renderPost(post: PostItem, data: ContentRoutes, related: PostItem[]): Promise<RenderedPost | null>;
  renderPage(id: string, data: ContentRoutes): Promise<RenderedPage | null | undefined>;
};
