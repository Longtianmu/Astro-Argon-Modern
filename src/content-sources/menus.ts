/**
 * 语义化导航菜单解析模块，将配置中的文章/分类/标签引用解析为实际路由地址。
 */

import type { MenuLeafItem, NavMenuItem, SiteConfig } from '@/config';
import { slugify } from '@/utils/slug';
import { isPathActive } from '@/utils/url';

import type {
  PostItem,
  ResolvedMenuLink,
  ResolvedNavMenuItem,
  SidebarData,
  TaxonomyItem,
} from './types';

/** 当前页面命中子项时，父级菜单也保持展开和高亮。 */
export function isMenuActive(path: string, item: ResolvedNavMenuItem): boolean {
  return Boolean(item.href && isPathActive(path, item.href)) ||
    Boolean(item.children?.some((child) => isMenuActive(path, child)));
}

/**
 * 根据文章唯一 ID 或短名 `slug` 查找目标文章；找不到或存在歧义时抛出明确错误。
 */
function resolvePostTarget(target: string, posts: PostItem[]): PostItem {
  const normalized = target.trim();
  const exactById = posts.find((post) => post.id === normalized);
  if (exactById) {
    return exactById;
  }

  const matchesBySlug = posts.filter((post) => post.slug === normalized);
  if (matchesBySlug.length === 1) {
    return matchesBySlug[0];
  }

  if (matchesBySlug.length > 1) {
    const matchedIds = matchesBySlug.map((post) => post.id).join(', ');
    throw new Error(
      `菜单引用文章 "${target}" 存在歧义，匹配到多篇文章: ${matchedIds}。请改用完整相对路径 ID。`,
    );
  }

  throw new Error(`菜单引用文章 "${target}" 不存在，请检查 src/config/site.config.ts。`);
}

/**
 * 先按规范名称精确匹配目标分类/标签；未命中时再按 `slug` 唯一匹配（存在多条歧义时直接抛错）。
 */
function resolveTaxonomyTarget(
  target: string,
  items: TaxonomyItem[],
  kindLabel: '分类' | '标签',
): TaxonomyItem {
  const normalized = target.trim().toLowerCase();
  const exactByName = items.find((item) => item.name.toLowerCase() === normalized);
  if (exactByName) {
    return exactByName;
  }

  const targetSlug = slugify(target);
  const matchesBySlug = items.filter((item) => item.slug === targetSlug);
  if (matchesBySlug.length === 1) {
    return matchesBySlug[0];
  }

  if (matchesBySlug.length > 1) {
    const matchedNames = matchesBySlug.map((item) => item.name).join(', ');
    throw new Error(
      `菜单引用${kindLabel} "${target}" 存在歧义，匹配到多个词条: ${matchedNames}。请改用精确展示名称。`,
    );
  }

  throw new Error(`菜单引用${kindLabel} "${target}" 不存在，请检查 src/config/site.config.ts。`);
}

/**
 * 将单个菜单叶子节点解析为包含确定 `href` 的链接对象。
 */
function resolveMenuLeaf(
  item: MenuLeafItem,
  posts: PostItem[],
  categories: TaxonomyItem[],
  tags: TaxonomyItem[],
): ResolvedMenuLink {
  if ('href' in item) {
    return {
      label: item.label,
      href: item.href,
      icon: item.icon,
      external: item.external,
    };
  }

  if ('post' in item) {
    const targetPost = resolvePostTarget(item.post, posts);
    return {
      label: item.label,
      href: targetPost.href,
      icon: item.icon,
    };
  }

  if ('category' in item) {
    const targetCategory = resolveTaxonomyTarget(item.category, categories, '分类');
    return {
      label: item.label,
      href: targetCategory.href,
      icon: item.icon,
    };
  }

  const targetTag = resolveTaxonomyTarget(item.tag, tags, '标签');
  return {
    label: item.label,
    href: targetTag.href,
    icon: item.icon,
  };
}

/**
 * 解析顶部导航栏菜单配置（支持叶子节点与带子菜单的分组节点）。
 */
function resolveNavMenuItem(
  item: NavMenuItem,
  posts: PostItem[],
  categories: TaxonomyItem[],
  tags: TaxonomyItem[],
): ResolvedNavMenuItem {
  if ('children' in item) {
    return {
      label: item.label,
      href: item.href,
      icon: item.icon,
      external: item.external,
      children: item.children.map((child) =>
        resolveMenuLeaf(child, posts, categories, tags),
      ),
    };
  }

  return resolveMenuLeaf(item, posts, categories, tags);
}

/**
 * 将站点配置中的语义化菜单引用统一解析为可直接渲染的路由链接。
 */
export function resolveMenus(
  config: SiteConfig,
  posts: PostItem[],
  categories: TaxonomyItem[],
  tags: TaxonomyItem[],
  source?: SidebarData['menus'],
): SidebarData['menus'] {
  return {
    brandText: config.navbar.brandText ?? source?.brandText ?? config.site.title,
    navbar: source?.navbar.length ? source.navbar : config.navbar.menus.map((item) =>
      resolveNavMenuItem(item, posts, categories, tags),
    ),
    leftbar: source?.leftbar.length ? source.leftbar : config.leftbar.menus.map((item) =>
      resolveMenuLeaf(item, posts, categories, tags),
    ),
  };
}
