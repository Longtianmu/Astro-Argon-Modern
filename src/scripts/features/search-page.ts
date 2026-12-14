/** 生产、开发和 WordPress 共用字面检索。Pagefind 的分词命中不能保证子串结果完整。 */
import type { SearchCard, SearchEntry } from '@/content-sources';
import { searchIndexFile } from '@/routes';
import { quantity, t } from '../../utils/i18n.ts';
import { paginationItems } from '@/utils/pagination';
import { parseHttpUrl, routeHref } from '@/utils/url';
import { byId } from '../core/dom';

function pageSize() {
  return Number(byId('argon-search-page')?.dataset.pageSize) || 30;
}

let cachedIndex: SearchEntry[] | undefined;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 仅缓存静态站已完成的请求，换页取消的请求不能被下一页复用。 */
async function loadSearchIndex(signal: AbortSignal): Promise<SearchEntry[]> {
  if (!import.meta.env.WORDPRESS && cachedIndex) return cachedIndex;
  const response = await fetch(routeHref('/' + searchIndexFile), { signal });
  if (!response.ok) throw new Error(t('搜索索引加载失败（HTTP {status}）', { status: response.status }));
  const entries: SearchEntry[] = await response.json();
  if (!Array.isArray(entries)) throw new Error('Invalid search index');
  if (!import.meta.env.WORDPRESS && !signal.aborted) cachedIndex = entries;
  return entries;
}

/** 从首个命中位置截取片段，仅在渲染结果时创建文本节点。 */
function snippet(entry: SearchEntry, pattern: RegExp): string {
  // 标题或摘要已能说明命中原因时，保持首页原有的摘要和卡片高度。
  if (entry.excerpt && (entry.title.search(pattern) >= 0 || entry.excerpt.search(pattern) >= 0)) return entry.excerpt;
  // 仅正文或标签命中时截取上下文。
  const source = [entry.plainText, entry.excerpt, ...entry.tags, ...entry.categories]
    .find((field) => field.search(pattern) >= 0) || entry.excerpt || entry.plainText;
  const start = Math.max(0, source.search(pattern) - 48);
  const end = Math.min(source.length, start + 180);
  return `${start ? '...' : ''}${source.slice(start, end)}${end < source.length ? '...' : ''}`;
}

function appendSnippet(parent: HTMLElement, text: string, highlight: RegExp): void {
  let cursor = 0;
  for (const match of text.matchAll(highlight)) {
    const mark = document.createElement('mark');
    mark.textContent = match[0];
    parent.append(text.slice(cursor, match.index), mark);
    cursor = match.index + match[0].length;
  }
  parent.append(text.slice(cursor));
}

function searchIndex(index: SearchEntry[], query: string, type: string) {
  const tokens = new Set(query.toLowerCase().split(/\s+/));
  // 短英文词按完整单词匹配，避免把代码里的 build 匹配到 UI；中文和长词保留子串匹配。
  const patterns = [...tokens]
    .sort((a, b) => b.length - a.length)
    .map((term) => /^[a-z]{1,2}$/.test(term) ? `\\b${term}\\b` : escapeRegExp(term));
  const terms = patterns.map((pattern) => new RegExp(pattern, 'i'));
  const highlight = new RegExp(patterns.join('|'), 'gi');
  const matches = index.filter((entry) => {
    if (type && entry.type !== type) return false;
    // 避免为每个关键词重复拼接整篇正文。
    const fields = [entry.title, entry.excerpt, ...entry.categories, ...entry.tags, entry.plainText];
    return terms.every((pattern) => fields.some((field) => pattern.test(field)));
  });
  return { matches, highlight };
}

function setHref(link: HTMLAnchorElement, href: string) {
  const url = parseHttpUrl(href, location.href);
  if (url) link.href = url.href;
}

/** 模板用语义元素和 data 属性标记插槽，样式类变更不影响填充。 */
function required<T extends HTMLElement = HTMLElement>(root: ParentNode, selector: string): T {
  const node = root.querySelector<T>(selector);
  if (!node) throw new Error('Missing search template element ' + selector);
  return node;
}

/** 字段、分隔符和图标来自 PostMeta。索引只决定可见内容和顺序。 */
function fillMeta(meta: HTMLElement, card: SearchCard) {
  // 索引条目缺少展示信息时仍可展示标题和链接。
  if (!card || !Array.isArray(card.visible) || (!card.pinned && !card.visible.length)) return meta.remove();
  const fields = new Map(Array.from(meta.querySelectorAll<HTMLElement>('[data-field]'), (field) => [field.dataset.field, field]));
  const divider = required(meta, '[data-meta-divider]');
  const lineBreak = required(meta, '[data-meta-break]');
  const sticky = required(meta, '[data-meta-pinned]');
  meta.replaceChildren();
  meta.classList.toggle('post-meta-only-reading', card.simpleMeta && !card.pinned && card.split === 0);
  if (card.pinned) meta.append(sticky);
  card.visible.forEach(({ id, text, links }, index) => {
    const field = fields.get(id);
    if (!field) return;
    if (meta.childElementCount) meta.append((index === card.split ? lineBreak : divider).cloneNode(true));
    const anchor = field.querySelector('a');
    anchor?.remove();
    if (anchor && links) {
      links.forEach(({ href, name }, i) => {
        if (i) field.append(',');
        const link = anchor.cloneNode(false) as HTMLAnchorElement;
        setHref(link, href);
        link.textContent = name;
        field.append(link);
      });
    } else if (id === 'published') {
      const time = required<HTMLTimeElement>(field, 'time');
      if (card.date) time.dateTime = card.date;
      if (card.dateTitle) time.title = card.dateTitle;
      time.textContent = text;
    } else field.append(text);
    meta.append(field);
  });
}

/** 布局已经由 PostCard 确定。只填充当前结果的内容，移除没有数据的插槽。 */
function buildResultCard(item: SearchEntry, highlight: RegExp): HTMLElement {
  const { card } = item;
  const template = required<HTMLTemplateElement>(document, '#search-card');
  const article = required(template.content, '[data-post-card]').cloneNode(true) as HTMLElement;
  const cover = item.cover && parseHttpUrl(item.cover, location.href);
  const image = required<HTMLImageElement>(article, '[data-search-image]');
  const separate = article.querySelector<HTMLAnchorElement>('[data-search-cover]');
  if (cover) {
    image.src = cover.href;
    if (separate) setHref(separate, item.href);
    else required(article, 'header').classList.add('has-cover');
  } else (separate ?? image).remove();

  const link = required<HTMLAnchorElement>(article, '[data-search-title]');
  setHref(link, item.href);
  const title = required(link, '[data-search-title-text]');
  appendSnippet(title, item.title || item.href, highlight);

  fillMeta(required(article, '[data-search-meta]'), card);
  const body = article.querySelector<HTMLElement>('[data-search-body]');
  if (body) {
    const text = snippet(item, highlight);
    if (text) appendSnippet(body.querySelector<HTMLElement>('[data-search-excerpt]') ?? body, text, highlight);
    else body.remove();
  }

  const tags = article.querySelector<HTMLElement>('[data-search-tags]');
  if (!tags) return article;
  if (!card?.tags?.length) tags.remove();
  else {
    const anchor = required<HTMLAnchorElement>(tags, 'a');
    anchor.remove();
    for (const { name, href } of card.tags) {
      const tag = anchor.cloneNode(false) as HTMLAnchorElement;
      setHref(tag, href);
      tag.textContent = name;
      tags.append(tag);
    }
  }
  return article;
}

function renderPagination(current: number, total: number): void {
  if (total <= 1) return;
  const template = required<HTMLTemplateElement>(document, '#search-pagination');
  const nav = template.content.cloneNode(true) as DocumentFragment;
  const list = required(nav, 'ul');
  const links = paginationItems(current, total).map(({ kind, page }) => {
    const item = required(list, '[data-kind="' + kind + '"]').cloneNode(true) as HTMLElement;
    const link = item.querySelector('a');
    if (link && page) {
      const url = new URL(location.href);
      url.hash = '';
      if (page === 1) url.searchParams.delete('page');
      else url.searchParams.set('page', String(page));
      link.href = url.href;
      if (kind === 'page' || kind === 'current') link.textContent = String(page);
    }
    return item;
  });
  list.replaceChildren(...links);
  template.after(nav);
}

export async function executeSearchPageQuery(
  query: string,
  type: string,
  requestedPage: number,
  signal: AbortSignal,
  restoredScrollY?: number,
): Promise<void> {
  const results = byId('argon-search-results');
  const summary = byId('argon-search-summary');
  const empty = byId('argon-search-empty');
  if (!results || !summary || !empty) return;
  let index: SearchEntry[];
  try {
    index = type === 'none' ? [] : await loadSearchIndex(signal);
  } catch {
    if (signal.aborted) return;
    summary.textContent = t('搜索服务暂时不可用，请刷新页面后重试');
    const error = document.createElement('p');
    error.className = 'argon-card p-6 text-center';
    error.textContent = t('无法加载站内搜索索引，请检查网络连接或稍后重试。');
    results.replaceChildren(error);
    return;
  }
  if (signal.aborted) return;
  const { matches, highlight } = searchIndex(index, query, type);
  summary.textContent = quantity(matches.length, '个结果');
  empty.hidden = matches.length > 0;
  if (type === 'none') {
    const hint = byId('argon-search-hint');
    if (hint) hint.textContent = t('似乎没有勾选任何分类');
  }
  // 只为当前页生成摘要和高亮节点。
  const size = pageSize();
  const pages = Math.ceil(matches.length / size);
  const page = Math.max(1, Math.min(requestedPage, pages));
  const items = matches.slice((page - 1) * size, page * size);
  results.replaceChildren(...items.map((item) => buildResultCard(item, highlight)));
  renderPagination(page, pages);
  if (restoredScrollY !== undefined) window.scrollTo({ top: restoredScrollY, behavior: 'instant' });
}
