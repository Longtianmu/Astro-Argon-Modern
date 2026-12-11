/**
 * Astro Content Collections 集合定义模块，声明本地 Markdown 文章的数据源路径与 Frontmatter 校验规则。
 */

import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/**
 * 博客文章集合，从 `src/content-sources/local/posts` 加载全部 Markdown 文件。
 */
const posts = defineCollection({
  loader: glob({
    pattern: '**/*.md',
    base: './src/content-sources/local/posts',
  }),
  schema: z.object({
    /** 文章标题 */
    title: z.string(),
    /** 发布日期 */
    publishedAt: z.coerce.date(),
    /** 最近更新日期（可选） */
    updatedAt: z.coerce.date().optional(),
    /** 自定义文章摘要（可选，未填时自动从正文提取） */
    excerpt: z.string().optional(),
    /** 文章封面图路径或 URL（可选） */
    cover: z.string().optional(),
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
export const collections = { posts };
