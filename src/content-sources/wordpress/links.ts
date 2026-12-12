/** 菜单和正文共用公开路由映射。源站资源只在 WordPress 适配器边界转成媒体地址。 */
import { normalizePath, parseHttpUrl, tryParseUrl } from '@/utils/url';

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

export function wordpressLinks(posts: PostItem[], pages: PageItem[], base: URL, proxy?: MediaProxy) {
  const links = new Map<string, string>();
  function add({ sourceUrl, href }: { sourceUrl?: string; href: string }) {
    if (!sourceUrl) return;
    const url = new URL(sourceUrl);
    links.set(normalizePath(url.pathname) + url.search, href);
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

  function href(value: string, download = false): string | undefined {
    const url = tryParseUrl(value, base);
    if (!url || url.username || url.password) return;
    if (url.protocol === 'mailto:' || url.protocol === 'tel:') return url.href;
    if (!['https:', 'http:'].includes(url.protocol)) return;
    if (!isLocal(url, base, proxy)) return url.href;
    if (!isPublicPath(url)) return;

    const fragment = url.hash ? '#wp-' + url.hash.slice(1) : '';
    if (value.startsWith('#')) return fragment;
    const path = normalizePath(url.pathname);
    const target = links.get(path + url.search);
    if (target) return target + fragment;
    if (path === '/') {
      const params = url.searchParams;
      for (const key of ['p', 'page_id']) {
        const item = links.get('/?' + key + '=' + params.get(key));
        if (item) {
          params.delete(key);
          return item + url.search + fragment;
        }
      }
      const query = params.get('s');
      if (query !== null) return '/search?q=' + encodeURIComponent(query) + fragment;
      const page = params.get('paged');
      if (page && /^[1-9]\d*$/.test(page)) return (page === '1' ? '/' : '/page/' + page) + fragment;
    }
    const page = links.get(path);
    if (page && path !== '/') return page + url.search + fragment;
    const pagination = /^(.*)\/page\/([1-9]\d*)$/.exec(path);
    if (pagination) {
      const archive = links.get(pagination[1] || '/');
      if (archive) {
        const prefix = archive === '/' ? '' : archive;
        const href = pagination[2] === '1' ? archive : prefix + '/page/' + pagination[2];
        return href + url.search + fragment;
      }
    }
    if (download || path.startsWith('/wp-content/uploads/') || filePath.test(path)) {
      return proxy ? proxy.href(url) : url.href;
    }
    return url.pathname + url.search + url.hash;
  }

  return { href, media: (src: string) => mediaUrl(src, base, proxy) };
}

export type WordPressLinks = ReturnType<typeof wordpressLinks>;
