/** 全站搜索框和导航。仅在搜索页有关键词时加载检索器及卡片模板逻辑。 */
import { navigate } from 'astro:transitions/client';
import { t } from '../../utils/i18n.ts';
import { routeHref } from '@/utils/url';
import { byId, markElementBound } from '../core/dom';
import { setDrawerOpen, setMobileMenuOpen } from './navbar';

const inputIds = ['navbar_search_input', 'navbar_mobile_search_input', 'leftbar_search_input'];
let activeSearch: AbortController | undefined;

export function destroySearch(): void {
  activeSearch?.abort();
  activeSearch = undefined;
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

export async function initSearchAndFilter(restoredScrollY?: number): Promise<void> {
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
  const requestedPage = Number.isSafeInteger(number) && number > 0 ? number : 1;
  const summary = byId('argon-search-summary');
  if (summary) summary.textContent = t('正在搜索…');
  activeSearch = new AbortController();
  const { signal } = activeSearch;
  try {
    const { executeSearchPageQuery } = await import('./search-page');
    if (!signal.aborted) await executeSearchPageQuery(query, type, requestedPage, signal, restoredScrollY);
  } catch (error) {
    if (signal.aborted) return;
    // 模板不完整、渲染异常或客户端模块加载失败，不应误报为索引请求失败。
    console.error('Search page', error);
    if (summary) summary.textContent = t('无法显示搜索结果，请刷新页面后重试。');
  }
}
