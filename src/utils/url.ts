/**
 * 路由路径规范化与导航激活态判定工具模块。
 */

/**
 * 规范化路径字符串：先解码百分号编码的 UTF-8 路径，再去除非根路径末尾多余的斜杠。
 */
export function normalizePath(pathname: string): string {
  if (!pathname) return '/';

  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    // 非法百分号编码时保留原字符串，避免运行时抛出 URIError
  }

  const cleaned = decoded.replace(/\/+$/, '');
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

/** 顶层独立页面使用短名，子页面及与固定路由重名的页面使用独立命名空间。 */
export function pageHref(slug: string, id: string, nested: boolean) {
  return nested || slug === 'archives' || slug === 'search' ? '/pages/' + id : '/' + slug;
}

/** 解析可选的外部输入，具体协议由各使用场景决定。 */
export function tryParseUrl(value?: string, base?: URL | string): URL | undefined {
  if (typeof value !== 'string' || !value.trim()) return;
  try {
    return new URL(value, base);
  } catch {
    return;
  }
}

/** 只接受网络地址。传入基准地址时也允许解析相对路径。 */
export function parseHttpUrl(value?: string, base?: URL | string): URL | undefined {
  const url = tryParseUrl(value, base);
  if (url?.protocol === 'https:' || url?.protocol === 'http:') return url;
}
