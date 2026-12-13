/** 文章目录、滚动高亮和侧栏标签页。 */
import { decodeSegment } from '@/utils/url';
import { byId, markElementBound, queryAll } from '../core/dom';
import { expandAncestorCollapse } from './shortcodes';

const TOC_ACTIVE_OFFSET = 80;
const headingSelector = '.post-content :is(h1,h2,h3,h4,h5,h6)';

let cachedLinks: HTMLAnchorElement[] = [];
let cachedHeadings: HTMLElement[] = [];
let activeSlug: string | undefined;

export function updateActiveTocHeading(slug: string | undefined): void {
  if (slug === activeSlug) return;
  activeSlug = slug;
  cachedLinks.forEach((link) => {
    const active = link.getAttribute('data-toc-link') === slug;
    if (active === link.hasAttribute('aria-current')) return;
    if (active) {
      link.setAttribute('aria-current', 'location');
      revealTocLink(link);
    } else link.removeAttribute('aria-current');
  });
}

/** 只移动目录的滚动区域，避免 scrollIntoView 把正文带回侧栏顶部。 */
function revealTocLink(link: HTMLElement): void {
  const panel = document.documentElement.classList.contains('argon-drawer-open')
    ? byId('leftbar') : byId('leftbar_pane_catalog');
  if (!link.getClientRects().length || !panel?.clientHeight || panel.scrollHeight <= panel.clientHeight) return;
  const bounds = panel.getBoundingClientRect();
  const item = link.getBoundingClientRect();
  if (item.top < bounds.top || item.bottom > bounds.bottom) {
    panel.scrollTop += item.top - bounds.top - (bounds.height - item.height) / 2;
  }
}

export function revealCurrentTocLink(): void {
  const link = byId('leftbar_pane_catalog')?.querySelector<HTMLElement>('[data-toc-link][aria-current]');
  if (link) revealTocLink(link);
}

/** 仅保留指向正文标题的链接，按相同顺序保存链接与标题。 */
function collectTocTargets(): { links: HTMLAnchorElement[]; headings: HTMLElement[] } {
  const articleBody = byId('argon-article-body') ?? byId('archive-timeline');
  const links = queryAll<HTMLAnchorElement>('[data-toc-link]');
  if (!articleBody || links.length === 0) {
    return { links: [], headings: [] };
  }

  // 目录只在正文标题中查找，避免跳到同名的横幅、侧栏或脚注。
  const selector = articleBody.id === 'archive-timeline' ? 'h2[id], h3[id]' : headingSelector + '[id]';
  const targets = queryAll<HTMLHeadingElement>(selector, articleBody);
  const bySlug = new Map(targets.map((heading) => [heading.id, heading]));
  const validLinks: HTMLAnchorElement[] = [];
  const headings: HTMLElement[] = [];

  for (const link of links) {
    const slug = link.getAttribute('data-toc-link');
    const heading = slug && bySlug.get(slug);
    if (heading) {
      validLinks.push(link);
      headings.push(heading);
    }
  }

  return { links: validLinks, headings };
}

/** 页尾较短的章节可能无法滚动到顶栏下方，此时优先高亮最后一个可见章节。 */
export function measureActiveTocHeading(): string | undefined {
  if (cachedHeadings.length === 0) return;

  const nearBottom =
    window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8;

  const threshold = nearBottom ? window.innerHeight * 0.85
    : byId('archive-timeline') ? 100 : TOC_ACTIVE_OFFSET;
  let activeHeading: HTMLElement | undefined;
  for (const heading of cachedHeadings) {
    if (heading.closest('[hidden]')) continue;
    if (heading.closest('details:not([open]), argon-collapse[data-open="false"]')) continue;
    if (activeHeading && heading.getBoundingClientRect().top > threshold) break;
    activeHeading = heading;
  }
  return activeHeading?.id;
}

/** 在 Astro 恢复滚动位置前，先在待换入的文档中展开正文锚点的折叠祖先。 */
export function expandArticleAnchor(doc: Document, hash: string): HTMLElement | null {
  const slug = decodeSegment(hash.slice(1));
  if (!slug) return null;
  const find = (id: string) => doc.querySelector<HTMLElement>(`#argon-article-body .post-content #${CSS.escape(id)}`);
  // 旧 WordPress 链接直接进入时，HTTP 请求不含片段，浏览器仍使用清洗前的锚点。
  const target = find(slug) ?? (import.meta.env.WORDPRESS && !doc.getElementById(slug) ? find('wp-' + slug) : null);
  if (target) expandAncestorCollapse(target);
  return target;
}

/** 锚点定位独立于目录显示；即使隐藏目录或限制层级，跳转时仍能展开对应的折叠内容。 */
function revealHashHeading(): void {
  const target = expandArticleAnchor(document, window.location.hash);
  if (target && (target.matches(headingSelector) || target.id !== decodeSegment(window.location.hash.slice(1)))) {
    target.scrollIntoView();
  }
}

export function initArticleToc(restoringHistory: boolean): void {
  const { links, headings } = collectTocTargets();
  cachedLinks = links;
  cachedHeadings = headings;
  activeSlug = undefined;

  // 在浏览器跳转焦点前先展开目标区域，确保目录、脚注和回链的锚点定位正常。
  const references = queryAll<HTMLAnchorElement>('.argon-ref-link, .argon-ref-back, a[data-footnote-ref], a[data-footnote-backref]');
  for (const link of [...links, ...references]) {
    if (!markElementBound(link)) continue;
    link.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = expandArticleAnchor(document, link.hash);
      if (target) target.tabIndex = -1;
    });
  }

  window.addEventListener('hashchange', revealHashHeading);
  // 前进、后退由 Astro 恢复离开前的阅读位置，可能已经远离原锚点。
  if (!restoringHistory) revealHashHeading();
}

export function initSidebarTabs(): void {
  const leftbarTabs = byId('leftbar_part2_inner_nav');
  if (!markElementBound(leftbarTabs)) return;

  const catalog = byId('leftbar_pane_catalog');
  if (catalog) {
    const observer = new ResizeObserver(revealCurrentTocLink);
    observer.observe(catalog);
    document.addEventListener('astro:before-swap', () => observer.disconnect(), { once: true });
  }
  const tabs = queryAll<HTMLButtonElement>('[data-leftbar-tab]', leftbarTabs);
  const panels = queryAll<HTMLElement>('#leftbar_part2 [data-leftbar-panel]');

  tabs.forEach((tab, index) => {
    tab.addEventListener('keydown', (event) => {
      const targets: Record<string, number> = {
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        ArrowRight: (index + 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      };
      const next = tabs[targets[event.key]];
      if (!next) return;
      event.preventDefault();
      next.focus();
      next.click();
    });
    tab.addEventListener('click', () => {
      const target = tab.getAttribute('data-leftbar-tab');
      tabs.forEach((item) => {
        const selected = item.getAttribute('data-leftbar-tab') === target;
        item.setAttribute('aria-selected', String(selected));
        item.tabIndex = selected ? 0 : -1;
      });

      panels.forEach((panel) => {
        panel.classList.toggle('hidden', panel.getAttribute('data-leftbar-panel') !== target);
      });
      if (target === 'catalog') revealCurrentTocLink();
    });
  });
}
