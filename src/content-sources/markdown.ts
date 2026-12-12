/** 本地文章只在此处接触 Astro 内容集合。 */
import { getCollection, getEntry, render } from 'astro:content';

import { slugify } from '@/utils/slug';
import { buildExcerptFromPlain, computeReadingMetricsFromPlain, stripMarkdown } from '@/utils/text';

import type { PostItem, SourcePost } from './types';

export async function loadPosts(): Promise<SourcePost[]> {
  const entries = await getCollection('posts');
  return entries.map(({ id, body, data: frontmatter }) => {
    const data = { ...frontmatter };
    const plainText = stripMarkdown(body ?? '');
    return {
      ...data,
      id,
      slug: data.slug ? slugify(data.slug) : id.split('/').at(-1)!,
      categories: data.categories.map((name) => ({ name })),
      tags: data.tags.map((name) => ({ name })),
      excerpt: data.excerpt ?? buildExcerptFromPlain(plainText),
      plainText,
      metrics: computeReadingMetricsFromPlain(plainText),
    };
  });
}

export async function renderPost({ id, metrics }: PostItem) {
  const entry = await getEntry('posts', id);
  if (!entry) throw new Error(`找不到 Markdown 文章：${id}`);
  const { Content, headings } = await render(entry);
  return { Content, headings, metrics };
}
