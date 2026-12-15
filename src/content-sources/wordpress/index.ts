/** 对接 WordPress REST API：索引阶段仅拉取元数据，列表卡片和详情页再按 ID 批量获取正文。 */
import siteConfig from '@/config';
import { pageHref } from '@/routes';
import { decodeSegment } from '@/utils/url';

import { wordpressArticleId } from '@/utils/article-id';
import { hasCover, pageOptions, postOptions } from '../display';
import { firstArticleImage } from '../pipeline/hast';
import { resolvePosts } from '../taxonomy';
import { searchCard } from '../post-meta';
import type { ContentIndex, ContentRoutes, PageItem, PostItem, SearchPage, TaxonomyRef } from '../types';
import { bindSnapshot, loadBodies, loadPageBody, readBodies, type Snapshot, type WordPressContent } from './bodies';
import { invalidateMetadata, readCache, writeCache } from './cache';
import { contentInfo, listPublished, searchPublished } from './collection';
import { isAssetPath, mediaUrl, type LinkedPost } from './links';
import { featuredImage } from './media';
import { loadMenuDocument, resolveMenus } from './navigation';
import { mediaProxy } from './proxy';
import { getRuntime } from './runtime';
import { loadTerms, type WordPressTerm } from './terms';
import { articleTree, parsePreview, searchFields, type ArticleInfo } from './text';

type SearchTexts = Record<string, ReturnType<typeof searchFields>>;

type WordPressPost = WordPressContent & {
  slug: string;
  sticky: boolean;
  categories?: number[];
  tags?: number[];
  _embedded?: {
    'wp:term'?: WordPressTerm[][];
  };
};

function toPost(
  post: Omit<WordPressPost, 'content'>,
  terms: Awaited<ReturnType<typeof loadTerms>>,
  info = contentInfo(post),
) {
  const cover = post._embedded?.['wp:featuredmedia']?.[0];

  return {
    id: String(post.id),
    articleId: wordpressArticleId(post.id),
    slug: decodeSegment(post.slug),
    sourceUrl: post.link,
    ...info,
    ...(cover?.source_url && featuredImage(cover, new URL(post.link), mediaProxy)),
    ...terms(post),
    pinned: post.sticky,
  };
}

/** 作者和词条可独立改名。沿用旧目录会使搜索卡片上的新作者链接指向不存在的归档。 */
function samePostMetadata(previous: LinkedPost, current: LinkedPost) {
  const sameTerms = (oldTerms: TaxonomyRef[], terms: TaxonomyRef[]) =>
    oldTerms.length === terms.length && oldTerms.every(({ name, href }, i) =>
      name === terms[i].name && href === terms[i].href);
  return previous.href === current.href && previous.sourceUrl === current.sourceUrl &&
    previous.updatedAt?.getTime() === current.updatedAt?.getTime() &&
    previous.publishedAt.getTime() === current.publishedAt.getTime() &&
    previous.title === current.title && previous.author === current.author &&
    previous.pinned === current.pinned && previous.excerpt === current.excerpt &&
    previous.cover === current.cover && previous.coverSrcset === current.coverSrcset &&
    sameTerms(previous.categories, current.categories) && sameTerms(previous.tags, current.tags);
}

export async function loadPosts(includeBody: boolean): Promise<PostItem[]> {
  if (includeBody && getRuntime().reuseBodies) return searchFromIndex();
  const params = {
    // 让 REST 保留手写摘要，避免默认的 55 字自动摘要覆盖 Argon 的正文预览。
    excerpt_length: '0',
    _embed: 'wp:term,wp:featuredmedia,author',
    _fields: 'id,slug,link,date_gmt,modified_gmt,title,excerpt,sticky,categories,tags,featured_media,_links,_embedded',
  };
  if (!includeBody) {
    const items = await listPublished('posts', { ...params, _fields: params._fields + ',content.protected' },
      (item: WordPressPost) => item);
    const terms = await loadTerms(items);
    return resolvePosts(items.map((item) => toPost(item, terms)));
  }

  const results = await searchPublished<WordPressPost>('posts', params);
  const terms = await loadTerms(results.map(({ item }) => item), false);
  // 先比较 REST 原始元数据，再填入由正文生成的摘要和首图。
  const resolved = resolvePosts(results.map(({ item, info }) => toPost(item, terms, info)));
  const metadata = await readCache<ContentIndex>('metadata');
  if (metadata) {
    const latest = new Map(resolved.map((post) => [post.id, post]));
    const stale = metadata.posts.some((previous) => {
      const post = latest.get(previous.id);
      return !post || !samePostMetadata(previous, post);
    });
    if (stale || latest.size !== metadata.posts.length) await invalidateMetadata();
  }
  return resolved.map((post, i) => ({ ...post, ...cardFields(post, results[i].fields) }));
}

export function loadSearchPosts() {
  return loadPosts(true);
}

/** 每版目录至多缓存一份检索文字。命中后无需逐篇查 Cache API。 */
async function searchFromIndex(retry = true): Promise<PostItem[]> {
  const { posts, generation, expiresAt } = await loadIndex();
  const key = `texts/${generation}` as const;
  let texts = await readCache<SearchTexts>(key, expiresAt);
  if (!texts) {
    const { bodies, changed } = await readBodies('posts', posts, (post, body) => searchFields(body.html, post));
    // 读取期间若文章发生修改或撤稿，按新目录重试一次，避免把新正文和旧路由混入同一份搜索缓存。
    if (changed && retry) return searchFromIndex(false);
    texts = Object.fromEntries(bodies);
    if (!changed) await writeCache(key, texts, expiresAt);
  }
  return posts.flatMap((post) => {
    const fields = texts[post.id];
    return fields ? [{ ...post, ...cardFields(post, fields) }] : [];
  });
}

type PageRoute = { id: number; slug: string; link: string; parent: number };
function pageRoute({ id, slug, link, parent }: PageRoute) {
  const url = new URL(link);
  const segment = encodeURIComponent(decodeSegment(slug));
  return {
    id: String(id),
    sourceUrl: link,
    frontPage: siteConfig.wordpress.homepage === 'source' && url.pathname === '/' && !url.search,
    // 与中间件共用判定，避免把页面分配到会直接返回 404 的资源路径。
    href: pageHref(segment, String(id), Boolean(parent) || isAssetPath('/' + segment)),
  };
}

/** 页数通常较少，按 REST 分页批量核对公开状态，不逐页请求详情。 */
export async function loadSearchPages(): Promise<SearchPage[]> {
  const pages = await searchPublished<WordPressContent & PageRoute>('pages', {
    excerpt_length: '0',
    _embed: siteConfig.pages.showCover ? 'author,wp:featuredmedia' : 'author',
    _fields: 'id,slug,link,parent,title,excerpt,date_gmt,modified_gmt,featured_media,_links,_embedded',
  });
  return pages.map(({ item: page, info, fields: { firstImage, metrics, ...fields } }) => {
    const { frontPage, href } = pageRoute(page);
    const card = searchCard({ ...info, href, metrics }, pageOptions());
    const featured = page._embedded?.['wp:featuredmedia']?.[0];
    const image = featured?.source_url && featuredImage(featured, new URL(page.link), mediaProxy).cover;
    const cover = siteConfig.pages.showCover && (image ||
      siteConfig.posts.autoCover && firstImage && mediaUrl(firstImage, new URL(page.link), mediaProxy));
    return { card, title: info.title, href: frontPage ? '/' : href, ...fields, ...(cover && { cover }) };
  });
}

async function loadPages(): Promise<PageItem[]> {
  return listPublished('pages', {
    _fields: 'id,slug,link,parent,modified_gmt,content.protected',
  }, (page: PageRoute & Pick<WordPressContent, 'modified_gmt' | 'content'>) => ({
    ...pageRoute(page),
    updatedAt: new Date(page.modified_gmt + 'Z'),
  }));
}

/** 订阅和站点地图默认重新核对公开目录，不读菜单，也不让独立页故障影响订阅。 */
export async function loadPublicationIndex(includePages: boolean): Promise<ContentRoutes> {
  if (getRuntime().reuseBodies) return loadIndex();
  const [posts, pages] = await Promise.all([loadPosts(false), includePages ? loadPages() : undefined]);
  return { posts, pages };
}

/** 辅助接口故障时保留成功的列表，重试不延长文章元数据原有的有效期。 */
type CachedIndex = ContentIndex & Snapshot & { retryAfter?: number };

export async function loadIndex(): Promise<CachedIndex> {
  const { indexTtl, reuseBodies } = getRuntime();
  const stored = await readCache<CachedIndex>('metadata');
  const started = Date.now();
  const cached = stored && started < stored.expiresAt ? stored : undefined;
  if (cached && (!cached.retryAfter || started < cached.retryAfter)) {
    bindSnapshot(cached);
    return cached;
  }
  const useSourceMenu = siteConfig.wordpress.navigation === 'source';
  const [posts, pages, document] = await Promise.all([
    cached?.posts ?? loadPosts(false),
    cached?.pages ?? loadPages().catch((error) => {
      console.warn('无法读取 WordPress 独立页面索引', error);
      return undefined;
    }),
    useSourceMenu ? loadMenuDocument() : undefined,
  ]);
  const index: CachedIndex = {
    posts, pages, menus: document && resolveMenus(document, posts, pages ?? []),
    generation: cached?.generation ?? (reuseBodies ? crypto.randomUUID() : ''),
    expiresAt: cached?.expiresAt ?? started + indexTtl * 1000,
  };
  if (!pages || (useSourceMenu && !document)) {
    index.retryAfter = Date.now() + 5000;
  }
  await writeCache('metadata', index, index.expiresAt);
  bindSnapshot(index);
  return index;
}

type CoverPost = Pick<LinkedPost, 'articleId' | 'cover' | 'display' | 'sourceUrl'>;

// 缓存第一张候选图的来源，逐篇选项、代理地址变化后仍按本次请求的配置决定是否展示。
function cardFields<T extends ReturnType<typeof parsePreview>>(post: CoverPost, { firstImage, ...fields }: T) {
  return { ...fields, cover: firstImage && needsCover(post, false) ? previewCover(post, firstImage) : post.cover };
}

function needsCover(post: CoverPost, detail: boolean) {
  if (post.cover) return false;
  const options = postOptions(post);
  return options.autoCover && hasCover(options.cover, detail);
}

function previewCover(post: CoverPost, source?: string) {
  return source && post.sourceUrl ? mediaUrl(source, new URL(post.sourceUrl), mediaProxy) : post.cover;
}

export async function loadPreviews(posts: PostItem[]): Promise<PostItem[]> {
  const { bodies } = await loadBodies(posts, parsePreview);
  return posts.flatMap((post) => {
    const body = bodies.get(post.id);
    if (!body) return [];
    // 严格模式和超出缓存预算的文章只按需查找首图。
    const preview = body.preview ?? parsePreview(body.html, post, needsCover(post, false));
    return [{ ...post, ...cardFields(post, preview) }];
  });
}

async function renderArticle(body: string, link: string, post: ArticleInfo, routes: ContentRoutes, autoCover: boolean) {
  const { parseArticle } = await import('./html');
  // 未标注语言的代码块也要使用所选主题的前景、背景和固定明暗模式。
  const hasCode = /<pre\b/i.test(body);
  const highlight = siteConfig.posts.codeHighlight && hasCode ? (await import('../pipeline/highlight')).highlight : undefined;
  const renderMath = siteConfig.posts.math && body.includes('katex') ? (await import('katex')).renderToString : undefined;
  return parseArticle(body, link, post, routes, mediaProxy, highlight, renderMath, autoCover);
}

export async function renderPost(post: LinkedPost, data: ContentRoutes, related: PostItem[] = []) {
  // 仅为开启了首图封面的推荐项取正文，和当前文章合并成同一次批量请求。
  const missing = related.filter((item) => needsCover(item, false));
  const { bodies, changed } = await loadBodies([post, ...missing]);
  const html = bodies.get(post.id)?.html;
  if (changed || html === undefined || !post.sourceUrl) return null;
  const { firstImage, ...article } = await renderArticle(html, post.sourceUrl, post, data, needsCover(post, true));
  const recommendations = related.map((item) => {
    const body = bodies.get(item.id);
    if (!body?.html) return item;
    const source = body.preview ? body.preview.firstImage : firstArticleImage(articleTree(body.html, item));
    return { ...item, cover: previewCover(item, source) };
  });
  return { ...article, post: firstImage ? { ...post, cover: firstImage } : post, related: recommendations };
}

/** 独立页面与文章共用 HTML 清理、站内链接、图片和目录处理。 */
export async function renderPage(id: string, data: ContentRoutes) {
  const page = await loadPageBody(id, data);
  if (!page) return null;

  const info = contentInfo(page);
  const featured = page._embedded?.['wp:featuredmedia']?.[0];
  const image = featured?.source_url ? featuredImage(featured, new URL(page.link), mediaProxy) : undefined;
  const { firstImage, ...article } = await renderArticle(
    page.content.rendered ?? '', page.link, info, data,
    siteConfig.pages.showCover && !image?.cover && siteConfig.posts.autoCover,
  );
  return {
    ...info, ...article, display: undefined,
    cover: image?.cover || firstImage, coverSrcset: image?.coverSrcset,
  };
}
