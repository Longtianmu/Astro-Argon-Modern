/**
 * 单篇文章目录（Table of Contents）确定性滚动高亮、平滑跳转与侧边栏标签页切换模块。
 */

import { byId, markElementBound, queryAll } from '../core/dom';

import { expandAncestorCollapse } from './shortcodes';

const TOC_ACTIVE_OFFSET = 108;

let cachedLinks: HTMLAnchorElement[] = [];
let cachedHeadings: HTMLElement[] = [];
let activeSlug: string | undefined;

/** 高亮指定 slug 对应的目录项 */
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

/** 从 `#argon-article-body` 容器内收集有效的目录链接与对应标题元素 */
function collectTocTargets(): { links: HTMLAnchorElement[]; headings: HTMLElement[] } {
  const articleBody = byId('argon-article-body');
  const links = queryAll<HTMLAnchorElement>('[data-toc-link]');
  if (!articleBody || links.length === 0) {
    return { links: [], headings: [] };
  }

  const validLinks: HTMLAnchorElement[] = [];
  const headings: HTMLElement[] = [];

  for (const link of links) {
    const slug = link.getAttribute('data-toc-link');
    const heading = slug ? byId(slug) : null;
    if (heading && articleBody.contains(heading)) {
      validLinks.push(link);
      headings.push(heading);
    }
  }

  return { links: validLinks, headings };
}

/** 基于当前滚动位置确定性地高亮当前所在章节标题（兼容上下滚动与短小节） */
export function measureActiveTocHeading(): string | undefined {
  if (cachedLinks.length === 0 || cachedHeadings.length === 0) return;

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

/** 初始化单篇文章目录的点击平滑跳转与初始高亮（支持解码中文 URL Hash 与自动展开折叠框） */
export function initArticleToc(): void {
  const { links, headings } = collectTocTargets();
  cachedLinks = links;
  cachedHeadings = headings;
  activeSlug = undefined;

  if (links.length === 0 || headings.length === 0) return;

  links.forEach((link) => {
    if (!markElementBound(link)) return;
    link.addEventListener('click', (event) => {
      const slug = link.getAttribute('data-toc-link');
      const heading = slug ? headings.find((item) => item.id === slug) ?? null : null;
      if (!heading || !slug) return;

      event.preventDefault();
      expandAncestorCollapse(heading);
      heading.scrollIntoView({ behavior: 'smooth' });
      updateActiveTocHeading(slug);
      window.history.replaceState(window.history.state, '', `#${encodeURIComponent(slug)}`);
    });
  });

  if (window.location.hash.length > 1) {
    const rawHash = window.location.hash.slice(1);
    let decodedHash = rawHash;
    try {
      decodedHash = decodeURIComponent(rawHash);
    } catch {
      decodedHash = rawHash;
    }
    const matched = headings.find((h) => h.id === decodedHash);
    if (matched) {
      expandAncestorCollapse(matched);
      updateActiveTocHeading(matched.id);
      matched.scrollIntoView({ behavior: 'smooth' });
    }
  }
}

/** 绑定左侧边栏文章目录与站点概览的标签页切换 */
export function initSidebarTabs(): void {
  const leftbarTabs = byId('leftbar_part2_inner_nav');
  if (!markElementBound(leftbarTabs) || !leftbarTabs) return;

  const tabs = queryAll<HTMLButtonElement>('[data-leftbar-tab]', leftbarTabs);
  const panels = queryAll<HTMLElement>('#leftbar_part2 [data-leftbar-panel]');

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.getAttribute('data-leftbar-tab');
      tabs.forEach((item) => {
        const selected = item.getAttribute('data-leftbar-tab') === target;
        item.setAttribute('aria-selected', String(selected));
      });

      panels.forEach((panel) => {
        panel.classList.toggle('hidden', panel.getAttribute('data-leftbar-panel') !== target);
      });
    });
  });
}
