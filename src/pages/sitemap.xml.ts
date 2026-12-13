/** XML 站点地图输出路由（/sitemap.xml）。 */
import type { APIRoute } from 'astro';

import siteConfig from '@/config';
import { getSitemapData } from '@/content-sources';
import { archiveCollections, homePosts } from '@/content-sources/archives';
import { pageUrl } from '@/utils/site-url';
import { xml, xmlResponse } from '@/endpoints/xml';
import { archiveHref } from '@/utils/url';

export const GET: APIRoute = async () => {
  const { posts, pages, terms } = await getSitemapData();
  const urls = new Map<string, Date | undefined>();
  const frontPage = pages.find((item) => item.frontPage);
  urls.set('/', frontPage?.updatedAt);
  urls.set('/archives', undefined);

  function addPagination(base: string, count: number) {
    const total = Math.ceil(count / siteConfig.pagination.pageSize);
    for (let page = 2; page <= total; page++) urls.set(archiveHref(base, page), undefined);
  }

  // WordPress 使用独立页作为首页时，文章列表才有单独的第一页。
  if (frontPage) urls.set('/page/1', undefined);
  addPagination('/', homePosts(posts).length);
  for (const group of archiveCollections(posts).values()) {
    urls.set(group.href, undefined);
    addPagination(group.href, group.posts.length);
  }
  for (const post of posts) urls.set(post.href, post.updatedAt ?? post.publishedAt);
  for (const page of pages) {
    if (!page.frontPage) urls.set(page.href, page.updatedAt);
  }
  for (const term of terms) {
    urls.set(term.href, undefined);
    addPagination(term.href, term.count);
  }

  const entries = Array.from(urls, ([href, date]) => {
    const lastmod = date ? `<lastmod>${date.toISOString()}</lastmod>` : '';
    return `  <url><loc>${xml(pageUrl(href))}</loc>${lastmod}</url>`;
  });
  return xmlResponse('application/xml', `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>`);
};
