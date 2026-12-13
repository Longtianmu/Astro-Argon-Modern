/** 统一生成分类、标签和文章的公开地址。 */
import siteConfig from '@/config';
import { formatDate } from '@/utils/date';
import { slugify } from '@/utils/slug';
import { displayTitle } from '@/utils/text';

import type { PostItem, SourcePost, TaxonomyItem, TaxonomyRef, Term } from './types';

/** 固定词条排序规则，站点切换语言后仍给重名短链接分配相同后缀。 */
function termResolver(terms: Term[], prefix: 'categories' | 'tags') {
  const refs = new Map<string, TaxonomyRef>();
  const used = new Set<string>();
  const key = (term: Term) => term.slug ?? term.name.trim().toLowerCase();

  for (const term of terms.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))) {
    const name = term.name.trim();
    if (!name || refs.has(key(term))) continue;

    const base = term.slug ?? slugify(name);
    let slug = base;
    let suffix = 2;
    while (used.has(slug)) slug = `${base}-${suffix++}`;
    used.add(slug);
    refs.set(key(term), { ...term, name, slug, href: `/${prefix}/${encodeURIComponent(slug)}` });
  }

  return (items: Term[]) => {
    const unique = new Set(items.map(key));
    return Array.from(unique, (id) => refs.get(id)).filter((ref) => ref !== undefined);
  };
}

export function resolvePosts(entries: SourcePost[]): PostItem[] {
  const uncategorized = { name: '未分类' };
  const categories = entries.map((post) =>
    post.categories.some((term) => term.name.trim()) ? post.categories : [uncategorized],
  );
  const resolveCategories = termResolver(
    categories.flat().concat(entries.flatMap((post) => post.categoryAncestors ?? [])),
    'categories',
  );
  const resolveTags = termResolver(entries.flatMap((post) => post.tags), 'tags');
  const articles = new Map<string, string>();
  const seen = new Map<string, string>();

  return entries.map((post, index) => {
    if (post.articleId) {
      if (articles.has(post.articleId)) {
        throw new Error(`文章 "${articles.get(post.articleId)}" 与 "${post.id}" 的 articleId 重复：${post.articleId}`);
      }
      articles.set(post.articleId, post.id);
    }
    const refs = resolveCategories(categories[index]);
    const categoryAncestors = post.categoryAncestors && resolveCategories(post.categoryAncestors);
    const dateSegment = formatDate(post.publishedAt);
    const path = [refs[0].slug, dateSegment, post.slug].map(encodeURIComponent).join('/');
    const href = `/${path}`;
    if (seen.has(href)) {
      throw new Error(`文章 "${seen.get(href)}" 与 "${post.id}" 生成了相同路径：${href}`);
    }
    seen.set(href, post.id);
    const title = displayTitle(post.title);
    return { ...post, title, categories: refs, categoryAncestors, tags: resolveTags(post.tags), href, dateSegment };
  });
}

/** 同标签优先，其次比较共同分类数。分数相同沿用索引中的发布时间倒序。 */
export function relatedPosts(
  current: PostItem, chronological: PostItem[], count: number,
  { relatedBy, relatedSort, relatedOrder = 'auto' }: Pick<typeof siteConfig.posts, 'relatedBy' | 'relatedSort'> &
    Partial<Pick<typeof siteConfig.posts, 'relatedOrder'>> = siteConfig.posts,
) {
  if (!count) return [];
  const tags = new Set(current.tags.map((term) => term.slug));
  const categories = new Set(current.categories.map((term) => term.slug));
  const ascending = ['oldest', 'title', 'author', 'id'].includes(relatedSort);
  const sign = relatedOrder === 'auto' || (relatedOrder === 'asc') === ascending ? 1 : -1;
  return chronological
    .filter((post) => post.id !== current.id)
    .map((post) => ({
      post,
      random: relatedSort === 'random' ? Math.random() : 0,
      tags: relatedBy === 'categories' ? 0 : post.tags.filter((term) => tags.has(term.slug)).length,
      categories: relatedBy === 'tags' ? 0 : post.categories.filter((term) => categories.has(term.slug)).length,
    }))
    .filter((match) => match.tags || match.categories)
    .sort((a, b) => {
      switch (relatedSort) {
        case 'newest': return sign * (b.post.publishedAt.getTime() - a.post.publishedAt.getTime());
        case 'oldest': return sign * (a.post.publishedAt.getTime() - b.post.publishedAt.getTime());
        case 'updated': return sign * ((b.post.updatedAt ?? b.post.publishedAt).getTime() - (a.post.updatedAt ?? a.post.publishedAt).getTime());
        case 'title': return sign * a.post.title.localeCompare(b.post.title, siteConfig.site.lang);
        case 'author': return sign * (a.post.author || siteConfig.site.author.name)
          .localeCompare(b.post.author || siteConfig.site.author.name, siteConfig.site.lang);
        case 'id': return sign * (a.post.articleId ?? a.post.id)
          .localeCompare(b.post.articleId ?? b.post.id, siteConfig.site.lang, { numeric: true });
        case 'random': return a.random - b.random;
        case 'relevance': return sign * (b.tags - a.tags || b.categories - a.categories);
      }
    })
    .slice(0, count)
    .map(({ post }) => post);
}

export function groupByTerm(posts: PostItem[], key: 'categories' | 'tags'): TaxonomyItem[] {
  const groups = new Map<string, TaxonomyItem>();
  for (const post of posts) {
    const refs = key === 'categories' && post.categoryAncestors
      ? post.categories.concat(post.categoryAncestors) : post[key];
    for (const ref of refs) {
      const group = groups.get(ref.slug) ?? { ...ref, count: 0, posts: [] };
      if (group.posts.at(-1) === post) continue;
      group.posts.push(post);
      group.count += 1;
      groups.set(ref.slug, group);
    }
  }
  return Array.from(groups.values()).sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name, siteConfig.site.lang),
  );
}
