/** Markdown 插件按解析、短代码展开、目录提取和媒体处理的顺序运行。 */
import { rehypeHeadingIds, unified, type RehypePlugins } from '@astrojs/markdown-remark';
import type { AstroUserConfig } from 'astro';
import { slug } from 'github-slugger';
import type { Root } from 'hast';
import rehypeKatex from 'rehype-katex';
import rehypeRaw from 'rehype-raw';
import remarkMath from 'remark-math';

import { resolveCodeThemes } from '../src/config/code-themes.ts';
import type { SiteConfig } from '../src/config/schema.ts';
import { rehypeArticleMetadata } from '../src/content-sources/pipeline/article-metadata.ts';
import { wrapTables } from '../src/content-sources/pipeline/hast.ts';
import { createHighlight } from '../src/content-sources/pipeline/shiki.ts';
import { rehypeArticle } from '../src/content-sources/pipeline/rehype-article.ts';
import { argonCodeblockTransformer } from '../src/content-sources/pipeline/rehype-codeblock.ts';
import { rehypeArticleMedia } from '../src/content-sources/pipeline/rehype-media.ts';
import { markdownAnchors } from '../src/content-sources/pipeline/rehype-headings.ts';
import { createRenderContext } from '../src/content-sources/pipeline/render-settings.ts';
import { remarkArgonShortcodes } from '../src/content-sources/pipeline/shortcodes/index.ts';

/** 显式注册 Astro 的默认插件，让 unified 在这里执行一次，避免它在最后覆盖公开目录。 */
function markdownHeadings(): RehypePlugins {
  const outlines = new WeakMap<Root, ReturnType<typeof markdownAnchors>>();
  return [
    () => (tree) => { outlines.set(tree, markdownAnchors(tree)); },
    rehypeHeadingIds,
    () => (tree, file) => {
      const outline = outlines.get(tree)!;
      (file.data.astro ??= {}).headings = outline(slug);
    },
  ];
}

export async function markdownConfig(
  config: SiteConfig,
  themes?: Awaited<ReturnType<typeof resolveCodeThemes>>,
): Promise<AstroUserConfig['markdown']> {
  const render = createRenderContext(config);
  const codeThemes = themes ?? await resolveCodeThemes(render.codePalettes);
  const highlight = createHighlight(codeThemes);
  return {
    syntaxHighlight: render.codeHighlight ? 'shiki' : false,
    processor: unified({
      smartypants: false,
      remarkRehype: { footnoteLabel: render.t('脚注'), footnoteBackLabel: render.footnoteBackLabel },
      remarkPlugins: [remarkArgonShortcodes, ...(render.math ? [remarkMath] : [])],
      rehypePlugins: [
        ...(render.math ? [rehypeKatex] : []), rehypeRaw, () => rehypeArticle(render), () => wrapTables,
        ...markdownHeadings(), () => rehypeArticleMedia(highlight, render),
        () => rehypeArticleMetadata(render),
      ],
    }),
    shikiConfig: {
      themes: codeThemes,
      defaultColor: false,
      transformers: render.codeStyle ? [argonCodeblockTransformer(render)] : [],
    },
  };
}
