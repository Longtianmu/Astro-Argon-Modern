/** 导航和正文使用同一套 WordPress 永久链接与短链接映射。 */
import { normalizePath } from '@/utils/url';

import type { PageItem, PostItem } from '../types';
import { isLocal, publicUrl } from './media';

export function wordpressLinks(posts: PostItem[], pages: PageItem[]) {
  const links = new Map<string, string>();
  function add({ sourceUrl, href }: { sourceUrl?: string; href: string }) {
    if (!sourceUrl) return;
    const url = new URL(sourceUrl);
    links.set(normalizePath(url.pathname) + url.search, href);
  }

  for (const post of posts) {
    add(post);
    links.set(`/?p=${post.id}`, post.href);
    post.categories.forEach(add);
    post.tags.forEach(add);
  }
  for (const page of pages) {
    add(page);
    links.set(`/?page_id=${page.id}`, page.href);
  }
  links.set('/', '/');
  return links;
}

export function resolveLink(href: string, base: URL, links: Map<string, string>) {
  const url = URL.parse(href, base);
  if (!url || !['https:', 'http:', 'mailto:', 'tel:'].includes(url.protocol)) return;
  const fragment = url.hash ? `#wp-${url.hash.slice(1)}` : '';
  if (href.startsWith('#')) return fragment;
  if (!isLocal(url, base)) return url.href;

  const path = normalizePath(url.pathname);
  const target = links.get(path + url.search);
  if (target) return target + fragment;
  const page = links.get(path);
  if (page && path !== '/') return page + url.search + fragment;
  return publicUrl(url, base);
}
