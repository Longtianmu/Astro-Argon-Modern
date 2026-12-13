/** 旧站的 slug 可能含有非 UTF-8 转义字符，保留原值供路由统一编码。 */
export function decodeSegment(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** 解码路径后去除尾斜杠，根路径保留为 /。 */
export function normalizePath(pathname: string): string {
  const cleaned = decodeSegment(pathname).replace(/\/+$/, '');
  return cleaned || '/';
}

/** 站内公开路径以根目录为基准，保留外链、锚点和查询参数。 */
export function siteHref(value: string) {
  return !value || /^(?:[/#?]|[a-z][\w+.-]*:)/i.test(value) ? value : '/' + value;
}

/**
 * 按路径段边界判断导航菜单项是否匹配当前页面路径。
 * 忽略外链、锚点与带查询参数的筛选链接，避免 `/posts/foo` 误匹配 `/posts/foo-bar`。
 */
export function isPathActive(currentPath: string, itemHref: string): boolean {
  const href = itemHref.trim();
  if (!href || /^(?:#|\/\/|[a-z][\w+.-]*:)/i.test(href) || href.includes('?')) return false;

  const curr = normalizePath(currentPath);
  const target = normalizePath(href);

  if (target === '/') {
    return curr === '/';
  }

  return curr === target || curr.startsWith(`${target}/`);
}

/** 顶层独立页面直接使用 slug，子页面及与固定路由重名的页面放入独立命名空间。 */
const fixedRoutes = new Set(['archives', 'search', '404', 'search-index.json', 'rss.xml', 'atom.xml', 'sitemap.xml', 'robots.txt']);
export function pageHref(slug: string, id: string, nested: boolean) {
  return nested || fixedRoutes.has(slug) ? '/pages/' + id : '/' + slug;
}

/** 首页和分类、标签归档的第一页都使用基础路径。 */
export function archiveHref(base: string, page: number) {
  if (page <= 1) return base;
  const path = base.endsWith('/') ? base.slice(0, -1) : base;
  return `${path}/page/${page}`;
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
