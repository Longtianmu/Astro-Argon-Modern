/** 静态站点优先使用 Pagefind，开发和 WordPress 模式使用 JSON 索引。 */
import { navigate } from 'astro:transitions/client';

import type { SearchEntry } from '@/content-sources';
import { quantity, t } from '../../utils/i18n.ts';
import { paginationItems } from '@/utils/pagination';
import { parseHttpUrl, routeHref } from '@/utils/url';
import { byId, markElementBound } from '../core/dom';
import { setDrawerOpen, setMobileMenuOpen } from './navbar';

function pageSize() {
  return Number(byId('argon-search-page')?.dataset.pageSize) || 30;
}
const inputIds = ['navbar_search_input', 'navbar_mobile_search_input', 'leftbar_search_input'];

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
let cachedIndex: Promise<SearchEntry[]> | null = null;
let activeRequestId = 0;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function destroySearch(): void {
  activeRequestId += 1;
  if (import.meta.env.WORDPRESS) cachedIndex = null;
}

/** 关键词和筛选条件写入地址，让前进、后退和刷新都能恢复当前结果。 */
function searchNavigate(url: URL): void {
  url.searchParams.delete('page');
  url.hash = '';
  if (document.documentElement.dataset.navigation === 'document') {
    location.assign(url);
    return;
  }
  void navigate(url.href).catch(() => location.assign(url));
}

function bindSearchInputs(query: string): void {
  for (const id of inputIds) {
    const input = byId<HTMLInputElement>(id);
    if (!markElementBound(input)) continue;
    input.value = query;
    if (id === 'navbar_search_input') {
      byId('navbar_search_btn')?.addEventListener('click', () => {
        input.focus();
        input.select();
      });
    }
    if (id === 'leftbar_search_input') {
      input.addEventListener('focus', () => input.select());
    }

    // 只在正式提交时检索。输入法选字、清空或仅让输入框失焦均不更改结果。
    let composing = false;
    input.addEventListener('compositionstart', () => { composing = true; });
    input.addEventListener('compositionend', () => { composing = false; });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !composing && !event.isComposing) {
        event.preventDefault();
        input.blur();
      }
    });
    input.form?.addEventListener('submit', (event) => {
      event.preventDefault();
      if (composing) return;
      const word = input.value.trim();
      input.blur();
      if (id === 'navbar_mobile_search_input') setMobileMenuOpen(false);
      if (!word) return;
      setDrawerOpen(false);
      const url = byId('argon-search-page') ? new URL(location.href) : new URL(routeHref('/search'), location.href);
      url.searchParams.set('q', word);
      searchNavigate(url);
    });
  }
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

async function fetchIndex(): Promise<SearchEntry[]> {
  const response = await fetch(routeHref('/search-index.json'));
  if (!response.ok) throw new Error(t('搜索索引加载失败（HTTP {status}）', { status: response.status }));
  return response.json();
}

function loadFallbackIndex(): Promise<SearchEntry[]> {
  if (cachedIndex) return cachedIndex;
  const pending = fetchIndex().catch((error) => {
    if (cachedIndex === pending) cachedIndex = null;
    throw error;
  });
  cachedIndex = pending;
  return pending;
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

async function searchWithFallback(query: string, type: string): Promise<SearchResultItem[]> {
  const index = await loadFallbackIndex();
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

function node<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string) {
  const element = document.createElement(tag);
  element.className = className;
  if (text) element.textContent = text;
  return element;
}

function addIcon(parent: HTMLElement, icon: string) {
  const template = byId<HTMLTemplateElement>('search-icons');
  const image = template?.content.querySelector('[data-icon="' + CSS.escape(icon) + '"] svg');
  if (image) parent.append(image.cloneNode(true));
}

function linkTo(href: string, name = '') {
  const link = node('a', 'transition-colors', name);
  const url = parseHttpUrl(href, location.href);
  if (url) link.href = url.href;
  return link;
}

function addMeta(group: HTMLElement, card: SearchResultItem['card']) {
  if (!card || (!card.pinned && !card.visible.length)) return;
  const meta = node('div', 'post-meta flex flex-wrap items-center justify-center gap-x-2');
  if (card.simpleMeta && !card.pinned && card.split === 0) meta.classList.add('post-meta-only-reading');
  if (card.pinned) {
    const sticky = node('span', 'post-meta-detail post-meta-detail-sticky inline-flex items-center gap-1 font-semibold text-[#fb6340]');
    addIcon(sticky, 'thumb-tack');
    sticky.append(t('置顶'));
    meta.append(sticky);
  }
  card.visible.forEach(({ id, text, icon, links }, index) => {
    if (index || card.pinned) {
      const separator = index === card.split ? node('span', 'basis-full') : node('span', 'post-meta-divider opacity-50', '|');
      separator.setAttribute('aria-hidden', 'true');
      meta.append(separator);
    }
    const field = node('span', 'post-meta-detail inline-flex flex-wrap items-center gap-1');
    field.classList.add('post-meta-detail-' + (id === 'published' ? 'time' : id));
    addIcon(field, icon);
    if (links) {
      links.forEach(({ href, name }, i) => {
        if (i) field.append(',');
        field.append(linkTo(href, name));
      });
    } else if (id === 'published') {
      const time = node('time', '', text);
      time.dateTime = card.date ?? '';
      time.title = card.dateTitle ?? '';
      field.append(time);
    } else field.append(text);
    meta.append(field);
  });
  group.append(meta);
}

/** 只从本地模板复制图标，命中内容按文本和 mark 节点写入。 */
function buildResultCard(item: SearchResultItem): HTMLElement {
  const { card } = item;
  const style = card?.cardStyle ?? 'overlay';
  const article = node('article', 'post post-card argon-card flex scroll-mt-20 flex-col');
  article.dataset.postCard = '';
  article.dataset.style = style;
  const header = node('header', 'post-header');
  const cover = item.cover && parseHttpUrl(item.cover, location.href);
  if (cover) {
    const image = new Image();
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.src = cover.href;
    if (style === 'overlay') {
      image.className = 'post-thumbnail';
      header.classList.add('has-cover');
      header.append(image);
    } else {
      const coverLink = linkTo(item.url);
      coverLink.className = 'list-cover';
      coverLink.tabIndex = -1;
      coverLink.setAttribute('aria-hidden', 'true');
      coverLink.append(image);
      article.append(coverLink);
    }
  }
  const group = node('div', 'post-heading');
  const heading = node('h2', 'post-title');
  const link = linkTo(item.url);
  const title = node('span', '');
  const highlight = item.titleHighlight ?? item.highlight;
  if (highlight) appendSnippet(title, { ...item, excerpt: item.title || item.url, highlight });
  else title.textContent = item.title || item.url;
  link.append(title);
  heading.append(link);
  group.append(heading);
  if (style !== 'side') addMeta(group, card);
  header.append(group);
  article.append(header);
  if (card?.showExcerpt !== false && item.excerpt) {
    const body = node('p', 'post-content flex-1');
    if (card?.excerptLines) {
      const excerpt = node('span', 'excerpt');
      excerpt.style.webkitLineClamp = String(card.excerptLines);
      appendSnippet(excerpt, item);
      body.append(excerpt);
    } else appendSnippet(body, item);
    article.append(body);
  }
  if (style === 'side') addMeta(article, card);
  if (card?.tags?.length) {
    const tags = node('div', 'post-tags flex flex-wrap items-center gap-2');
    addIcon(tags, 'tags');
    for (const { name, href } of card.tags) {
      const tag = linkTo(href, name);
      tag.rel = 'tag';
      tags.append(tag);
    }
    article.append(tags);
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
  const template = byId<HTMLTemplateElement>('search-pagination');
  if (!template || total <= 1) return;
  const nav = template.content.cloneNode(true) as DocumentFragment;
  const list = nav.querySelector('ul')!;
  const links = paginationItems(current, total).map(({ kind, page }) => {
    const item = list.querySelector('[data-kind="' + kind + '"]')!.cloneNode(true) as HTMLElement;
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

async function executeSearchPageQuery(
  query: string,
  type: string,
  requestedPage: number,
  restoredScrollY?: number,
): Promise<void> {
  const results = byId('argon-search-results');
  const summary = byId('argon-search-summary');
  const empty = byId('argon-search-empty');
  if (!results || !summary || !empty) return;
  const requestId = ++activeRequestId;
  const size = pageSize();
  const pageRange = (total: number) => {
    const pages = Math.ceil(total / size);
    const page = Math.max(1, Math.min(requestedPage, pages));
    return { pages, page, start: (page - 1) * size, end: page * size };
  };

  const show = (items: SearchResultItem[], total: number) => {
    if (requestId !== activeRequestId) return;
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
  summary.textContent = t('正在搜索…');
  // Pagefind 适合连续的中日韩文本。英文子串、带符号的标识符和多词查询按 JSON 索引匹配。
  const pagefind = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+$/u.test(query)
    ? await loadPagefind()
    : null;
  if (requestId !== activeRequestId) return;
  if (pagefind) {
    try {
      const { results: hits } = await pagefind.search('"' + query + '"', type ? { filters: { type } } : undefined);
      if (requestId !== activeRequestId) return;
      // 只加载当前页分片。异常或空命中时仍通过完整索引复核。
      if (hits.length) {
        const { start, end } = pageRange(hits.length);
        show(await resolvePagefindItems(hits.slice(start, end), query), hits.length);
        return;
      }
    } catch {
      if (requestId !== activeRequestId) return;
    }
  }
  try {
    const fallback = await searchWithFallback(query, type);
    const { start, end } = pageRange(fallback.length);
    show(fallback.slice(start, end), fallback.length);
  } catch {
    if (requestId !== activeRequestId) return;
    summary.textContent = t('搜索服务暂时不可用，请刷新页面后重试');
    results.replaceChildren(node('p', 'argon-card p-6 text-center', t('无法加载站内搜索索引，请检查网络连接或稍后重试。')));
  }
}

export function initSearchAndFilter(restoredScrollY?: number): void {
  const params = new URLSearchParams(location.search);
  const page = byId('argon-search-page');
  const query = page ? params.get('q')?.trim() ?? '' : '';
  bindSearchInputs(query);
  if (!markElementBound(page)) return;
  const filter = byId('search-type');
  if (!query) {
    if (filter) filter.hidden = true;
    return;
  }

  const heading = byId('argon-search-query');
  if (heading) heading.textContent = query;
  for (const affix of document.querySelectorAll<HTMLElement>('[data-search-affix]')) affix.hidden = false;
  let type = '';
  if (filter) {
    const inputs = Array.from(filter.querySelectorAll<HTMLInputElement>('input'));
    const types = params.get('post_type')?.split(',');
    for (const input of inputs) input.checked = types ? types.includes(input.value) : input.defaultChecked;
    const checked = () => inputs.filter((input) => input.checked).map((input) => input.value);
    const selected = checked();
    if (selected.length !== inputs.length) type = selected[0] ?? 'none';
    filter.addEventListener('change', () => {
      const url = new URL(location.href);
      url.searchParams.set('post_type', checked().join(',') || 'none');
      searchNavigate(url);
    });
  }
  const number = Number(params.get('page'));
  void executeSearchPageQuery(query, type, Number.isSafeInteger(number) && number > 0 ? number : 1, restoredScrollY);
}
