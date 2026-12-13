/** 静态站点优先使用 Pagefind，开发和 WordPress 模式使用 JSON 索引。 */
import { navigate } from 'astro:transitions/client';

import type { SearchEntry } from '@/content-sources';
import { t } from '../../utils/i18n.ts';
import { normalizePath, parseHttpUrl } from '@/utils/url';
import { byId, markElementBound } from '../core/dom';
import { setDrawerOpen, setMobileMenuOpen } from './navbar';

function pageSize() {
  return Number(byId('argon-search-page')?.dataset.pageSize) || 30;
}
const navbarInputIds = ['navbar_search_input', 'navbar_mobile_search_input'];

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
    meta?: { title?: string; cover?: string; card?: string };
  }>;
}

interface PagefindModule {
  init?: () => Promise<void>;
  search: (query: string, options?: { filters: { type: string } }) => Promise<{
    results: PagefindHit[];
  }>;
}

interface SearchPaginationState {
  pageUrl: string;
  totalCount: number;
  shownCount: number;
  pagefindHits?: PagefindHit[];
  query: string;
  fallbackItems?: SearchResultItem[];
}

let cachedPagefind: PagefindModule | null | undefined;
let cachedIndex: Promise<SearchEntry[]> | null = null;
let searchDebounceTimer: number | undefined;
let activeRequestId = 0;
let currentQuery: string | undefined;
let paginationState: SearchPaginationState | null = null;

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 同页锚点跳转不改变搜索结果，后退到其他查询时则不能再写入历史项。 */
function searchPageUrl(): string {
  return window.location.pathname + window.location.search;
}

export function destroySearch(): void {
  activeRequestId += 1;
  currentQuery = undefined;
  if (import.meta.env.WORDPRESS) cachedIndex = null;
  window.clearTimeout(searchDebounceTimer);
  paginationState = null;
}

/** 防抖等待期间可能已切换到另一个搜索框，只有显式提交或清空时才覆盖正在编辑的值。 */
function syncSearchInputs(value: string, editing: Element | null = null): void {
  for (const id of [...navbarInputIds, 'leftbar_search_input', 'search_page_input']) {
    const input = byId<HTMLInputElement>(id);
    if (input && input !== editing && input.value !== value) input.value = value;
  }
}

/** 顶栏和侧栏共用搜索提交逻辑，在搜索页内直接复用已加载的索引。 */
function submitSearch(input: HTMLInputElement): void {
  const q = input.value.trim();
  if (!q) {
    input.focus();
    return;
  }

  setMobileMenuOpen(false);
  setDrawerOpen(false);
  const pageInput = byId<HTMLInputElement>('search_page_input');
  if (pageInput) {
    void executeSearchPageQuery(q, 'submit');
    pageInput.focus({ preventScroll: true });
    pageInput.scrollIntoView({ block: 'center' });
    return;
  }

  const targetUrl = `/search?q=${encodeURIComponent(q)}`;
  if (document.documentElement.dataset.navigation === 'document') {
    location.assign(targetUrl);
    return;
  }
  void navigate(targetUrl).catch(() => {
    window.location.href = targetUrl;
  });
}

async function loadPagefind(): Promise<PagefindModule | null> {
  if (!byId('argon-search-page')?.hasAttribute('data-use-pagefind')) return null;
  if (cachedPagefind !== undefined) {
    return cachedPagefind;
  }

  try {
    const pfUrl = '/pagefind/pagefind.js';
    const mod = (await import(/* @vite-ignore */ pfUrl)) as PagefindModule;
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
  const response = await fetch('/search-index.json');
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
  // 命中手写摘要或标签时，让结果显示真正包含关键词的字段。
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

function linkTo(href: string, name = '', external = false) {
  const link = node('a', 'transition-colors', name);
  const url = parseHttpUrl(href, location.href);
  if (url) link.href = url.href;
  if (external) {
    link.target = '_blank';
    link.rel = 'noopener';
  }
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
        field.append(linkTo(href, name, id === 'categories'));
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
      const tag = linkTo(href, name, true);
      tag.rel = 'tag noopener';
      tags.append(tag);
    }
    article.append(tags);
  }
  return article;
}

function syncLoadMoreButton(resultsEl: HTMLElement): void {
  byId('argon-search-load-more-wrap')?.remove();
  if (!paginationState || paginationState.shownCount >= paginationState.totalCount) {
    return;
  }

  const remaining = paginationState.totalCount - paginationState.shownCount;
  const wrap = document.createElement('div');
  wrap.id = 'argon-search-load-more-wrap';
  wrap.className = 'flex justify-center pt-2';

  const button = document.createElement('button');
  button.id = 'argon-search-load-more';
  button.type = 'button';
  button.className =
    'argon-card argon-accent-text px-5 py-2 text-sm font-semibold hover:bg-[var(--argon-surface-muted)] transition-colors cursor-pointer';
  button.textContent = t('加载更多（剩余 {count} 条）', { count: remaining });
  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      await appendNextSearchPage();
    } catch {
      button.textContent = t('加载失败，点击重试');
    } finally {
      button.disabled = false;
    }
  });

  wrap.appendChild(button);
  resultsEl.after(wrap);
}

/** 只记录当前历史项的分页进度，保留 Astro 管理的位置和导航索引。 */
function saveSearchCount(count: number, url?: URL): void {
  window.history.replaceState({ ...window.history.state, argonSearchCount: count }, '', url);
}

async function resolvePagefindItems(hits: PagefindHit[], query: string): Promise<SearchResultItem[]> {
  const resolved = await Promise.all(hits.map((hit) => hit.data()));
  const titleHighlight = new RegExp(escapeRegExp(query), 'gi');
  return resolved.map(({ meta, url, excerpt }) => ({
    titleHighlight,
    title: meta?.title || url,
    cover: meta?.cover,
    card: meta?.card ? JSON.parse(decodeURIComponent(meta.card)) : undefined,
    url,
    excerpt: excerpt || '',
  }));
}

async function appendNextSearchPage(): Promise<void> {
  const resultsEl = byId('argon-search-results');
  if (!resultsEl || !paginationState) return;

  const state = paginationState;
  const nextEnd = Math.min(state.totalCount, state.shownCount + pageSize());
  let nextItems: SearchResultItem[] = [];

  if (state.pagefindHits) {
    nextItems = await resolvePagefindItems(state.pagefindHits.slice(state.shownCount, nextEnd), state.query);
  } else if (state.fallbackItems) {
    nextItems = state.fallbackItems.slice(state.shownCount, nextEnd);
  }

  if (state !== paginationState || state.pageUrl !== searchPageUrl()) return;
  byId('argon-search-load-more-wrap')?.remove();
  if (nextItems.length > 0) {
    resultsEl.append(...nextItems.map(buildResultCard));
    state.shownCount = nextEnd;
    saveSearchCount(nextEnd);
  }
  syncLoadMoreButton(resultsEl);
}

function renderSearchResults(
  query: string,
  items: SearchResultItem[],
  totalCount: number,
  restoredScrollY?: number,
): void {
  const resultsEl = byId('argon-search-results');
  const summaryEl = byId('argon-search-summary');
  const emptyEl = byId('argon-search-empty');
  if (!resultsEl) return;

  byId('argon-search-load-more-wrap')?.remove();
  const trimmed = query.trim();
  if (!trimmed) {
    resultsEl.replaceChildren();
    if (summaryEl) {
      summaryEl.textContent = t('请输入关键词检索标题、分类、标签与正文内容');
    }
    emptyEl?.classList.add('hidden');
    return;
  }

  if (summaryEl) {
    summaryEl.textContent = t('关键词“{query}”共找到 {count} 条结果', { query: trimmed, count: totalCount });
  }

  if (totalCount === 0 || items.length === 0) {
    resultsEl.replaceChildren();
    emptyEl?.classList.remove('hidden');
    return;
  }

  emptyEl?.classList.add('hidden');
  resultsEl.replaceChildren(...items.map(buildResultCard));
  syncLoadMoreButton(resultsEl);
  if (restoredScrollY !== undefined) {
    window.scrollTo({ top: restoredScrollY, behavior: 'instant' });
  }
}

function renderSearchError(): void {
  byId('argon-search-load-more-wrap')?.remove();
  currentQuery = undefined;
  const resultsEl = byId('argon-search-results');
  const summaryEl = byId('argon-search-summary');
  const emptyEl = byId('argon-search-empty');
  paginationState = null;

  if (summaryEl) {
    summaryEl.textContent = t('搜索服务暂时不可用，请刷新页面后重试');
  }
  emptyEl?.classList.add('hidden');
  if (resultsEl) {
    const message = document.createElement('div');
    message.className = 'argon-card p-6 text-center text-sm text-[var(--argon-text-secondary)]';
    message.textContent = t('无法加载站内搜索索引，请检查网络连接或稍后重试。');
    resultsEl.replaceChildren(message);
  }
}

async function executeSearchPageQuery(
  query: string,
  trigger: 'init' | 'input' | 'submit',
  restoredScrollY?: number,
): Promise<void> {
  window.clearTimeout(searchDebounceTimer);
  const trimmed = query.trim();
  syncSearchInputs(query, trigger === 'input' ? document.activeElement : null);
  // 输入防抖和表单提交可能紧接着发生，保留进行中的请求和已展开的分页。
  const scope = byId('search-type');
  const selected = scope?.querySelectorAll<HTMLInputElement>('input:checked');
  const type = !selected || selected.length === 2 ? '' : selected[0]?.value ?? 'none';
  const key = type + ':' + trimmed;
  if (key === currentQuery) return;
  currentQuery = key;
  const requestId = ++activeRequestId;
  paginationState = null;
  byId('argon-search-load-more-wrap')?.remove();

  if (trigger !== 'init' && normalizePath(window.location.pathname) === '/search') {
    const url = new URL(window.location.href);
    if (trimmed) {
      url.searchParams.set('q', trimmed);
    } else {
      url.searchParams.delete('q');
    }
    if (type) url.searchParams.set('post_type', type === 'none' ? '' : type);
    else url.searchParams.delete('post_type');
    saveSearchCount(pageSize(), url);
  }

  if (!trimmed || type === 'none') {
    renderSearchResults('', [], 0);
    const hint = byId('argon-search-summary');
    if (hint && type === 'none') hint.textContent = t('请至少选择一种搜索范围');
    return;
  }

  const pageUrl = searchPageUrl();
  const summary = byId('argon-search-summary');
  if (summary) summary.textContent = t('正在搜索…');
  byId('argon-search-empty')?.classList.add('hidden');
  const savedCount = window.history.state?.argonSearchCount;
  const initialCount = restoredScrollY !== undefined && Number.isSafeInteger(savedCount)
    ? Math.max(pageSize(), savedCount)
    : pageSize();
  // Pagefind 适合连续的中日韩文本。英文子串、带符号的标识符和多词查询统一按 JSON 索引匹配。
  const pagefind = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+$/u.test(trimmed)
    ? await loadPagefind()
    : null;
  if (requestId !== activeRequestId) return;

  if (pagefind) {
    try {
      const { results: hits } = await pagefind.search(`"${trimmed}"`, type ? { filters: { type } } : undefined);
      if (requestId !== activeRequestId) return;
      // Pagefind 分片加载失败时也可能返回空数组，此时用 JSON 索引再次核对。
      if (hits.length) {
        const mapped = await resolvePagefindItems(hits.slice(0, initialCount), trimmed);
        if (requestId !== activeRequestId) return;
        paginationState = {
          pageUrl,
          totalCount: hits.length,
          shownCount: mapped.length,
          query: trimmed,
          pagefindHits: hits,
        };
        renderSearchResults(trimmed, mapped, hits.length, restoredScrollY);
        return;
      }
    } catch {
      if (requestId !== activeRequestId) return;
      // Pagefind 异常时自动回退到 JSON 索引
    }
  }

  try {
    const fallbackItems = await searchWithFallback(trimmed, type);
    if (requestId !== activeRequestId) return;

    const initialItems = fallbackItems.slice(0, initialCount);
    paginationState = {
      pageUrl,
      totalCount: fallbackItems.length,
      shownCount: initialItems.length,
      query: trimmed,
      fallbackItems,
    };
    renderSearchResults(trimmed, initialItems, fallbackItems.length, restoredScrollY);
  } catch {
    if (requestId !== activeRequestId) return;
    renderSearchError();
  }
}

export function initSearchAndFilter(restoredScrollY?: number): void {
  const params = new URLSearchParams(window.location.search);
  const initialQuery = params.get('q') || '';
  const searchPageEl = byId('argon-search-page');

  if (searchPageEl) {
    const filter = byId('search-type');
    if (markElementBound(filter)) {
      // 未提供参数时默认全选，原版链接中的空参数表示用户取消了全部选项。
      const types = params.get('post_type')?.split(',');
      for (const input of filter.querySelectorAll<HTMLInputElement>('input')) {
        input.checked = !types || types.includes(input.value);
      }
      filter.addEventListener('change', () => {
        void executeSearchPageQuery(byId<HTMLInputElement>('search_page_input')?.value ?? '', 'submit');
      });
    }
    void executeSearchPageQuery(initialQuery, 'init', restoredScrollY);
  } else {
    syncSearchInputs(initialQuery);
  }

  for (const id of navbarInputIds) {
    const input = byId<HTMLInputElement>(id);
    if (!markElementBound(input)) continue;
    if (id === 'navbar_search_input' && input.closest('[data-collapse-search]')) {
      const button = byId('navbar_search_btn');
      button?.addEventListener('click', (event) => {
        if ((input.parentElement?.clientWidth ?? 0) > 48) return;
        event.preventDefault();
        input.focus();
        input.select();
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.preventDefault(); input.blur(); }
      });
    }
    input.form?.addEventListener('submit', (event) => {
      event.preventDefault();
      submitSearch(input);
    });
  }

  const leftInput = byId<HTMLInputElement>('leftbar_search_input');
  if (markElementBound(leftInput)) {
    leftInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        submitSearch(leftInput);
      }
    });
    byId('leftbar_search_trigger')?.addEventListener('click', () => submitSearch(leftInput));
    byId('leftbar_search_clear')?.addEventListener('click', () => {
      if (searchPageEl) void executeSearchPageQuery('', 'submit');
      else syncSearchInputs('');
    });
  }

  const pageInput = byId<HTMLInputElement>('search_page_input');
  if (markElementBound(pageInput)) {
    pageInput.form?.addEventListener('submit', (event) => {
      event.preventDefault();
      void executeSearchPageQuery(pageInput.value, 'submit');
    });
    pageInput.addEventListener('input', () => {
      window.clearTimeout(searchDebounceTimer);
      const pageUrl = searchPageUrl();
      searchDebounceTimer = window.setTimeout(() => {
        if (pageUrl === searchPageUrl()) void executeSearchPageQuery(pageInput.value, 'input');
      }, 180);
    });
  }
}
