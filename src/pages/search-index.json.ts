/**
 * 全站搜索索引端点：在构建期静态生成 JSON 格式的文章检索索引，供开发模式及 Pagefind 降级时使用。
 */

import type { APIRoute } from 'astro';

import { getPosts } from '@/content-sources';

export const prerender = true;

/**
 * 导出全部已发布文章的检索摘要数据。
 */
export const GET: APIRoute = async () => {
  const posts = await getPosts();
  const payload = posts.map((post) => ({
    title: post.title,
    href: post.href,
    excerpt: post.excerpt,
    date: post.dateSegment,
    categories: post.categories,
    tags: post.tags,
    plainText: post.plainText,
  }));

  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
};
