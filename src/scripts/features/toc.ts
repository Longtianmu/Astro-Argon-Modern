/** 文章目录、滚动高亮和侧栏标签页。 */
import { decodeSegment } from '@/utils/url';
import { byId, markElementBound, queryAll } from '../core/dom';
import { expandAncestorCollapse } from './shortcodes';

const TOC_ACTIVE_OFFSET = 108;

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
  if (!articleBody) {
    return { links: [], headings: [] };
  }

  // 目录只在正文标题中查找，避免跳到同名的横幅、侧栏或脚注。
  const targets = queryAll<HTMLHeadingElement>('.post-content :is(h1,h2,h3,h4,h5,h6)[id]', articleBody);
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
  if (cachedHeadings.length === 0) return;

  const nearBottom =
    window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8;

  if (nearBottom) {
    for (let i = cachedHeadings.length - 1; i >= 0; i--) {
      if (cachedHeadings[i].getBoundingClientRect().top < window.innerHeight * 0.85) {
        return cachedHeadings[i].id;
      }
    }
  }

  let activeHeading = cachedHeadings[0];
  for (const heading of cachedHeadings) {
    if (heading.getBoundingClientRect().top <= TOC_ACTIVE_OFFSET) {
      activeHeading = heading;
    } else {
      break;
    }
  }

  return activeHeading.id;
}

/** 目录与直达链接共用展开逻辑，滚动动画遵循页面的减弱动态效果设置。 */
function revealHeading(heading: HTMLElement): void {
  expandAncestorCollapse(heading);
  heading.scrollIntoView();
  updateActiveTocHeading(heading.id);
}

export function initArticleToc(restoringHistory: boolean): void {
  const { links, headings } = collectTocTargets();
  cachedLinks = links;
  cachedHeadings = headings;
  activeSlug = undefined;

  if (links.length === 0) return;

  links.forEach((link, index) => {
    if (!markElementBound(link)) return;
    const heading = headings[index];
    link.addEventListener('click', (event) => {
      event.preventDefault();
      revealHeading(heading);
      window.history.replaceState(window.history.state, '', `#${encodeURIComponent(heading.id)}`);
    });
  });

  // 前进、后退由 Astro 恢复离开前的阅读位置，可能已经远离原锚点。
  if (!restoringHistory && window.location.hash.length > 1) {
    const slug = decodeSegment(window.location.hash.slice(1));
    const matched = headings.find((heading) => heading.id === slug);
    if (matched) revealHeading(matched);
  }
}

/** 绑定左侧边栏文章目录与站点概览的标签页切换 */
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
