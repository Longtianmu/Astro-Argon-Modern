/** 全站搜索框和导航。仅在搜索页有关键词时加载检索器及卡片模板逻辑。 */
import { t } from '../../utils/i18n.ts';
import { routeHref } from '@/utils/url';
import { byId, markElementBound, queryAll } from '../core/dom';
import { setDrawerOpen } from './drawer';
import { setMobileMenuOpen } from './navbar';

let activeSearch: AbortController | undefined;
let pendingNavigation: URL | undefined;

export function destroySearch(): void {
  pendingNavigation = undefined;
  activeSearch?.abort();
  activeSearch = undefined;
}

/** 关键词和筛选条件写入地址，让前进、后退和刷新都能恢复当前结果。 */
async function searchNavigate(url: URL): Promise<void> {
  url.searchParams.delete('page');
  url.hash = '';
  if (document.documentElement.dataset.navigation === 'document') {
    location.assign(url);
    return;
  }
  // 文档导航不执行 Astro 路由模块。加载期间重复提交同一地址只处理一次。
  if (pendingNavigation?.href === url.href) return;
  pendingNavigation = url;
  try {
    const { navigate } = await import('astro:transitions/client');
    if (pendingNavigation === url) await navigate(url.href);
  } catch {
    // 新提交或切页已使旧任务失效，此时不能再回退到旧地址。
    if (pendingNavigation === url) location.assign(url);
  } finally {
    if (pendingNavigation === url) pendingNavigation = undefined;
  }
}

function bindSearchInputs(query: string): void {
  for (const input of queryAll<HTMLInputElement>('[data-search-input]')) {
    if (!markElementBound(input)) continue;
    input.value = query;
    const role = input.dataset.searchInput;
    if (role === 'desktop') {
      input.form?.querySelector('[data-search-focus]')?.addEventListener('click', () => {
        input.focus();
        input.select();
      });
    }
    if (role === 'sidebar') {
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
      if (role === 'mobile') setMobileMenuOpen(false);
      if (!word) return;
      setDrawerOpen(false);
      const url = byId('argon-search-page') ? new URL(location.href) : new URL(routeHref('/search'), location.href);
      url.searchParams.set('q', word);
      return searchNavigate(url);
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
      return searchNavigate(url);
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
