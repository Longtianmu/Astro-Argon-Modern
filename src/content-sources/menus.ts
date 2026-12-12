/** 将本地配置中的文章、分类和标签引用解析为公开地址。 */
import type { NavMenuItem, SiteConfig } from '@/config';
import { slugify } from '@/utils/slug';
import { isPathActive } from '@/utils/url';

import type { PostItem, ResolvedNavMenuItem, SidebarData, TaxonomyItem } from './types';

/** 当前页面命中子项时，父级菜单也保持展开和高亮。 */
export function isMenuActive(path: string, item: ResolvedNavMenuItem): boolean {
  return Boolean(item.href && isPathActive(path, item.href)) ||
    Boolean(item.children?.some((child) => isMenuActive(path, child)));
}

/** 优先使用内容源的文章 ID，短名相同时要求明确指定 ID。 */
function resolvePostTarget(target: string, posts: PostItem[]): PostItem {
  const normalized = target.trim();
  const exactById = posts.find((post) => post.id === normalized);
  if (exactById) return exactById;

  const matchesBySlug = posts.filter((post) => post.slug === normalized);
  if (matchesBySlug.length === 1) return matchesBySlug[0];
  if (matchesBySlug.length > 1) {
    const matchedIds = matchesBySlug.map((post) => post.id).join(', ');
    throw new Error(`菜单引用文章 "${target}" 匹配到多篇文章，请指定其中一个 ID：${matchedIds}。`);
  }

  throw new Error(`菜单引用文章 "${target}" 不存在，请检查 src/config/site.config.ts。`);
}

/** 先匹配展示名称和源站原始短名，再尝试按本地规则生成的短名。 */
function resolveTaxonomyTarget(
  target: string,
  items: TaxonomyItem[],
  kindLabel: '分类' | '标签',
): TaxonomyItem {
  const raw = target.trim();
  const normalized = raw.toLowerCase();
  const exact = items.find((item) => item.name.toLowerCase() === normalized) ??
    items.find((item) => item.slug === raw);
  if (exact) return exact;

  const targetSlug = slugify(raw);
  const match = items.find((item) => item.slug === targetSlug);
  if (match) return match;
  throw new Error(`菜单引用${kindLabel} "${target}" 不存在，请检查 src/config/site.config.ts。`);
}

/** 顶栏和侧栏分别优先使用源站菜单，缺失时才解析对应的本地配置。 */
export function resolveMenus(
  config: SiteConfig,
  posts: PostItem[],
  categories: TaxonomyItem[],
  tags: TaxonomyItem[],
  source?: SidebarData['menus'],
): SidebarData['menus'] {
  function resolveItem(item: NavMenuItem): ResolvedNavMenuItem {
    if ('children' in item) return { ...item, children: item.children.map(resolveItem) };
    if ('href' in item) return item;

    const { label, icon } = item;
    if ('post' in item) return { label, icon, href: resolvePostTarget(item.post, posts).href };
    if ('category' in item) {
      return { label, icon, href: resolveTaxonomyTarget(item.category, categories, '分类').href };
    }
    return { label, icon, href: resolveTaxonomyTarget(item.tag, tags, '标签').href };
  }

  return {
    brandText: config.navbar.brandText ?? source?.brandText ?? config.site.title,
    navbar: source?.navbar.length ? source.navbar : config.navbar.menus.map(resolveItem),
    leftbar: source?.leftbar.length ? source.leftbar : config.leftbar.menus.map(resolveItem),
  };
}
