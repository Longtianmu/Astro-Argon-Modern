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

// Node 也会直接加载此模块以校验配置。只有 Astro 构建与运行时才有 BASE_URL。
const base = (import.meta.env?.BASE_URL ?? '/').replace(/\/+$/, '');

/** 主题生成的逻辑路由始终相对于部署目录。目录与路由同名时也要保留两段。 */
export function routeHref(path: string): string {
  return base + path;
}

function hasBase(value: string) {
  return value.startsWith(base) && (!value[base.length] || '/?#'.includes(value[base.length]));
}

/** 配置和正文允许已带前缀的地址。相对文件、外链、查询和锚点原样保留。 */
export function withBase(value: string): string;
export function withBase(value?: string): string | undefined;
export function withBase(value?: string) {
  if (!base || !value?.startsWith('/') || value.startsWith('//') || hasBase(value)) return value;
  return routeHref(value);
}

/** 当前请求进入路由匹配前去掉一层部署目录，保留原始编码。 */
export function withoutBase(path: string) {
  if (!base || !hasBase(path)) return path;
  const rest = path.slice(base.length);
  return rest.startsWith('/') ? rest : '/' + rest;
}

/** srcset 候选地址可包含逗号（例如 data URL），仅处理每个候选项的地址。 */
export function withBaseSrcset(value?: string) {
  if (!base || !value) return value;
  return value.replace(/(^\s*|,\s+|(?<=\s[\d.]+[wx]),)(\/[^\s,]*)/gi,
    (_, separator, src) => separator + withBase(src));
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
