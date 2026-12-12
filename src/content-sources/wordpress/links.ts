/** 菜单和正文共用公开路由映射。源站资源只在 WordPress 适配器边界转成媒体地址。 */
import { archiveHref, normalizePath, parseHttpUrl, tryParseUrl } from '@/utils/url';

import type { PageItem, PostItem } from '../types';

export interface MediaProxy {
  origin: URL;
  href(url: URL): string;
}

const filePath = /\.(?:avif|bmp|gif|ico|jpe?g|png|svg|webp|mp[34]|m4[av]|mov|ogg|opus|wav|webm|flac|pdf|zip|gz|tar|7z|rar|docx?|xlsx?|pptx?)$/i;
const privatePath = /^\/(?:wp-admin|wp-json|wp-login\.php|xmlrpc\.php)(?:\/|$)/i;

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
  function add({ sourceUrl, href }: { sourceUrl?: string; href: string }) {
    if (!sourceUrl || seen.has(sourceUrl)) return;
    seen.add(sourceUrl);
    const url = new URL(sourceUrl);
    const path = normalizePath(url.pathname) + (url.search ? '?' + url.searchParams.toString() : '');
    links.set(path, href);
    // REST 与公开站点可能使用两个域名，仅映射索引里已知的外域地址。
    if (!isLocal(url, base, proxy)) links.set(url.origin + path, href);
  }

  for (const post of posts) {
    add(post);
    links.set('/?p=' + post.id, post.href);
    post.categories.forEach(add);
    post.tags.forEach(add);
  }
  for (const page of pages) {
    add(page);
    links.set('/?page_id=' + page.id, page.href);
  }
  links.set('/', '/');
  return links;
}

export function wordpressLinks(posts: PostItem[], pages: PageItem[], base: URL, proxy?: MediaProxy) {
  let links: Map<string, string> | undefined;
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
    links ??= routeMap(posts, pages, base, proxy);
    const key = local ? path : url.origin + path;
    const params = url.searchParams;
    const target = links.get(key + (url.search ? '?' + params.toString() : ''));
    if (target) return target + fragment;
    const paged = params.get('paged');
    const pageNumber = paged && /^[1-9]\d*$/.test(paged) ? Number(paged) : undefined;
    if (path === '/') {
      // 普通固定链接中，先确定文章或归档，再拼接分页和其余参数。
      for (const name of ['p', 'page_id', 'cat', 'tag']) {
        const value = params.get(name);
        if (!value) continue;
        const item = links.get(key + '?' + new URLSearchParams({ [name]: value }));
        if (!item) continue;
        params.delete(name);
        if (pageNumber && (name === 'cat' || name === 'tag')) {
          params.delete('paged');
          return archiveHref(item, pageNumber) + url.search + fragment;
        }
        return item + url.search + fragment;
      }
      const query = local ? params.get('s') : null;
      if (query !== null) return '/search?q=' + encodeURIComponent(query) + fragment;
    }
    const page = links.get(key);
    if (page && pageNumber && (page === '/' || /^\/(categories|tags)\//.test(page))) {
      params.delete('paged');
      return archiveHref(page, pageNumber) + url.search + fragment;
    }
    if (page && path !== '/') return page + url.search + fragment;
    if (!local) return url.href;
    const pagination = /^(.*)\/page\/([1-9]\d*)$/.exec(path);
    if (pagination) {
      const archive = links.get(pagination[1] || '/');
      if (archive) return archiveHref(archive, Number(pagination[2])) + url.search + fragment;
    }
    if (download || path.startsWith('/wp-content/uploads/') || filePath.test(path)) {
      return proxy ? proxy.href(url) : url.href;
    }
    return url.pathname + url.search + url.hash;
  }

  return { href, media: (src: string) => mediaUrl(src, base, proxy) };
}

export type WordPressLinks = ReturnType<typeof wordpressLinks>;
