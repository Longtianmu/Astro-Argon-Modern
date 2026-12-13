/** Astro Content Collections 定义：本地 Markdown 文章与独立页面的校验规则。 */
import { statSync } from 'node:fs';

import { defineCollection, type SchemaContext } from 'astro:content';
import { glob, type Loader } from 'astro/loaders';
import { z } from 'astro/zod';

import { siteConfig } from './config';
import { displaySchema } from './config/schema';
import { postOptions } from './content-sources/display';
import { articleIdPattern } from './content-sources/article-id';
import { parsePostDate } from './utils/date';
import { decodeSegment, siteHref } from './utils/url';

const postDate = z.union([z.date(), z.string(), z.number()]).transform(parsePostDate).pipe(z.date());

function markdownFiles(base: string) {
  if (import.meta.env.WORDPRESS) return async () => [];
  const files = glob({
    pattern: '**/*.md',
    base,
    // 摘要、搜索和正文使用同一份预渲染 HTML，无需额外保留 Markdown 原文。
    retainBody: false,
    generateId: ({ entry }) => entry.replace(/\.md$/i, ''),
  });
  return {
    ...files,
    async load(context) {
      const directory = new URL(base, context.config.root);
      // 开发时允许创建目录。构建时文章目录必须存在，独立页面仍然可选。
      if (!context.watcher && !statSync(directory, { throwIfNoEntry: false })?.isDirectory()) {
        if (context.collection === 'posts') throw new Error(`找不到 Markdown 文章目录，请检查 markdown.postsDir：${base}`);
        return context.store.clear();
      }
      // glob 的 ID 相对于集合目录。切换目录后，同名文件属于新集合。
      if (context.meta.get('base') !== directory.href) {
        context.store.clear();
        context.meta.set('base', directory.href);
      }
      // 时间短代码与首图候选均在集合加载时确定，配置切换时需重新解析缓存条目。
      const settings = context.generateDigest({
        timeZone: siteConfig.site.timeZone,
        lang: siteConfig.site.lang,
        codeStyle: siteConfig.posts.codeStyle,
        codeHighlight: siteConfig.posts.codeHighlight,
        math: siteConfig.posts.math,
        codePalettes: siteConfig.posts.codePalettes,
        codeWrap: siteConfig.posts.codeWrap,
        codeLineNumbers: siteConfig.posts.codeLineNumbers,
        codeTransparentNumbers: siteConfig.posts.codeTransparentNumbers,
        lazyImages: siteConfig.posts.lazyImages,
        referenceTitle: siteConfig.posts.referenceTitle,
        autoCover: siteConfig.posts.autoCover,
        overrides: Object.entries(siteConfig.articleOverrides).flatMap(([id, rule]) =>
          rule.autoCover === undefined ? [] : [[id, rule.autoCover]]),
      });
      return files.load({
        ...context,
        generateDigest: (contents) => context.generateDigest({ contents, settings }),
        store: {
          ...context.store,
          set(entry) {
            const first = entry.rendered?.metadata?.frontmatter?.argonFirstImage;
            if (entry.data.cover || typeof first !== 'string' || !postOptions(entry.data).autoCover) {
              return context.store.set(entry);
            }
            const external = /^(?:https?:|\/)/i.test(first);
            const cover = external ? first : decodeSegment(first);
            // 只引用 glob 已登记的本地图片，交由 Astro 和手写 cover 一样生成响应式尺寸。
            if (!external && !entry.assetImports?.includes(cover)) return context.store.set(entry);
            return context.store.set({
              ...entry,
              data: { ...entry.data, cover },
              imageImports: external ? entry.imageImports : [...entry.imageImports ?? [], ['cover']],
            });
          },
        },
      });
    },
  } satisfies Loader;
}

const optionalText = z.string().nullish().transform((value) => value?.trim() || undefined);
const pageFields = ({ image }: SchemaContext) => ({
  title: z.string(),
  author: optionalText,
  draft: z.boolean().default(false),
  // 显式定义 slug，避免触发 Astro 对旧版自动 slug 的兼容警告。
  slug: z.string().trim().min(1).nullable().default(null),
  excerpt: optionalText,
  /** ./ 和 ../ 开头的本地图像交给 Astro 处理，保留 public 路径及外部 URL。 */
  cover: z.union([z.string().trim().regex(/^(?!\.\.?\/)/).transform(siteHref), image()]).optional(),
  coverSrcset: z.string().optional(),
  publishedAt: postDate.optional(),
  updatedAt: postDate.optional(),
});

const pages = defineCollection({
  loader: markdownFiles(siteConfig.markdown.pagesDir),
  schema: (context) => z.object({
    ...pageFields(context),
    display: displaySchema.omit({ outdatedDays: true, outdatedMode: true, footerNote: true, showDonation: true }).optional(),
  }),
});

const posts = defineCollection({
  loader: markdownFiles(siteConfig.markdown.postsDir),
  schema: (context) => z.object({
    ...pageFields(context),
    display: displaySchema.optional(),
    articleId: z.string().regex(articleIdPattern).optional(),
    publishedAt: postDate,
    categories: z.array(z.string()).default(['未分类']),
    tags: z.array(z.string()).default([]),
    pinned: z.boolean().default(false),
  }),
});

export const collections = { posts, pages };
