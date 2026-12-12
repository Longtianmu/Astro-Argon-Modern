import { existsSync } from 'node:fs';

import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

import { siteConfig } from './config';

// Markdown 日期不带时区时按 UTC 解释，带偏移的时间戳保留原本的时间点。
const postDate = z.preprocess(
  (value) => typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value)
    ? `${value.replace(' ', 'T')}Z`
    : value,
  z.coerce.date(),
);

function markdownFiles(base: string) {
  if (import.meta.env.WORDPRESS || !existsSync(base)) return async () => [];
  return glob({
    pattern: '**/*.md',
    base,
    // 摘要、搜索和正文使用同一份预渲染 HTML，无需额外保留 Markdown 原文。
    retainBody: false,
    generateId: ({ entry }) => entry.replace(/\.md$/i, ''),
  });
}

const pageFields = {
  title: z.string(),
  slug: z.string().trim().min(1).optional(),
  excerpt: z.string().optional(),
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
    cover: z.union([z.string().regex(/^(?!\.\.?\/)/), image()]).optional(),
    coverSrcset: z.string().optional(),
    categories: z.array(z.string()).default(['未分类']),
    tags: z.array(z.string()).default([]),
    pinned: z.boolean().default(false),
  }),
});

export const collections = { posts, pages };
