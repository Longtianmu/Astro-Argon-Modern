/** 固定入口和页面命名策略均使用不带部署目录的逻辑路径。 */
export const bingRoute = '/_argon/bing.json';

/** 保留既有永久链接及 WordPress 旧地址，不随显示语言改变。 */
export const uncategorizedSlug = '未分类';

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
