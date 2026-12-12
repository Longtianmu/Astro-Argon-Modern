/**
 * Astro Content Collections 集合定义模块，声明本地 Markdown 文章的数据源路径与 Frontmatter 校验规则。
 */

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
  if (siteConfig.contentSource !== 'markdown' || !existsSync(base)) return async () => [];
  return glob({
    pattern: '**/*.md',
    base,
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
    /** 发布日期 */
    publishedAt: postDate,
    /** 最近更新日期（可选） */
    updatedAt: postDate.optional(),
    /** ./ 和 ../ 开头的本地图像交给 Astro 处理，保留 public 路径及外部 URL。 */
    cover: z.union([z.string().regex(/^(?!\.\.?\/)/), image()]).optional(),
    coverSrcset: z.string().optional(),
    /** 所属分类列表，默认归入“未分类” */
    categories: z.array(z.string()).default(['未分类']),
    /** 文章标签列表 */
    tags: z.array(z.string()).default([]),
    /** 是否置顶显示 */
    pinned: z.boolean().default(false),
  }),
});

/**
 * 导出供 Astro 内容管线注册的全部集合映射。
 */
export const collections = { posts, pages };
