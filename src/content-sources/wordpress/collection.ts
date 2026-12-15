/** 分页读取公开内容。搜索在每页返回时提取文字，避免同时持有全站原始 HTML。 */
import { displayTitle } from '../display';
import { ContentUnavailable } from '../errors';
import { readBodies, type WordPressContent } from './bodies';
import { readCache, writeCache } from './cache';
import { pageSize, requestPublished } from './client';
import { plainText } from './plain-text';
import { renderedExcerpt, searchFields } from './text';

type Resource = 'posts' | 'pages';
type Published = Pick<WordPressContent, 'id' | 'content'>;

export async function listPublished<T extends Published, R>(
  resource: Resource,
  params: Record<string, string>,
  select: (item: T) => R,
  retry = true,
): Promise<R[]> {
  async function readPage(page: number) {
    const { items, headers } = await requestPublished<T>(resource, {
      per_page: String(pageSize),
      page: String(page),
      ...params,
    });
    const totalPages = Number(headers.get('X-WP-TotalPages') ?? 1);
    if (!Number.isSafeInteger(totalPages) || totalPages < 0) throw new ContentUnavailable('WordPress 分页信息无效');
    const total = headers.get('X-WP-Total');
    // 设密项也参与核对分页总数，但不解析或保留其正文。
    const rows = items.map((item) => [item.id, item.content.protected === false ? select(item) : undefined] as const);
    return { totalPages, total: total === null ? undefined : Number(total), rows };
  }

  const { totalPages, total, rows } = await readPage(1);
  // 文章、独立页面和首页导航会同时加载，每个集合最多并行读取两页。
  for (let page = 2; page <= totalPages; page += 2) {
    const batch = [readPage(page)];
    if (page < totalPages) batch.push(readPage(page + 1));
    for (const result of await Promise.all(batch)) {
      if (result.totalPages !== totalPages || result.total !== total) {
        // 发布或撤稿会移动分页边界。丢弃这一轮，最多从第一页重新读取一次。
        if (retry) return listPublished(resource, params, select, false);
        throw new ContentUnavailable('WordPress 分页期间内容已变化');
      }
      rows.push(...result.rows);
    }
  }
  const unique = new Map(rows);
  if (total !== undefined && (total !== rows.length || total !== unique.size)) {
    throw new ContentUnavailable('WordPress 返回的公开列表不完整');
  }
  return Array.from(unique.values()).filter((item): item is R => item !== undefined);
}

export function contentInfo(item: Omit<WordPressContent, 'content'>, cachedExcerpt?: string) {
  const dates = {
    publishedAt: new Date(item.date_gmt + 'Z'),
    updatedAt: new Date(item.modified_gmt + 'Z'),
  };
  const name = item._embedded?.author?.[0]?.name;
  return {
    ...dates,
    title: displayTitle(plainText(item.title.rendered)),
    author: name ? plainText(name) || undefined : undefined,
    excerpt: cachedExcerpt ?? renderedExcerpt(item.excerpt?.rendered, dates),
  };
}

type SearchFields = ReturnType<typeof searchFields>;
type CachedSearch = Record<string, { sourceExcerpt: string; fields: SearchFields }>;
type SearchResult<T> = { item: Omit<T, 'content'>; info: ReturnType<typeof contentInfo>; fields: SearchFields };

/** 每次搜索都按当前公开集合组装结果。复用文字，但重新取作者、标题、词条与特色图。 */
export async function searchPublished<T extends WordPressContent>(
  resource: Resource,
  params: Record<string, string>,
  retry = true,
): Promise<SearchResult<T>[]> {
  const key = `search/${resource}` as const;
  const cached = await readCache<CachedSearch>(key);
  const rows = await listPublished(resource, {
    ...params,
    _fields: params._fields + (cached ? ',content.protected' : ',content'),
  }, ({ content, ...item }: T) => {
    // 发布日期影响时间短代码。插件还可能在不修改文章的情况下更新 REST 摘要。
    const version = JSON.stringify([item.id, item.date_gmt, item.modified_gmt, item.link, item.excerpt?.rendered]);
    const hit = cached?.[version];
    const info = contentInfo(item, hit?.sourceExcerpt);
    const html = content.rendered;
    const fields = cached ? hit?.fields : typeof html === 'string' ? searchFields(html, info) : undefined;
    return { item, info, version, fields };
  });

  const missing = cached ? rows.filter((row) => !row.fields).map(({ item, info }) => ({
    id: item.id, sourceUrl: item.link, updatedAt: info.updatedAt, info,
  })) : [];
  const { bodies, changed } = await readBodies(resource, missing, ({ info }, body) => searchFields(body.html, info));
  if (changed && retry) return searchPublished<T>(resource, params, false);

  // 保持 REST 顺序。仅完整的新版本可以替换缓存，热命中不续期。
  const results: SearchResult<T>[] = [];
  const update = !cached || missing.length || Object.keys(cached).length !== rows.length;
  const texts: CachedSearch | undefined = update && !changed ? {} : undefined;
  for (const row of rows) {
    const fields = row.fields ?? bodies.get(String(row.item.id));
    if (!fields) continue;
    if (texts) texts[row.version] = { sourceExcerpt: row.info.excerpt, fields };
    results.push({ item: row.item, info: row.info, fields });
  }
  if (texts && results.length === rows.length) await writeCache(key, texts);
  return results;
}
