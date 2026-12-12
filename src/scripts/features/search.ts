/**
 * 全站搜索导航与 `/search` 页面检索模块：静态构建用 Pagefind，开发和 WordPress 模式用 `/search-index.json`。
 */

import { navigate } from 'astro:transitions/client';

import { normalizePath } from '@/utils/url';
import { byId, markElementBound } from '../core/dom';

const SEARCH_PAGE_SIZE = 30;

/** `/search-index.json` 中的单篇文章索引结构 */
interface SearchIndexEntry {
  title: string;
  href: string;
  excerpt: string;
  date: string;
  categories: string[];
  tags: string[];
  plainText: string;
}

/** 统一渲染用的搜索结果条目 */
interface SearchResultItem {
  title: string;
  url: string;
  excerptHtml: string;
  metaText?: string;
}

/** Pagefind 单条检索命中对象 */
interface PagefindHit {
  data: () => Promise<{
    url: string;
    excerpt: string;
    meta?: { title?: string };
  }>;
}

/** Pagefind 运行时模块最小类型定义 */
interface PagefindModule {
  init?: () => Promise<void>;
  search: (query: string) => Promise<{
    results: PagefindHit[];
  }>;
}

/** 当前活跃搜索会话的分页状态 */
interface SearchPaginationState {
  query: string;
  totalCount: number;
  shownCount: number;
  pagefindHits?: PagefindHit[];
  fallbackItems?: SearchResultItem[];
}

let cachedPagefind: PagefindModule | null | undefined;
let cachedIndex: SearchIndexEntry[] | null = null;
let searchDebounceTimer: number | undefined;
let activeRequestId = 0;
let paginationState: SearchPaginationState | null = null;

/** 转义 HTML 特殊字符，防止文本拼接注入 */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 转义正则表达式特殊字符 */
function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 清理搜索防抖定时器并使进行中的异步检索结果失效 */
export function destroySearch(): void {
  activeRequestId += 1;
  if (import.meta.env.WORDPRESS) cachedIndex = null;
  window.clearTimeout(searchDebounceTimer);
  paginationState = null;
}

/** 同步顶部搜索框容器的 has-value 展开状态 */
export function syncNavbarSearchState(value: string): void {
  const container = byId('navbar_search_input_container');
  container?.classList.toggle('has-value', value.trim().length > 0);
}

/** 同步顶部、侧边栏与搜索页输入框的值 */
export function syncSearchInputs(value: string): void {
  const navInput = byId<HTMLInputElement>('navbar_search_input');
  if (navInput && navInput.value !== value) {
    navInput.value = value;
  }
  syncNavbarSearchState(value);

  const leftInput = byId<HTMLInputElement>('leftbar_search_input');
  if (leftInput && leftInput.value !== value) {
    leftInput.value = value;
  }

  const pageInput = byId<HTMLInputElement>('search_page_input');
  if (pageInput && pageInput.value !== value) {
    pageInput.value = value;
  }

  const clearBtn = byId('leftbar_search_clear');
  if (clearBtn) {
    const hasSearch = value.trim().length > 0;
    clearBtn.classList.toggle('hidden', !hasSearch);
    clearBtn.classList.toggle('flex', hasSearch);
  }
}

/** 导航至全站搜索页 `/search?q=...` */
function navigateToSearchPage(rawQuery: string): void {
  const q = rawQuery.trim();
  const targetUrl = q ? `/search?q=${encodeURIComponent(q)}` : '/search';

  try {
    void navigate(targetUrl);
  } catch {
    window.location.href = targetUrl;
  }
}

/** 尝试动态加载生产构建生成的 Pagefind 运行时模块 */
async function loadPagefind(): Promise<PagefindModule | null> {
  if (import.meta.env.WORDPRESS || import.meta.env.DEV) return null;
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

/** 获取并缓存回退全站搜索索引 `/search-index.json` */
async function loadFallbackIndex(): Promise<SearchIndexEntry[]> {
  if (cachedIndex) {
    return cachedIndex;
  }

  const response = await fetch('/search-index.json');
  if (!response.ok) {
    throw new Error(`搜索索引加载失败（HTTP ${response.status}）`);
  }
  const data = (await response.json()) as SearchIndexEntry[];
  cachedIndex = Array.isArray(data) ? data : [];
  return cachedIndex;
}

/** 在纯文本中截取命中片段并为匹配词包裹 `<mark>` 高亮标签 */
function buildHighlightedSnippet(entry: SearchIndexEntry, tokens: string[]): string {
  const source = entry.plainText || entry.excerpt || '';
  if (!source) return '';

  const lower = source.toLowerCase();
  let firstMatch = -1;
  for (const token of tokens) {
    const idx = lower.indexOf(token);
    if (idx !== -1 && (firstMatch === -1 || idx < firstMatch)) {
      firstMatch = idx;
    }
  }

  const start = firstMatch > 48 ? firstMatch - 48 : 0;
  const end = Math.min(source.length, start + 180);
  const slice = `${start > 0 ? '...' : ''}${source.slice(start, end)}${end < source.length ? '...' : ''}`;
  const escaped = escapeHtml(slice);

  if (tokens.length === 0) return escaped;
  const pattern = new RegExp(`(${tokens.map(escapeRegExp).join('|')})`, 'gi');
  return escaped.replace(pattern, '<mark>$1</mark>');
}

/** 使用回退 JSON 索引执行多关键词全文检索 */
async function searchWithFallback(query: string): Promise<SearchResultItem[]> {
  const index = await loadFallbackIndex();
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length === 0) return [];

  const matched: SearchResultItem[] = [];
  for (const entry of index) {
    const haystack = [
      entry.title,
      entry.categories.join(' '),
      entry.tags.join(' '),
      entry.excerpt,
      entry.plainText,
    ]
      .join(' ')
      .toLowerCase();

    if (!tokens.every((token) => haystack.includes(token))) {
      continue;
    }

    const metaParts: string[] = [];
    if (entry.date) metaParts.push(entry.date);
    if (entry.categories.length > 0) metaParts.push(entry.categories.join(' / '));

    matched.push({
      title: entry.title,
      url: entry.href,
      excerptHtml: buildHighlightedSnippet(entry, tokens),
      metaText: metaParts.join(' · '),
    });
  }

  return matched;
}

/** 构建单条搜索结果卡片 HTML */
function buildResultCardHtml(item: SearchResultItem): string {
  const safeTitle = escapeHtml(item.title || item.url);
  const safeUrl = escapeHtml(item.url);
  const metaHtml = item.metaText
    ? `<div class="mt-1 text-xs text-[var(--argon-text-muted)]">${escapeHtml(item.metaText)}</div>`
    : '';

  return `
    <article class="argon-card p-5 transition-colors">
      <h2 class="text-lg font-bold text-[var(--argon-text)]">
        <a href="${safeUrl}" class="hover:text-[var(--themecolor)] transition-colors">${safeTitle}</a>
      </h2>
      ${metaHtml}
      <p class="mt-2 text-sm leading-relaxed text-[var(--argon-text-secondary)]">${item.excerptHtml}</p>
    </article>
  `.trim();
}

/** 渲染或移除「加载更多」分页按钮 */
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
    'argon-card px-5 py-2 text-sm font-semibold text-[var(--themecolor)] hover:bg-[var(--argon-surface-muted)] transition-colors cursor-pointer';
  button.textContent = `加载更多（剩余 ${remaining} 篇）`;
  button.addEventListener('click', () => {
    button.disabled = true;
    void appendNextSearchPage().catch(() => {
      button.disabled = false;
      button.textContent = '加载失败，点击重试';
    });
  });

  wrap.appendChild(button);
  resultsEl.appendChild(wrap);
}

/** 追加下一页搜索结果到当前结果列表 */
async function appendNextSearchPage(): Promise<void> {
  const resultsEl = byId('argon-search-results');
  if (!resultsEl || !paginationState) return;

  const requestId = activeRequestId;
  const state = paginationState;
  const nextEnd = Math.min(state.totalCount, state.shownCount + SEARCH_PAGE_SIZE);
  let nextItems: SearchResultItem[] = [];

  if (state.pagefindHits) {
    const resolved = await Promise.all(
      state.pagefindHits.slice(state.shownCount, nextEnd).map((hit) => hit.data()),
    );
    if (requestId !== activeRequestId) return;
    nextItems = resolved.map((data) => ({
      title: data.meta?.title || data.url,
      url: data.url,
      excerptHtml: data.excerpt || '',
    }));
  } else if (state.fallbackItems) {
    nextItems = state.fallbackItems.slice(state.shownCount, nextEnd);
  }

  byId('argon-search-load-more-wrap')?.remove();
  if (nextItems.length > 0) {
    resultsEl.insertAdjacentHTML('beforeend', nextItems.map(buildResultCardHtml).join(''));
    state.shownCount = nextEnd;
  }
  syncLoadMoreButton(resultsEl);
}

/** 将搜索结果列表渲染到 `/search` 页面容器中 */
function renderSearchResults(
  query: string,
  items: SearchResultItem[],
  totalCount: number,
): void {
  const resultsEl = byId('argon-search-results');
  const summaryEl = byId('argon-search-summary');
  const emptyEl = byId('argon-search-empty');
  if (!resultsEl) return;

  const trimmed = query.trim();
  if (!trimmed) {
    resultsEl.innerHTML = '';
    if (summaryEl) {
      summaryEl.textContent = '请输入关键词检索全站文章标题、分类、标签与正文内容';
    }
    emptyEl?.classList.add('hidden');
    return;
  }

  if (summaryEl) {
    summaryEl.textContent = `关键词“${trimmed}”共找到 ${totalCount} 篇相关文章`;
  }

  if (totalCount === 0 || items.length === 0) {
    resultsEl.innerHTML = '';
    emptyEl?.classList.remove('hidden');
    return;
  }

  emptyEl?.classList.add('hidden');
  resultsEl.innerHTML = items.map(buildResultCardHtml).join('');
  syncLoadMoreButton(resultsEl);
}

/** 在搜索请求失败时显示明确错误提示 */
function renderSearchError(): void {
  const resultsEl = byId('argon-search-results');
  const summaryEl = byId('argon-search-summary');
  const emptyEl = byId('argon-search-empty');
  paginationState = null;

  if (summaryEl) {
    summaryEl.textContent = '搜索服务暂时不可用，请刷新页面后重试';
  }
  emptyEl?.classList.add('hidden');
  if (resultsEl) {
    resultsEl.innerHTML = `
      <div class="argon-card p-6 text-center text-sm text-[var(--argon-text-secondary)]">
        无法加载站内搜索索引，请检查网络连接或稍后重试。
      </div>
    `.trim();
  }
}

/** 在 `/search` 页面执行全站检索并同步浏览器地址栏 `?q=` 参数 */
async function executeSearchPageQuery(query: string, updateUrl = false): Promise<void> {
  const requestId = ++activeRequestId;
  const trimmed = query.trim();
  syncSearchInputs(query);

  if (updateUrl && normalizePath(window.location.pathname) === '/search') {
    const url = new URL(window.location.href);
    if (trimmed) {
      url.searchParams.set('q', trimmed);
    } else {
      url.searchParams.delete('q');
    }
    window.history.replaceState(window.history.state, '', url.toString());
  }

  if (!trimmed) {
    paginationState = null;
    renderSearchResults('', [], 0);
    return;
  }

  const pagefind = await loadPagefind();
  if (requestId !== activeRequestId) return;

  if (pagefind) {
    try {
      const searchResult = await pagefind.search(trimmed);
      if (requestId !== activeRequestId) return;

      const hits = searchResult.results;
      const initialSlice = hits.slice(0, SEARCH_PAGE_SIZE);
      const resolved = await Promise.all(initialSlice.map((item) => item.data()));
      if (requestId !== activeRequestId) return;

      const mapped: SearchResultItem[] = resolved.map((data) => ({
        title: data.meta?.title || data.url,
        url: data.url,
        excerptHtml: data.excerpt || '',
      }));

      paginationState = {
        query: trimmed,
        totalCount: hits.length,
        shownCount: mapped.length,
        pagefindHits: hits,
      };
      renderSearchResults(trimmed, mapped, hits.length);
      return;
    } catch {
      if (requestId !== activeRequestId) return;
      // Pagefind 检索异常时自动回退至 JSON 索引
    }
  }

  try {
    const fallbackItems = await searchWithFallback(trimmed);
    if (requestId !== activeRequestId) return;

    const initialItems = fallbackItems.slice(0, SEARCH_PAGE_SIZE);
    paginationState = {
      query: trimmed,
      totalCount: fallbackItems.length,
      shownCount: initialItems.length,
      fallbackItems,
    };
    renderSearchResults(trimmed, initialItems, fallbackItems.length);
  } catch {
    if (requestId !== activeRequestId) return;
    renderSearchError();
  }
}

/** 初始化全站搜索框事件监听与 `/search` 页面实时检索 */
export function initSearchAndFilter(): void {
  const params = new URLSearchParams(window.location.search);
  const initialQuery = params.get('q') || '';
  const searchPageEl = byId('argon-search-page');

  if (searchPageEl) {
    void executeSearchPageQuery(initialQuery, false);
  } else {
    syncSearchInputs(initialQuery);
  }

  const navContainer = byId('navbar_search_input_container');
  const navForm = byId<HTMLFormElement>('navbar_search_form');
  const navInput = byId<HTMLInputElement>('navbar_search_input');
  const navSearchBtn = byId<HTMLButtonElement>('navbar_search_btn');

  if (markElementBound(navInput) && navInput) {
    navInput.addEventListener('focus', () => {
      navContainer?.classList.add('is-open');
    });
    navInput.addEventListener('blur', () => {
      navContainer?.classList.remove('is-open');
    });
    navInput.addEventListener('input', () => {
      syncNavbarSearchState(navInput.value);
    });
  }

  if (markElementBound(navSearchBtn) && navSearchBtn) {
    navSearchBtn.addEventListener('click', (event) => {
      const value = (navInput?.value || '').trim();
      if (!value) {
        event.preventDefault();
        navContainer?.classList.add('is-open');
        navInput?.focus();
      }
    });
  }

  if (markElementBound(navForm) && navForm) {
    navForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const q = (navInput?.value || '').trim();
      if (!q) {
        navContainer?.classList.add('is-open');
        navInput?.focus();
        return;
      }
      navigateToSearchPage(q);
    });
  }

  const mobileSearchForm = byId<HTMLFormElement>('navbar_mobile_search_form');
  if (markElementBound(mobileSearchForm) && mobileSearchForm) {
    mobileSearchForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const mobileInput = mobileSearchForm.querySelector<HTMLInputElement>('input');
      const q = (mobileInput?.value || '').trim();
      if (q) {
        navigateToSearchPage(q);
      } else {
        mobileInput?.focus();
      }
    });
  }

  const leftInput = byId<HTMLInputElement>('leftbar_search_input');
  if (markElementBound(leftInput) && leftInput) {
    leftInput.addEventListener('input', () => {
      const clearBtn = byId('leftbar_search_clear');
      if (clearBtn) {
        const hasSearch = leftInput.value.trim().length > 0;
        clearBtn.classList.toggle('hidden', !hasSearch);
        clearBtn.classList.toggle('flex', hasSearch);
      }
    });
    leftInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        const q = leftInput.value.trim();
        if (q) {
          navigateToSearchPage(q);
        }
      }
    });
  }

  const leftTrigger = byId<HTMLButtonElement>('leftbar_search_trigger');
  if (markElementBound(leftTrigger) && leftTrigger) {
    leftTrigger.addEventListener('click', () => {
      const q = (leftInput?.value || '').trim();
      if (!q) {
        leftInput?.focus();
        return;
      }
      navigateToSearchPage(q);
    });
  }

  const clearBtn = byId('leftbar_search_clear');
  if (markElementBound(clearBtn) && clearBtn) {
    clearBtn.addEventListener('click', () => {
      syncSearchInputs('');
      if (byId('argon-search-page')) {
        void executeSearchPageQuery('', true);
      }
    });
  }

  const pageInput = byId<HTMLInputElement>('search_page_input');
  if (markElementBound(pageInput) && pageInput) {
    pageInput.addEventListener('input', () => {
      window.clearTimeout(searchDebounceTimer);
      searchDebounceTimer = window.setTimeout(() => {
        void executeSearchPageQuery(pageInput.value, true);
      }, 180);
    });
  }
}
