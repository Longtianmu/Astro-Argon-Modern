/** 首页排除过滤、年月归档及作者归集分组。 */
import siteConfig from '../config/index.ts';
import type { PostItem, TaxonomyRef } from './types';

/** 首页排除只影响列表和它的分页，不改变全文检索、永久链接和全站计数。 */
export function homePosts(posts: PostItem[], { excludeCategories, excludeTags } = siteConfig.posts) {
  if (!excludeCategories.length && !excludeTags.length) return posts;
  const matches = (terms: TaxonomyRef[], exclusions: string[]) =>
    terms.some(({ name, slug }) => exclusions.includes(name) || exclusions.includes(slug));
  return posts.filter((post) => !matches(post.categories, excludeCategories)
    && !matches(post.categoryAncestors ?? [], excludeCategories) && !matches(post.tags, excludeTags));
}

export const dateHref = (period: string) => '/archives/by/date/' + period;
export function authorHref(name: string) {
  // 保留大小写与标点差异，避免作者名称中的斜杠、点号等进入路径。
  const bytes = new TextEncoder().encode(name);
  const slug = btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''))
    .replaceAll('/', '_').replaceAll('+', '-').replace(/=+$/, '');
  return '/archives/by/author/' + slug;
}

export interface ArchiveCollection {
  name: string;
  href: string;
  period?: string;
  posts: PostItem[];
}

export function archiveCollections(posts: PostItem[]) {
  const groups = new Map<string, ArchiveCollection>();
  function add(href: string, name: string, post: PostItem, period?: string) {
    const group = groups.get(href) ?? { href, name, period, posts: [] };
    group.posts.push(post);
    groups.set(href, group);
  }
  for (const post of posts) {
    const year = post.dateSegment.slice(0, 4);
    const month = post.dateSegment.slice(0, 7);
    add(dateHref(year), year, post, year);
    if (siteConfig.posts.archiveMonths) add(dateHref(month), month, post, month);
    const author = post.author || siteConfig.site.author.name;
    if (siteConfig.posts.authorArchive && author) add(authorHref(author), author, post);
  }
  return groups;
}
