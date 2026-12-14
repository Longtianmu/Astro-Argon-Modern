/** 静态站点优先使用 Pagefind，开发和 WordPress 模式使用 JSON 索引。 */
import type { SearchEntry } from '@/content-sources';
import { quantity, t } from '../../utils/i18n.ts';
import { paginationItems } from '@/utils/pagination';
import { parseHttpUrl, routeHref } from '@/utils/url';
import { byId } from '../core/dom';

function pageSize() {
  return Number(byId('argon-search-page')?.dataset.pageSize) || 30;
}

interface SearchResultItem {
  title: string;
  url: string;
  excerpt: string;
  /** JSON 索引使用纯文本和高亮正则，Pagefind 自带高亮标记。 */
  highlight?: RegExp;
  titleHighlight?: RegExp;
  card?: SearchEntry['card'];
  cover?: string;
}

interface PagefindHit {
  data: () => Promise<{
    url: string;
    excerpt: string;
    meta?: { title?: string; cover?: string; card?: string; summary?: string };
  }>;
}

interface PagefindModule {
  options: (settings: { baseUrl: string }) => Promise<void>;
  init?: () => Promise<void>;
  search: (query: string, options?: { filters: { type: string } }) => Promise<{
    results: PagefindHit[];
  }>;
}

let cachedPagefind: PagefindModule | null | undefined;
let cachedIndex: SearchEntry[] | undefined;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function loadPagefind(): Promise<PagefindModule | null> {
  if (!byId('argon-search-page')?.hasAttribute('data-use-pagefind')) return null;
  if (cachedPagefind !== undefined) {
    return cachedPagefind;
  }

  try {
    const pfUrl = routeHref('/pagefind/pagefind.js');
    const mod = (await import(/* @vite-ignore */ pfUrl)) as PagefindModule;
    await mod.options({ baseUrl: routeHref('/') });
    if (typeof mod.init === 'function') {
      await mod.init();
    }
    cachedPagefind = mod;
    return mod;
  } catch {
    cachedPagefind = null;
    return null;
  }
}

/** 仅缓存静态站已完成的请求，换页取消的请求不能被下一页复用。 */
async function loadFallbackIndex(signal: AbortSignal): Promise<SearchEntry[]> {
  if (!import.meta.env.WORDPRESS && cachedIndex) return cachedIndex;
  const response = await fetch(routeHref('/search-index.json'), { signal });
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

function appendHighlight(parent: HTMLElement, text: string): void {
  const mark = document.createElement('mark');
  mark.textContent = text;
  parent.append(mark);
}

function appendSnippet(parent: HTMLElement, { excerpt, highlight }: SearchResultItem): void {
  if (highlight) {
    let cursor = 0;
    for (const match of excerpt.matchAll(highlight)) {
      parent.append(excerpt.slice(cursor, match.index));
      appendHighlight(parent, match[0]);
      cursor = match.index + match[0].length;
    }
    parent.append(excerpt.slice(cursor));
    return;
  }

  // Pagefind 返回的摘要已转义，用惰性 template 解码实体，只保留文本和高亮标记。
  const template = document.createElement('template');
  template.innerHTML = excerpt;
  for (const node of template.content.childNodes) {
    const text = node.textContent ?? '';
    if (node.nodeName === 'MARK') appendHighlight(parent, text);
    else if (node.nodeType === Node.TEXT_NODE) parent.append(text);
  }
}

function searchWithFallback(index: SearchEntry[], query: string, type: string): SearchResultItem[] {
  const tokens = new Set(query.toLowerCase().split(/\s+/));
  // 短英文词按完整单词匹配，避免把代码里的 build 匹配到 UI；中文和长词保留子串匹配。
  const patterns = [...tokens]
    .sort((a, b) => b.length - a.length)
    .map((term) => /^[a-z]{1,2}$/.test(term) ? `\\b${term}\\b` : escapeRegExp(term));
  const terms = patterns.map((pattern) => new RegExp(pattern, 'i'));
  const highlight = new RegExp(patterns.join('|'), 'gi');
  const matched: SearchResultItem[] = [];
  for (const entry of index) {
    if (type && entry.type !== type) continue;
    // 避免为每个关键词重复拼接整篇正文。
    const fields = [entry.title, entry.excerpt, ...entry.categories, ...entry.tags, entry.plainText];
    if (!terms.every((pattern) => fields.some((field) => pattern.test(field)))) continue;

    matched.push({
      title: entry.title,
      url: entry.href,
      cover: entry.cover,
      excerpt: snippet(entry, highlight),
      highlight,
      card: entry.card,
    });
  }

  return matched;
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
function fillMeta(meta: HTMLElement, card: SearchResultItem['card']) {
  if (!card || (!card.pinned && !card.visible.length)) return meta.remove();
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

/** 只克隆本站卡片模板，命中内容按文本和 mark 节点写入。 */
function buildResultCard(item: SearchResultItem): HTMLElement {
  const { card } = item;
  const style = card?.cardStyle ?? 'overlay';
  const template = required<HTMLTemplateElement>(document, '#search-card');
  const article = required(template.content, '[data-post-card]').cloneNode(true) as HTMLElement;
  article.dataset.style = style;
  const header = required(article, 'header');
  const cover = item.cover && parseHttpUrl(item.cover, location.href);
  const separate = required<HTMLAnchorElement>(article, '[data-search-cover]');
  const overlay = required<HTMLImageElement>(header, '[data-search-overlay]');
  if (cover && style === 'overlay') {
    overlay.src = cover.href;
    header.classList.add('has-cover');
  } else overlay.remove();
  if (cover && style !== 'overlay') {
    setHref(separate, item.url);
    required<HTMLImageElement>(separate, 'img').src = cover.href;
  } else separate.remove();

  const link = required<HTMLAnchorElement>(header, '[data-search-title]');
  setHref(link, item.url);
  const title = required(link, 'span');
  const highlight = item.titleHighlight ?? item.highlight;
  if (highlight) appendSnippet(title, { ...item, excerpt: item.title || item.url, highlight });
  else title.textContent = item.title || item.url;

  const body = required(article, '[data-search-body]');
  const meta = required(header, '[data-search-meta]');
  if (style === 'side') body.after(meta);
  fillMeta(meta, card);
  if (card?.showExcerpt === false || !item.excerpt) body.remove();
  else if (card?.excerptLines) {
    const excerpt = required(body, '[data-search-excerpt]');
    excerpt.style.webkitLineClamp = String(card.excerptLines);
    appendSnippet(excerpt, item);
  } else {
    body.replaceChildren();
    appendSnippet(body, item);
  }

  const tags = required(article, '[data-search-tags]');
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

async function resolvePagefindItems(hits: PagefindHit[], query: string): Promise<SearchResultItem[]> {
  const resolved = await Promise.all(hits.map((hit) => hit.data()));
  const titleHighlight = new RegExp(escapeRegExp(query), 'gi');
  return resolved.map(({ meta, url, excerpt }) => {
    const title = meta?.title || url;
    const summary = meta?.summary && decodeURIComponent(meta.summary);
    const useSummary = summary && (title.search(titleHighlight) >= 0 || summary.search(titleHighlight) >= 0);
    return {
      titleHighlight,
      title,
      cover: meta?.cover,
      card: meta?.card ? JSON.parse(decodeURIComponent(meta.card)) : undefined,
      url,
      excerpt: useSummary ? summary : excerpt || '',
      highlight: useSummary ? titleHighlight : undefined,
    };
  });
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
  const size = pageSize();
  const pageRange = (total: number) => {
    const pages = Math.ceil(total / size);
    const page = Math.max(1, Math.min(requestedPage, pages));
    return { pages, page, start: (page - 1) * size, end: page * size };
  };

  const show = (items: SearchResultItem[], total: number) => {
    if (signal.aborted) return;
    const { page, pages } = pageRange(total);
    summary.textContent = quantity(total, '个结果');
    empty.hidden = total > 0;
    if (!total && type === 'none') {
      const hint = byId('argon-search-hint');
      if (hint) hint.textContent = t('似乎没有勾选任何分类');
    }
    results.replaceChildren(...items.map(buildResultCard));
    renderPagination(page, pages);
    if (restoredScrollY !== undefined) {
      window.scrollTo({ top: restoredScrollY, behavior: 'instant' });
    }
  };

  if (type === 'none') {
    show([], 0);
    return;
  }
  // Pagefind 适合连续的中日韩文本。英文子串、带符号的标识符和多词查询按 JSON 索引匹配。
  const pagefind = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+$/u.test(query)
    ? await loadPagefind()
    : null;
  if (signal.aborted) return;
  if (pagefind) {
    let result: { items: SearchResultItem[]; total: number } | undefined;
    try {
      const { results: hits } = await pagefind.search('"' + query + '"', type ? { filters: { type } } : undefined);
      if (signal.aborted) return;
      // 只加载当前页分片。仅查询或分片出错、空命中时通过完整索引复核。
      if (hits.length) {
        const { start, end } = pageRange(hits.length);
        result = { items: await resolvePagefindItems(hits.slice(start, end), query), total: hits.length };
      }
    } catch {
      if (signal.aborted) return;
    }
    if (result) return show(result.items, result.total);
  }
  let index: SearchEntry[];
  try {
    index = await loadFallbackIndex(signal);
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
  const fallback = searchWithFallback(index, query, type);
  const { start, end } = pageRange(fallback.length);
  show(fallback.slice(start, end), fallback.length);
}
