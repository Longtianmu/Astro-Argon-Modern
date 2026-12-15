/** Astro 将渲染期 frontmatter 写入集合缓存。私有字段只加到副本上，保留作者传入的对象。 */
import type { Root } from 'hast';
import type { SiteConfig } from '../../config/schema.ts';
import { buildExcerptFromPlain, type ReadingMetrics } from '../../utils/text.ts';
import { firstArticleImage } from './hast.ts';
import { articleSummary } from './summary.ts';

interface ArticleMetadata {
  firstImage?: string;
  excerpt: string;
  plainText: string;
  metrics: ReadingMetrics;
}

type SummarySettings = Pick<SiteConfig['posts'], 'readingSpeed' | 'excerptShortcodes' | 'excerptLength'>;

/** 在代码、脚注和短代码处理完成后提取一次。此时 Astro 尚未替换本地图片路径。 */
export function rehypeArticleMetadata(settings: SummarySettings) {
  return (root: Root, file: { data: { astro?: { frontmatter?: Record<string, unknown> } } }) => {
    const astro = file.data.astro ??= {};
    const { excerptText, plainText, metrics } = articleSummary(root, settings, true);
    const article: ArticleMetadata = {
      firstImage: firstArticleImage(root),
      excerpt: buildExcerptFromPlain(excerptText, settings.excerptLength),
      plainText,
      metrics,
    };
    astro.frontmatter = { ...astro.frontmatter, __argon: article };
  };
}

export function readArticleMetadata(metadata?: Record<string, unknown>) {
  const fields = metadata?.frontmatter as { __argon?: ArticleMetadata } | undefined;
  return fields?.__argon;
}
