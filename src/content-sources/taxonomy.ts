/** 统一生成分类、标签和文章的公开地址。 */
import siteConfig from '@/config';
import { formatDate } from '@/utils/date';
import { slugify } from '@/utils/slug';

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
  const resolveCategories = termResolver(categories.flat(), 'categories');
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
    const dateSegment = formatDate(post.publishedAt);
    const path = [refs[0].slug, dateSegment, post.slug].map(encodeURIComponent).join('/');
    const href = `/${path}`;
    if (seen.has(href)) {
      throw new Error(`文章 "${seen.get(href)}" 与 "${post.id}" 生成了相同路径：${href}`);
    }
    seen.set(href, post.id);
    const title = post.title.trim() || '无标题';
    return { ...post, title, categories: refs, tags: resolveTags(post.tags), href, dateSegment };
  });
}

export function groupByTerm(posts: PostItem[], key: 'categories' | 'tags'): TaxonomyItem[] {
  const groups = new Map<string, TaxonomyItem>();
  for (const post of posts) {
    for (const ref of post[key]) {
      const group = groups.get(ref.slug) ?? { ...ref, count: 0, posts: [] };
      group.posts.push(post);
      group.count += 1;
      groups.set(ref.slug, group);
    }
  }
  return Array.from(groups.values()).sort(
    (a, b) => b.count - a.count || a.name.localeCompare(b.name, siteConfig.site.lang),
  );
}
