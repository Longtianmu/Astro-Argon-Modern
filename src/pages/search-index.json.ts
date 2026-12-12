/**
 * 全站搜索索引端点：Markdown 构建时生成，WordPress 按请求读取公开正文。
 */

import type { APIRoute } from 'astro';

import { getSearchPosts } from '@/content-sources';
import { buildExcerptFromPlain } from '@/utils/text';

/**
 * 导出全部已发布文章的检索摘要数据。
 */
export const GET: APIRoute = async () => {
  const posts = await getSearchPosts();
  const payload = posts.map((post) => ({
    title: post.title,
    href: post.href,
    excerpt: post.excerpt || buildExcerptFromPlain(post.plainText ?? ''),
    date: post.dateSegment,
    categories: post.categories.map((term) => term.name),
    tags: post.tags.map((term) => term.name),
    plainText: post.plainText ?? '',
  }));

  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...(import.meta.env.WORDPRESS && { 'Cache-Control': 'no-store' }),
    },
  });
};
