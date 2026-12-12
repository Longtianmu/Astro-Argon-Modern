/**
 * Astro Content Collections 集合定义模块，声明本地 Markdown 文章的数据源路径与 Frontmatter 校验规则。
 */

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

/**
 * 博客文章集合，从 `siteConfig.markdown.postsDir` 加载全部 Markdown 文件。
 */
const posts = defineCollection({
  loader: siteConfig.contentSource === 'wordpress' ? async () => [] : glob({
    pattern: '**/*.md',
    base: siteConfig.markdown.postsDir,
    generateId: ({ entry }) => entry.replace(/\.md$/i, ''),
  }),
  schema: z.object({
    /** 文章标题 */
    title: z.string(),
    /** 自定义文章路由别名（可选，默认取文件名） */
    slug: z.string().trim().min(1).optional(),
    /** 发布日期 */
    publishedAt: postDate,
    /** 最近更新日期（可选） */
    updatedAt: postDate.optional(),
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
