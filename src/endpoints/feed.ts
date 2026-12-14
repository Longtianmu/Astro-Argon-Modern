/** 生成 RSS 2.0 与 Atom 1.0 订阅响应，按站点公开地址与永久 articleId 标识文章。 */
import siteConfig from '@/config';
import { getFeedPosts, type PostItem } from '@/content-sources';

import { pageUrl } from '@/server/site-url';
import { xml, xmlResponse } from '@/server/xml';

const { site } = siteConfig;
const home = pageUrl('/');
const description = site.description || site.subtitle || site.title;

function feedItem(post: PostItem) {
  const link = pageUrl(post.href);
  // 以公开站点和永久 ID 标识文章，改分类、别名（slug）或迁移内容源后仍是同一条订阅。
  const id = post.articleId ? home + '#' + post.articleId : link;
  return {
    id: xml(id), link: xml(link), title: xml(post.title), author: xml(post.author || site.author.name),
    published: post.publishedAt, updated: post.updatedAt ?? post.publishedAt, excerpt: xml(post.excerpt),
    categories: [...new Set([...post.categories, ...post.tags].map((term) => xml(term.name)))],
  };
}

type Item = ReturnType<typeof feedItem>;

function rssItem(item: Item) {
  // RSS 阅读器按 HTML 解析 description。CDATA 内保留转义后的纯文本。
  return `    <item>
      <title>${item.title}</title>
      <link>${item.link}</link>
      <guid isPermaLink="false">${item.id}</guid>
      <pubDate>${item.published.toUTCString()}</pubDate>
      <dc:creator>${item.author}</dc:creator>
      <description><![CDATA[${item.excerpt}]]></description>
      ${item.categories.map((name) => `<category>${name}</category>`).join('')}
    </item>`;
}

function atomEntry(item: Item) {
  return `  <entry>
    <id>${item.id}</id>
    <title>${item.title}</title>
    <link rel="alternate" href="${item.link}"/>
    <published>${item.published.toISOString()}</published>
    <updated>${item.updated.toISOString()}</updated>
    <author><name>${item.author}</name></author>
    <summary type="text">${item.excerpt}</summary>
    ${item.categories.map((name) => `<category term="${name}"/>`).join('')}
  </entry>`;
}

export async function feedResponse(format: 'rss' | 'atom') {
  const items = (await getFeedPosts()).map(feedItem);
  const updated = items.length ? new Date(Math.max(...items.map((item) => item.updated.getTime()))) : new Date();
  const self = xml(new URL(format + '.xml', home).href);
  if (format === 'rss') {
    return xmlResponse('application/rss+xml', `<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${xml(site.title)}</title>
    <link>${xml(home)}</link>
    <atom:link href="${self}" rel="self" type="application/rss+xml"/>
    <description>${xml(description)}</description>
    <language>${xml(site.lang)}</language>
    <lastBuildDate>${updated.toUTCString()}</lastBuildDate>
${items.map(rssItem).join('\n')}
  </channel>
</rss>`);
  }
  return xmlResponse('application/atom+xml', `<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="${xml(site.lang)}">
  <id>${self}</id>
  <title>${xml(site.title)}</title>
  <subtitle>${xml(description)}</subtitle>
  <link rel="self" href="${self}" type="application/atom+xml"/>
  <link rel="alternate" href="${xml(home)}"/>
  <author><name>${xml(site.author.name)}</name></author>
  <updated>${updated.toISOString()}</updated>
${items.map(atomEntry).join('\n')}
</feed>`);
}
