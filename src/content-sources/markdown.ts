/** 本地文章与独立页面共用 Astro Content Collections 的渲染结果。 */
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

import { getImage } from 'astro:assets';
import { getCollection, getEntry, render, type CollectionEntry } from 'astro:content';
import { fromHtml } from 'hast-util-from-html';

import siteConfig from '@/config';
import { slugify } from '@/utils/slug';
import { buildExcerptFromPlain } from '@/utils/text';
import { pageHref } from '@/routes';
import { decodeSegment, routeHref, withBase, withBaseSrcset } from '@/utils/url';

import { displayTitle, hasCover, pageOptions } from './display';
import { searchCard } from './post-meta';
import { articleSummary } from './pipeline/summary';
import { readArticleMetadata } from './pipeline/article-metadata';
import { publicHtml } from '@/server/public-html';
import { resolvePosts } from './taxonomy';
import type { ContentIndex, ContentRoutes, PageItem, PostItem, SearchPage, SourcePost } from './types';

function summary(entry: CollectionEntry<'posts' | 'pages'>, includeCode = false) {
  const html = entry.rendered?.html ?? '';
  const { excerptText, plainText, metrics, hasSpoiler } = articleSummary(fromHtml(html, { fragment: true }), siteConfig.posts, includeCode);
  // 含遮罩的文章只使用排除隐藏内容后的统计，避免通过字数暴露剧透。
  if (metrics.argon && !hasSpoiler) {
    metrics.argon.source = readArticleMetadata(entry.rendered?.metadata)?.sourceCounts;
  }
  return { excerpt: entry.data.excerpt ?? buildExcerptFromPlain(excerptText, siteConfig.posts.excerptLength), plainText, metrics };
}

async function coverInfo({ cover, coverSrcset }: CollectionEntry<'posts' | 'pages'>['data']) {
  if (cover && typeof cover !== 'string') {
    const image = await getImage({ src: cover, widths: [480, 900, 1800] });
    return { cover: image.src, coverSrcset: image.srcSet.attribute };
  }
  return { cover: withBase(cover), coverSrcset: withBaseSrcset(coverSrcset) };
}

// 搜索与详情都按独立页的生效设置决定是否为本地图像生成封面尺寸。
function pageCover(data: CollectionEntry<'pages'>['data']) {
  if (hasCover(pageOptions(data.display).cover, true)) return coverInfo(data);
}

async function toPost(entry: CollectionEntry<'posts'>): Promise<SourcePost> {
  const { id, data } = entry;
  if (!import.meta.env.DEV_SERVER && !data.articleId) {
    throw new Error(`文章 "${id}" 缺少 articleId，请运行 npm run format:posts 并提交改动。`);
  }
  // 保留原有的文件名作为 slug，仅规范化手动指定的 slug 和会干扰静态路由的保留字符。
  const name = data.slug ?? id.split('/').at(-1)!.normalize();
  return {
    ...data,
    id,
    slug: data.slug || /[#?%]/.test(name) ? slugify(name) : name,
    ...await coverInfo(data),
    categories: data.categories.map((name) => ({ name })),
    tags: data.tags.map((name) => ({ name })),
    ...summary(entry, true),
  };
}

export async function loadIndex({ includeDrafts = import.meta.env.DEV_SERVER } = {}): Promise<ContentIndex> {
  const { postsDir, pagesDir } = siteConfig.markdown;
  const visible = ({ data }: CollectionEntry<'posts' | 'pages'>) => includeDrafts || !data.draft;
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
    return { id, href, updatedAt: data.updatedAt ?? data.publishedAt };
  });
  return { posts, pages: routes };
}

// 公开路由在分类、日期和 slug 确定后才能解析。随当前索引复用文件映射，开发时也能反映改名。
const fileRoutes = new WeakMap<ContentRoutes, Map<string, string>>();

function markdownLinks(filePath: string, data: ContentRoutes) {
  let routes = fileRoutes.get(data);
  if (!routes) {
    const { postsDir, pagesDir } = siteConfig.markdown;
    routes = new Map();
    for (const post of data.posts) routes.set(resolve(postsDir, post.id + '.md').normalize(), post.href);
    for (const page of data.pages ?? []) routes.set(resolve(pagesDir, page.id + '.md').normalize(), page.href);
    fileRoutes.set(data, routes);
  }

  const base = dirname(filePath);
  return (href: string) => {
    if (/^(?:\/|[a-z][\w+.-]*:)/i.test(href)) return;
    const match = /^([^?#]+\.md)([?#].*)?$/.exec(href);
    if (!match) return;
    const target = routes.get(resolve(base, decodeSegment(match[1])).normalize());
    if (target) return routeHref(target) + (match[2] ?? '');
  };
}

function renderEntry(entry: CollectionEntry<'posts' | 'pages'>, data: ContentRoutes) {
  const { rendered, filePath } = entry;
  if (!rendered) return render(entry);
  const resolveLink = filePath && rendered.html.includes('.md') ? markdownLinks(filePath, data) : undefined;
  const html = publicHtml(rendered.html, resolveLink);
  return render(html === rendered.html ? entry : { ...entry, rendered: { ...rendered, html } });
}

// 行内与独立公式都会生成同一个 KaTeX 容器。只在详情页检查现成的 HTML。
function hasMath(entry: CollectionEntry<'posts' | 'pages'>) {
  return siteConfig.posts.math && !!entry.rendered?.html.includes('<span class="katex">');
}

export async function renderPost(post: PostItem, data: ContentRoutes) {
  const { id, metrics, excerpt } = post;
  const entry = await getEntry('posts', id);
  if (!entry) throw new Error(`找不到 Markdown 文章：${id}`);
  const { Content, headings } = await renderEntry(entry, data);
  return { Content, headings, post, metrics, excerpt, hasMath: hasMath(entry) };
}

export async function loadSearchPages(pages: PageItem[]): Promise<SearchPage[]> {
  return Promise.all(pages.map(async ({ id, href }) => {
    const entry = await getEntry('pages', id);
    if (!entry) throw new Error('找不到 Markdown 页面：' + id);
    const image = await pageCover(entry.data);
    const { title, author, publishedAt, updatedAt, display } = entry.data;
    const { metrics, excerpt, plainText } = summary(entry, true);
    const card = searchCard({ href, title, metrics, author, publishedAt, updatedAt, display }, pageOptions(display));
    return { href, title: displayTitle(title), excerpt, plainText, card, cover: image?.cover };
  }));
}

export async function renderPage(id: string, data: ContentRoutes) {
  const entry = await getEntry('pages', id);
  if (!entry) return;
  const { Content, headings } = await renderEntry(entry, data);
  const { title, author, publishedAt, updatedAt, display } = entry.data;
  const { excerpt, metrics } = summary(entry);
  return {
    title: displayTitle(title), author, publishedAt, updatedAt, display,
    excerpt, metrics, Content, headings, hasMath: hasMath(entry), ...await pageCover(entry.data),
  };
}
