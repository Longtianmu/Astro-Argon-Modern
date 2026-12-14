/** Markdown 插件按解析、短代码展开、目录提取和媒体处理的顺序运行。 */
import { rehypeHeadingIds, unified } from '@astrojs/markdown-remark';
import type { AstroUserConfig } from 'astro';
import rehypeKatex from 'rehype-katex';
import rehypeRaw from 'rehype-raw';
import remarkMath from 'remark-math';

import type { SiteConfig } from '../src/config/schema.ts';
import { wrapTables } from '../src/content-sources/pipeline/hast.ts';
import { codeThemes, highlight } from '../src/content-sources/pipeline/highlight.ts';
import { argonCodeblockTransformer, rehypeArticleMedia } from '../src/content-sources/pipeline/rehype-codeblock.ts';
import { rehypeHeadingOutline, rehypeRestoreArticle } from '../src/content-sources/pipeline/rehype-headings.ts';
import { renderSettings } from '../src/content-sources/pipeline/render-settings.ts';
import { rehypeArgonShortcodes, remarkArgonShortcodes } from '../src/content-sources/pipeline/shortcodes/index.ts';
import { footnoteBackLabel, t } from '../src/utils/i18n.ts';

export function markdownConfig(config: SiteConfig): AstroUserConfig['markdown'] {
  const render = renderSettings(config);
  return {
    syntaxHighlight: render.codeHighlight ? 'shiki' : false,
    processor: unified({
      smartypants: false,
      remarkRehype: { footnoteLabel: t('脚注'), footnoteBackLabel },
      remarkPlugins: [remarkArgonShortcodes, ...(render.math ? [remarkMath] : [])],
      rehypePlugins: [
        ...(render.math ? [rehypeKatex] : []), rehypeRaw, rehypeArgonShortcodes, () => wrapTables,
        rehypeHeadingOutline, rehypeHeadingIds, rehypeRestoreArticle, () => rehypeArticleMedia(highlight, render),
      ],
    }),
    shikiConfig: {
      themes: codeThemes,
      defaultColor: false,
      transformers: render.codeStyle ? [argonCodeblockTransformer(render)] : [],
    },
  };
}
