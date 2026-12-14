/** 固定入口和页面命名策略均使用不带部署目录的逻辑路径。 */
export const bingRoute = '/_argon/bing.json';
export const wordpressMediaRoute = '/wp-media';

/** 两种内容源都保留这些文件名，静态构建还需校验对应产物。 */
export const publicationFiles = ['rss.xml', 'atom.xml', 'sitemap.xml', 'robots.txt'] as const;
export const searchIndexFile = 'search-index.json';

/** 系统默认分类的路径独立于界面语言。 */
export const uncategorizedSlug = '未分类';

/** 顶层独立页面直接使用 slug，子页面及与固定路由重名的页面放入独立命名空间。 */
const fixedRoutes = new Set(['archives', 'search', '404', searchIndexFile, ...publicationFiles]);
export function pageHref(slug: string, id: string, nested: boolean) {
  return nested || fixedRoutes.has(slug) ? '/pages/' + id : '/' + slug;
}

/** 首页和分类、标签归档的第一页都使用基础路径。 */
export function archiveHref(base: string, page: number) {
  if (page <= 1) return base;
  const path = base.endsWith('/') ? base.slice(0, -1) : base;
  return `${path}/page/${page}`;
}
