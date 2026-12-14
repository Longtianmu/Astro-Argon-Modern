/** 将 WordPress 正文和菜单中的链接转换为本站路由或媒体地址。 */
import siteConfig from '../../config/index.ts';
import { dateHref } from '../archives.ts';
import { archiveHref, uncategorizedSlug } from '../../routes.ts';
import { normalizePath, parseHttpUrl, routeHref, tryParseUrl, withBase } from '../../utils/url.ts';

import type { PageItem, PostItem } from '../types';

export interface MediaProxy {
  origin: URL;
  href(url: URL): string;
}

const filePath = /\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp|mp[34]|m4[av]|mov|ogg|opus|wav|webm|flac|pdf|zip|gz|tar|7z|rar|docx?|xlsx?|pptx?)$/i;
const privatePath = /^\/(?:wp-admin|wp-json|wp-login\.php|xmlrpc\.php)(?:\/|$)/i;
const queryAliases = ['p', 'page_id', 'cat', 'category_name', 'tag', 'tag_id'];

function isLocal(url: URL, base: URL, proxy?: MediaProxy) {
  return url.host === base.host || url.host === proxy?.origin.host;
}

export function isPublicPath(url: URL) {
  const path = normalizePath(url.pathname);
  return !path.startsWith('//') && !privatePath.test(path) && !url.searchParams.has('rest_route');
}

export function mediaUrl(src: string, base: URL, proxy?: MediaProxy) {
  const url = parseHttpUrl(src, base);
  if (!url || url.username || url.password) return;
  if (!isLocal(url, base, proxy)) return url.href;
  if (!isPublicPath(url)) return;
  return proxy ? proxy.href(url) : url.href;
}

function routeMap(posts: PostItem[], pages: PageItem[], base: URL, proxy?: MediaProxy) {
  const links = new Map<string, string>();
  const seen = new Set<string>();
  function add({ sourceUrl, href }: { sourceUrl?: string; href: string }, aliases: Record<string, string | number | undefined>) {
    if (sourceUrl && seen.has(sourceUrl)) return;
    const url = sourceUrl && parseHttpUrl(sourceUrl);
    // REST 与公开站点可能使用两个域名，仅映射索引里已知的外域地址。
    const external = url && !isLocal(url, base, proxy) ? url.origin : undefined;
    function register(path: string) {
      links.set(path, href);
      if (external) links.set(external + path, href);
    }
    for (const [name, value] of Object.entries(aliases)) {
      if (value) register('/?' + new URLSearchParams({ [name]: String(value) }));
    }
    if (!url) return;
    if (sourceUrl) seen.add(sourceUrl);
    register(normalizePath(url.pathname) + (url.search ? '?' + url.searchParams.toString() : ''));
  }

  for (const post of posts) {
    add(post, { p: post.id });
    for (const category of [...post.categories, ...(post.categoryAncestors ?? [])]) {
      add(category, { cat: category.sourceId, category_name: category.slug });
    }
    for (const tag of post.tags) add(tag, { tag: tag.slug, tag_id: tag.sourceId });
  }
  for (const page of pages) add(page.frontPage ? { ...page, href: '/' } : page, { page_id: page.id });
  links.set('/', '/');
  return links;
}

/** 旧版使用嵌入词条的第一个分类，缺失时则使用“未分类”。仅允许唯一匹配的公开文章。 */
function previousPost(match: RegExpExecArray, posts: PostItem[]) {
  const [path, category, date, slug] = match;
  const matches = posts.filter((post) => post.dateSegment === date && post.slug === slug &&
    (category === uncategorizedSlug || post.categories.some((term) => term.slug === category)));
  if (matches.length === 1) return matches[0].href;
  return matches.find((post) => normalizePath(post.href) === path)?.href;
}

/** /page/1 是否跳回根路径由分页路由根据静态首页决定。 */
function listingHref(base: string, page: number) {
  return base === '/' ? `/page/${page}` : archiveHref(base, page);
}

function searchOrDate(url: URL, path: string) {
  const params = url.searchParams;
  // 搜索和卡片归档都保留旧站页码，只有时间线一次载入全部结果。
  const page = Number(params.get('paged') ?? path.match(/\/page\/([1-9]\d*)$/)?.[1] ?? 1);
  const pretty = normalizePath(url.pathname.replaceAll('+', ' ')).replace(/\/page\/[1-9]\d*$/, '');
  const search = /^\/search\/(.+)$/.exec(pretty);
  const query = path === '/' ? params.get('s') : search?.[1];
  if (query != null) {
    params.delete('s');
    params.delete('paged');
    params.set('q', query);
    if (Number.isSafeInteger(page) && page > 1) params.set('page', String(page));
    return '/search' + url.search;
  }

  const period = path === '/' ? params.get('m') : null;
  const date = path === '/'
    ? period?.match(/^(\d{4})(?:(\d{2})(\d{2})?)?$/) ??
      [null, params.get('year'), params.get('monthnum'), params.get('day')]
    : pretty.match(/^\/(\d{4})(?:\/(\d{1,2})(?:\/(\d{1,2}))?)?$/);
  if (!date) return;
  const [, year, month, day] = date;
  if (!year || !/^\d{4}$/.test(year) || (month && !/^(?:0?[1-9]|1[0-2])$/.test(month)) ||
      (day && (!month || !/^(?:0?[1-9]|[12]\d|3[01])$/.test(day)))) return;
  for (const key of ['m', 'year', 'monthnum', 'day', 'paged']) params.delete(key);
  const stamp = [year, month?.padStart(2, '0'), day?.padStart(2, '0')].filter(Boolean).join('-');
  if (!day && (!month || siteConfig.posts.archiveMonths) && siteConfig.posts.archiveView === 'cards') {
    return archiveHref(dateHref(stamp), Number.isSafeInteger(page) ? page : 1) + url.search;
  }
  params.set('date', stamp);
  return '/archives' + url.search;
}

export function wordpressLinks(posts: PostItem[], pages: PageItem[], base: URL, proxy?: MediaProxy) {
  let links: Map<string, string> | undefined;

  function route(url: URL, local: boolean) {
    links ??= routeMap(posts, pages, base, proxy);
    const path = normalizePath(url.pathname);
    const key = local ? path : url.origin + path;
    const params = url.searchParams;
    const target = links.get(key + (url.search ? '?' + params.toString() : ''));
    if (target) return target;
    const paged = params.get('paged');
    const pageNumber = paged && /^[1-9]\d*$/.test(paged) ? Number(paged) : undefined;
    let page = links.get(key);
    if (path === '/') {
      for (const name of queryAliases) {
        const value = params.get(name);
        if (!value) continue;
        const item = links.get(key + '?' + new URLSearchParams({ [name]: value }));
        if (!item) return;
        params.delete(name);
        if (item === '/') return '/' + url.search;
        page = item;
        break;
      }
    }
    if (local && (!page || page === '/')) {
      // search 也可能是文章分类。旧地址只匹配公开目录，撤稿或加密后不能改跳搜索。
      const article = /^\/([^/]+)\/(\d{4}-\d{2}-\d{2})\/([^/]+)$/.exec(path);
      if (article) {
        const previous = previousPost(article, posts);
        return previous && previous + url.search;
      }
      const listing = searchOrDate(url, path);
      if (listing) return listing;
    }
    if (page && pageNumber && Number.isSafeInteger(pageNumber) && (page === '/' || /^\/(categories|tags)\//.test(page))) {
      params.delete('paged');
      return listingHref(page, pageNumber) + url.search;
    }
    if (page && page !== '/') return page + url.search;
    if (!local) return;
    const pagination = /^(.*)\/page\/([1-9]\d*)$/.exec(path);
    if (pagination) {
      const archive = links.get(pagination[1] || '/');
      if (archive && Number.isSafeInteger(Number(pagination[2]))) return listingHref(archive, Number(pagination[2])) + url.search;
    }
  }

  function href(value: string, download = false): string | undefined {
    const url = tryParseUrl(value, base);
    if (!url || url.username || url.password) return;
    if (url.protocol === 'mailto:' || url.protocol === 'tel:') return url.href;
    if (!['https:', 'http:'].includes(url.protocol)) return;
    const fragment = url.hash ? '#wp-' + url.hash.slice(1) : '';
    if (value.startsWith('#')) return fragment;
    const path = normalizePath(url.pathname);
    const local = isLocal(url, base, proxy);
    if (local && !isPublicPath(url)) return;
    // 附件查询由源站解析。正文中的 ?attachment_id= 不能被当前文章的路径映射抢先匹配。
    if (local && (path === '/' || value.trimStart().startsWith('?')) &&
        url.searchParams.size === 1 && /^[1-9]\d*$/.test(url.searchParams.get('attachment_id') ?? '')) {
      url.pathname = '/';
      return proxy ? proxy.href(url) : url.href;
    }
    const mapped = route(url, local);
    if (mapped) return routeHref(mapped) + fragment;
    if (!local) return url.href;
    if (download || path.startsWith('/wp-content/uploads/') || filePath.test(path)) {
      return proxy ? proxy.href(url) : url.href;
    }
    return withBase(url.pathname + url.search + url.hash);
  }

  return { href, media: (src: string) => mediaUrl(src, base, proxy) };
}

export function isAssetPath(path: string) {
  return /^\/(?:_astro|wp-media|wp-content|wp-includes)(?:\/|$)/.test(path) ||
    /\.(?:css|js|map|json|ico|txt|xml|woff2?)$/i.test(path) || filePath.test(path);
}

export type WordPressLinks = ReturnType<typeof wordpressLinks>;
