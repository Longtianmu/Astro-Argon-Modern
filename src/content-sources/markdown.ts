/** 本地文章与独立页面共用 Astro Content Collections 的渲染结果。 */
import { existsSync } from 'node:fs';

import { getImage } from 'astro:assets';
import { getCollection, getEntry, render, type CollectionEntry } from 'astro:content';
import { fromHtml } from 'hast-util-from-html';

import siteConfig from '@/config';
import { slugify } from '@/utils/slug';
import { buildExcerptFromPlain } from '@/utils/text';
import { pageHref } from '@/utils/url';

import { articleSummary } from './pipeline/summary';
import { resolvePosts } from './taxonomy';
import type { ContentIndex, PostItem, SourcePost } from './types';

function summary(entry: CollectionEntry<'posts' | 'pages'>, includeCode = false) {
  const html = entry.rendered?.html ?? '';
  return articleSummary(fromHtml(html, { fragment: true }), includeCode);
}

async function toPost(entry: CollectionEntry<'posts'>): Promise<SourcePost> {
  const { id, data } = entry;
  if (!import.meta.env.DEV && !data.articleId) {
    throw new Error(`文章 "${id}" 缺少 articleId，请运行 npm run format:posts 并提交改动。`);
  }
  // 保留原有的文件名作为 slug，仅规范化手动指定的 slug 和会干扰静态路由的保留字符。
  const name = data.slug ?? id.split('/').at(-1)!.normalize();
  const { text, metrics, plainText } = summary(entry, true);
  let { cover, coverSrcset } = data;
  if (cover && typeof cover !== 'string') {
    const image = await getImage({ src: cover, widths: [480, 900, 1800] });
    cover = image.src;
    coverSrcset = image.srcSet.attribute;
  }
  return {
    ...data,
    id,
    slug: data.slug || /[#?%]/.test(name) ? slugify(name) : name,
    cover,
    coverSrcset,
    categories: data.categories.map((name) => ({ name })),
    tags: data.tags.map((name) => ({ name })),
    excerpt: data.excerpt ?? buildExcerptFromPlain(text),
    plainText,
    metrics,
  };
}

export async function loadIndex(): Promise<ContentIndex> {
  const { postsDir, pagesDir } = siteConfig.markdown;
  const visible = ({ data }: CollectionEntry<'posts' | 'pages'>) => import.meta.env.DEV || !data.draft;
  const [entries, pages] = await Promise.all([
    existsSync(postsDir) ? getCollection('posts', visible) : [],
    existsSync(pagesDir) ? getCollection('pages', visible) : [],
  ]);
  const posts = resolvePosts(await Promise.all(entries.map(toPost)));
  const paths = new Map<string, string>();
  const routes = pages.map(({ id, data }) => {
    const path = data.slug ? slugify(data.slug) : id.split('/').map(slugify).join('/');
    const href = pageHref(path, path, path.includes('/'));
    if (paths.has(href)) throw new Error(`独立页面 "${paths.get(href)}" 与 "${id}" 生成了相同路径：${href}`);
    paths.set(href, id);
    return { id, href };
  });
  return { posts, pages: routes };
}

export async function renderPost(post: PostItem) {
  const { id, metrics, excerpt } = post;
  const entry = await getEntry('posts', id);
  if (!entry) throw new Error(`找不到 Markdown 文章：${id}`);
  const { Content, headings } = await render(entry);
  return { Content, headings, post, metrics, excerpt };
}

export async function renderPage(id: string) {
  const entry = await getEntry('pages', id);
  if (!entry) return;
  const { Content, headings } = await render(entry);
  const excerpt = entry.data.excerpt ?? buildExcerptFromPlain(summary(entry).text);
  return { title: entry.data.title, excerpt, Content, headings };
}
