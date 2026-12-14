/** 将本地配置中的文章、分类和标签引用解析为公开地址。 */
import type { NavMenuItem, SiteConfig } from '@/config';
import { slugify } from '@/utils/slug';
import { routeHref, withBase } from '@/utils/url';

import type { PostItem, ResolvedNavMenuItem, SidebarData, TaxonomyItem } from './types';

type MissingTarget = 'skip' | 'error';

/** 菜单文章引用按永久 ID、源内 ID、唯一 slug 的顺序匹配。 */
function resolvePostTarget(target: string, posts: PostItem[], missingTarget: MissingTarget) {
  const normalized = target.trim();
  const exactById = posts.find((post) => post.articleId === normalized) ?? posts.find((post) => post.id === normalized);
  if (exactById) return exactById;

  const matchesBySlug = posts.filter((post) => post.slug === normalized);
  if (matchesBySlug.length === 1) return matchesBySlug[0];
  if (missingTarget === 'skip') return;
  if (matchesBySlug.length > 1) {
    const matchedIds = matchesBySlug.map((post) => post.articleId ?? post.id).join(', ');
    throw new Error(`菜单引用文章 "${target}" 匹配到多篇文章，请指定其中一个 ID：${matchedIds}。`);
  }

  throw new Error(`菜单引用文章 "${target}" 不存在，请运行 npm run config 检查导航菜单。`);
}

/** 依次尝试匹配展示名称、源站原始 slug，以及按本地规则规范化后的 slug。 */
function resolveTaxonomyTarget(target: string, items: TaxonomyItem[]) {
  const raw = target.trim();
  const normalized = raw.toLowerCase();
  const exact = items.find((item) => !item.fallback && item.name.toLowerCase() === normalized) ??
    items.find((item) => item.slug === raw);
  if (exact) return exact;

  const targetSlug = slugify(raw);
  return items.find((item) => item.slug === targetSlug);
}

/** 顶栏和侧栏分别优先使用源站菜单，缺失时才解析对应的本地配置。 */
export function resolveMenus(
  config: SiteConfig,
  posts: PostItem[],
  categories: TaxonomyItem[],
  tags: TaxonomyItem[],
  { missingTarget, source }: { missingTarget: MissingTarget; source?: SidebarData['menus'] },
): SidebarData['menus'] {
  function resolveItems(items: NavMenuItem[]): ResolvedNavMenuItem[] {
    return items.map(resolveItem).filter((item) => item !== undefined);
  }

  function resolveItem(item: NavMenuItem): ResolvedNavMenuItem | undefined {
    if ('children' in item) {
      const children = resolveItems(item.children);
      if (children.length) return { ...item, href: withBase(item.href), children };
      if (item.href) return { ...item, href: withBase(item.href), children: undefined };
      return;
    }
    if ('href' in item) return { ...item, href: withBase(item.href) };

    const { label, icon } = item;
    if ('post' in item) {
      const post = resolvePostTarget(item.post, posts, missingTarget);
      if (post) return { label, icon, href: routeHref(post.href) };
      return;
    }
    const category = 'category' in item;
    const target = category ? item.category : item.tag;
    const term = resolveTaxonomyTarget(target, category ? categories : tags);
    if (term) return { label, icon, href: routeHref(term.href) };
    if (missingTarget === 'error') {
      throw new Error(`菜单引用${category ? '分类' : '标签'} "${target}" 不存在，请运行 npm run config 检查导航菜单。`);
    }
  }

  return {
    brandText: config.navbar.brandText ?? source?.brandText ?? config.site.title,
    navbar: source?.navbar.length ? source.navbar : resolveItems(config.navbar.menus),
    leftbar: source?.leftbar.length ? source.leftbar : resolveItems(config.leftbar.menus),
  };
}
