/** 文章目录、滚动高亮和侧栏标签页。 */
import { decodeSegment } from '@/utils/url';
import { byId, markElementBound, queryAll } from '../core/dom';
import { expandAncestorCollapse } from './shortcodes';

const TOC_ACTIVE_OFFSET = 108;
const headingSelector = '.post-content :is(h1,h2,h3,h4,h5,h6)';

let cachedLinks: HTMLAnchorElement[] = [];
let cachedHeadings: HTMLElement[] = [];
let activeSlug: string | undefined;

export function updateActiveTocHeading(slug: string | undefined): void {
  if (!slug || slug === activeSlug) return;
  activeSlug = slug;
  cachedLinks.forEach((link) => {
    const active = link.getAttribute('data-toc-link') === slug;
    if (active === link.hasAttribute('aria-current')) return;
    if (active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}

/** 仅保留指向正文标题的链接，按相同顺序保存链接与标题。 */
function collectTocTargets(): { links: HTMLAnchorElement[]; headings: HTMLElement[] } {
  const articleBody = byId('argon-article-body');
  const links = queryAll<HTMLAnchorElement>('[data-toc-link]');
  if (!articleBody || links.length === 0) {
    return { links: [], headings: [] };
  }

  // 目录只在正文标题中查找，避免跳到同名的横幅、侧栏或脚注。
  const targets = queryAll<HTMLHeadingElement>(headingSelector + '[id]', articleBody);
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

/** 页尾的短小节可能无法滚动到顶栏下方，优先选取可见的最后一节。 */
export function measureActiveTocHeading(): string | undefined {
  const visible = cachedHeadings.filter((heading) => !heading.closest('.argon-tab[hidden]'));
  if (visible.length === 0) return;

  const nearBottom =
    window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8;

  if (nearBottom) {
    for (let i = visible.length - 1; i >= 0; i--) {
      if (visible[i].getBoundingClientRect().top < window.innerHeight * 0.85) {
        return visible[i].id;
      }
    }
  }

  let activeHeading = visible[0];
  for (const heading of visible) {
    if (heading.getBoundingClientRect().top <= TOC_ACTIVE_OFFSET) {
      activeHeading = heading;
    } else {
      break;
    }
  }

  return activeHeading.id;
}

/** 在 Astro 恢复滚动位置前，先在待换入的文档中展开正文锚点的折叠祖先。 */
export function expandArticleAnchor(doc: Document, hash: string): HTMLElement | null {
  const slug = decodeSegment(hash.slice(1));
  if (!slug) return null;
  const target = doc.querySelector<HTMLElement>(`#argon-article-body .post-content #${CSS.escape(slug)}`);
  if (target) expandAncestorCollapse(target);
  return target;
}

function scrollToHeading(heading: HTMLElement): void {
  heading.scrollIntoView();
  updateActiveTocHeading(heading.id);
}

/** 正文锚点独立于目录，隐藏目录或限制标题层级后仍可展开折叠内容。 */
function revealHashHeading(): void {
  const target = expandArticleAnchor(document, window.location.hash);
  if (target?.matches(headingSelector)) scrollToHeading(target);
}

export function initArticleToc(restoringHistory: boolean): void {
  const { links, headings } = collectTocTargets();
  cachedLinks = links;
  cachedHeadings = headings;
  activeSlug = undefined;

  links.forEach((link, index) => {
    if (!markElementBound(link)) return;
    const heading = headings[index];
    link.addEventListener('click', (event) => {
      event.preventDefault();
      expandAncestorCollapse(heading);
      scrollToHeading(heading);
      window.history.replaceState(window.history.state, '', `#${encodeURIComponent(heading.id)}`);
    });
  });

  window.addEventListener('hashchange', revealHashHeading);
  // 前进、后退由 Astro 恢复离开前的阅读位置，可能已经远离原锚点。
  if (!restoringHistory) revealHashHeading();
}

export function initSidebarTabs(): void {
  const leftbarTabs = byId('leftbar_part2_inner_nav');
  if (!markElementBound(leftbarTabs)) return;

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
    });
  });
}
