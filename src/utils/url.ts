/**
 * 路由路径规范化、导航激活态判定与首页筛选链接解析工具模块。
 */

/** 首页筛选链接的分类或标签参数 */
export interface HomeFilterParams {
  category?: string;
  tag?: string;
}

/**
 * 规范化路径字符串：去除非根路径末尾多余的斜杠。
 */
export function normalizePath(pathname: string): string {
  if (!pathname) return '/';
  const cleaned = pathname.replace(/\/+$/, '');
  return cleaned || '/';
}

/**
 * 按路径段边界判断导航菜单项是否匹配当前页面路径。
 * 忽略外链、锚点与带查询参数的筛选链接，避免 `/posts/foo` 误匹配 `/posts/foo-bar`。
 */
export function isPathActive(currentPath: string, itemHref: string): boolean {
  const href = itemHref.trim();
  if (
    !href ||
    href.startsWith('#') ||
    href.startsWith('http://') ||
    href.startsWith('https://') ||
    href.startsWith('mailto:') ||
    href.startsWith('tel:') ||
    href.includes('?')
  ) {
    return false;
  }

  const curr = normalizePath(currentPath);
  const target = normalizePath(href);

  if (target === '/') {
    return curr === '/';
  }

  return curr === target || curr.startsWith(`${target}/`);
}

/**
 * 解析指向首页分类或标签筛选的链接（如 `/?category=...` 或 `/?tag=...`）。
 */
export function extractHomeFilter(href: string): HomeFilterParams {
  const trimmed = href.trim();
  if (!trimmed.startsWith('/?')) {
    return {};
  }

  const params = new URLSearchParams(trimmed.slice(2));
  const category = params.get('category')?.trim() || undefined;
  const tag = params.get('tag')?.trim() || undefined;

  return { category, tag };
}
