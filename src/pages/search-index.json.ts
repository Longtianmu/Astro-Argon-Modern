/** Markdown 模式下在构建期生成静态搜索索引，WordPress 模式下按请求动态读取。 */
import type { APIRoute } from 'astro';

import { getSearchPosts } from '@/content-sources';
import { buildExcerptFromPlain } from '@/utils/text';

export const GET: APIRoute = async () => {
  const posts = await getSearchPosts();
  const payload = posts.map((post) => ({
    articleId: post.articleId,
    title: post.title,
    href: post.href,
    excerpt: post.excerpt || buildExcerptFromPlain(post.plainText ?? ''),
    date: post.dateSegment,
    categories: post.categories.map((term) => term.name),
    tags: post.tags.map((term) => term.name),
    plainText: post.plainText ?? '',
  }));

  return Response.json(payload, {
    headers: import.meta.env.WORDPRESS ? { 'Cache-Control': 'no-store' } : {},
  });
};
