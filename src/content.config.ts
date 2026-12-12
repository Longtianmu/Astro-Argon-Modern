/** Astro Content Collections 定义：本地 Markdown 文章与独立页面的校验规则。 */
import { existsSync } from 'node:fs';

import { defineCollection } from 'astro:content';
import { glob, type Loader } from 'astro/loaders';
import { z } from 'astro/zod';

import { siteConfig } from './config';
import { parsePostDate } from './utils/date';
import { siteHref } from './utils/url';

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
      // 开发时仍由 glob 监听目录创建，构建时清掉已移除目录的旧条目。
      if (!context.watcher && !existsSync(directory)) return context.store.clear();
      // glob 的 ID 相对于集合目录。切换目录后，同名文件属于新集合。
      if (context.meta.get('base') !== directory.href) {
        context.store.clear();
        context.meta.set('base', directory.href);
      }
      // 短代码在集合加载阶段就已渲染，因此切换时区时也需要让未修改的 Markdown 重新失效。
      return files.load({
        ...context,
        generateDigest: (contents) => context.generateDigest({ contents, timeZone: siteConfig.site.timeZone }),
      });
    },
  } satisfies Loader;
}

const pageFields = {
  title: z.string(),
  // 显式定义 slug，避免触发 Astro 对旧版自动 slug 的兼容警告。
  slug: z.string().trim().min(1).nullable().default(null),
  excerpt: z.string().nullish().transform((value) => value?.trim() || undefined),
};

const pages = defineCollection({
  loader: markdownFiles(siteConfig.markdown.pagesDir),
  schema: z.object(pageFields),
});

const posts = defineCollection({
  loader: markdownFiles(siteConfig.markdown.postsDir),
  schema: ({ image }) => z.object({
    ...pageFields,
    publishedAt: postDate,
    updatedAt: postDate.optional(),
    /** ./ 和 ../ 开头的本地图像交给 Astro 处理，保留 public 路径及外部 URL。 */
    cover: z.union([z.string().trim().regex(/^(?!\.\.?\/)/).transform(siteHref), image()]).optional(),
    coverSrcset: z.string().optional(),
    categories: z.array(z.string()).default(['未分类']),
    tags: z.array(z.string()).default([]),
    pinned: z.boolean().default(false),
  }),
});

export const collections = { posts, pages };
