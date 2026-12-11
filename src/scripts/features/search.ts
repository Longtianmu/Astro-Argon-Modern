/**
 * 顶部导航栏与左侧边栏搜索框双向同步、子页搜索跳转及首页卡片过滤模块。
 */

import { byId, markElementBound, queryAll } from '../core/dom';

/** 首页文章筛选条件 */
export interface SearchFilterCriteria {
  query?: string;
  category?: string;
  tag?: string;
}

/** 同步顶部搜索框容器的 has-value 展开状态 */
export function syncNavbarSearchState(value: string): void {
  const container = byId('navbar_search_input_container');
  container?.classList.toggle('has-value', value.trim().length > 0);
}

/** 同步顶部与侧边栏两个搜索输入框的值 */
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
}

/** 根据关键词、分类或标签过滤首页文章卡片并更新提示栏与 URL 参数 */
export function applyHomepageFilters(
  criteria: SearchFilterCriteria,
  updateUrl = false,
): void {
  const rawQuery = criteria.query || '';
  const query = rawQuery.trim().toLowerCase();
  const category = (criteria.category || '').trim();
  const tag = (criteria.tag || '').trim();

  syncSearchInputs(rawQuery);

  const clearBtn = byId('leftbar_search_clear');
  if (clearBtn) {
    const hasSearch = query.length > 0;
    clearBtn.classList.toggle('hidden', !hasSearch);
    clearBtn.classList.toggle('flex', hasSearch);
  }

  const cards = queryAll<HTMLElement>('[data-post-card]');
  if (cards.length === 0) return;

  let visibleCount = 0;
  for (const card of cards) {
    const haystack = (card.getAttribute('data-post-search') || '').toLowerCase();
    const categories = (card.getAttribute('data-post-categories') || '')
      .split('|')
      .filter(Boolean);
    const tags = (card.getAttribute('data-post-tags') || '')
      .split('|')
      .filter(Boolean);

    const matched =
      (!query || haystack.includes(query)) &&
      (!category || categories.includes(category)) &&
      (!tag || tags.includes(tag));

    card.classList.toggle('hidden', !matched);
    if (matched) visibleCount++;
  }

  const activeBanner = byId('argon-active-filter-bar');
  const activeLabel = byId('argon-active-filter-label');
  if (activeBanner && activeLabel) {
    const parts: string[] = [];
    if (category) parts.push(`分类：${category}`);
    if (tag) parts.push(`标签：#${tag}`);
    if (query) parts.push(`搜索：“${rawQuery.trim()}”`);

    const hasFilter = parts.length > 0;
    activeBanner.classList.toggle('hidden', !hasFilter);
    activeBanner.classList.toggle('flex', hasFilter);
    if (hasFilter) {
      activeLabel.textContent = `${parts.join(' · ')}（共 ${visibleCount} 篇）`;
    }
  }

  const emptyEl = byId('argon-search-empty');
  if (emptyEl) {
    emptyEl.classList.toggle('hidden', visibleCount > 0);
  }

  if (updateUrl && window.location.pathname === '/') {
    const url = new URL(window.location.href);
    url.search = '';
    if (category) url.searchParams.set('category', category);
    if (tag) url.searchParams.set('tag', tag);
    if (query) url.searchParams.set('q', rawQuery.trim());
    window.history.replaceState({}, '', url.toString());
  }
}

/** 初始化页面搜索框事件监听与 URL 查询参数恢复 */
export function initSearchAndFilter(): void {
  const isHomepage = Boolean(document.querySelector('[data-post-card]'));
  const params = new URLSearchParams(window.location.search);

  if (isHomepage) {
    applyHomepageFilters(
      {
        category: params.get('category') || undefined,
        tag: params.get('tag') || undefined,
        query: params.get('q') || undefined,
      },
      false,
    );
  } else {
    syncNavbarSearchState('');
  }

  const navForm = byId<HTMLFormElement>('navbar_search_form');
  const navInput = byId<HTMLInputElement>('navbar_search_input');

  if (markElementBound(navInput) && navInput) {
    navInput.addEventListener('input', () => {
      syncNavbarSearchState(navInput.value);
      if (document.querySelector('[data-post-card]')) {
        applyHomepageFilters({ query: navInput.value }, true);
      }
    });
  }

  if (markElementBound(navForm) && navForm) {
    navForm.addEventListener('submit', (event) => {
      const q = (navInput?.value || '').trim();
      if (document.querySelector('[data-post-card]')) {
        event.preventDefault();
        applyHomepageFilters({ query: q }, true);
        byId('argon-main-content')?.scrollIntoView({ behavior: 'smooth' });
      } else if (!q) {
        event.preventDefault();
      }
    });
  }

  const leftInput = byId<HTMLInputElement>('leftbar_search_input');
  if (markElementBound(leftInput) && leftInput) {
    leftInput.addEventListener('input', () => {
      if (document.querySelector('[data-post-card]')) {
        applyHomepageFilters({ query: leftInput.value }, true);
      }
    });
    leftInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !document.querySelector('[data-post-card]')) {
        const q = leftInput.value.trim();
        if (q) {
          window.location.href = `/?q=${encodeURIComponent(q)}`;
        }
      }
    });
  }

  const clearBtn = byId('leftbar_search_clear');
  if (markElementBound(clearBtn) && clearBtn) {
    clearBtn.addEventListener('click', () => applyHomepageFilters({}, true));
  }
}

/** 处理分类、标签与重置筛选按钮的点击事件 */
export function handleFilterClick(target: HTMLElement, event: MouseEvent): boolean {
  if (target.closest('[data-argon-reset-filter]')) {
    applyHomepageFilters({}, true);
    return true;
  }

  const categoryBtn = target.closest<HTMLElement>('[data-argon-filter-category]');
  if (categoryBtn) {
    const category = categoryBtn.getAttribute('data-argon-filter-category') || '';
    if (document.querySelector('[data-post-card]')) {
      event.preventDefault();
      applyHomepageFilters({ category }, true);
      byId('argon-main-content')?.scrollIntoView({ behavior: 'smooth' });
    }
    return true;
  }

  const tagBtn = target.closest<HTMLElement>('[data-argon-filter-tag]');
  if (tagBtn) {
    const tag = tagBtn.getAttribute('data-argon-filter-tag') || '';
    if (document.querySelector('[data-post-card]')) {
      event.preventDefault();
      applyHomepageFilters({ tag }, true);
      byId('argon-main-content')?.scrollIntoView({ behavior: 'smooth' });
    }
    return true;
  }

  return false;
}
