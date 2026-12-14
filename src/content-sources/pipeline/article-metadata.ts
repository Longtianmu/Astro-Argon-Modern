/** Astro 将渲染期 frontmatter 写入集合缓存。私有字段只加到副本上，保留作者传入的对象。 */
import type { ReadingCounts } from '../../utils/text.ts';

interface ArticleMetadata {
  sourceCounts: ReadingCounts;
  firstImage?: string;
}

export function withArticleMetadata<T extends object>(fields: T, article: ArticleMetadata) {
  return { ...fields, __argon: article };
}

export function readArticleMetadata(metadata?: Record<string, unknown>) {
  const fields = metadata?.frontmatter as { __argon?: ArticleMetadata } | undefined;
  return fields?.__argon;
}
