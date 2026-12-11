/**
 * 单篇文章目录（Table of Contents）确定性滚动高亮、平滑跳转与侧边栏标签页切换模块。
 */

import { byId, markElementBound, queryAll } from '../core/dom';

import { expandAncestorCollapse } from './shortcodes';

const TOC_ACTIVE_OFFSET = 108;

/** 高亮指定 slug 对应的目录项 */
function setActiveSlug(tocLinks: HTMLAnchorElement[], slug: string): void {
  tocLinks.forEach((link) => {
    const active = link.getAttribute('data-toc-link') === slug;
    link.classList.toggle('argon-accent-soft', active);
    link.classList.toggle('font-semibold', active);
    link.classList.toggle('text-[var(--themecolor)]', active);
  });
}

/** 获取当前页面所有有效的目录链接与对应标题元素 */
function collectTocTargets(): { links: HTMLAnchorElement[]; headings: HTMLElement[] } {
  const links = queryAll<HTMLAnchorElement>('[data-toc-link]');
  const headings = links
    .map((link) => {
      const slug = link.getAttribute('data-toc-link');
      return slug ? byId(slug) : null;
    })
    .filter((el): el is HTMLElement => Boolean(el));

  return { links, headings };
}

/** 基于当前滚动位置确定性地高亮当前所在章节标题（兼容上下滚动与短小节） */
export function updateActiveTocHeading(): void {
  const { links, headings } = collectTocTargets();
  if (links.length === 0 || headings.length === 0) return;

  const nearBottom =
    window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8;

  if (nearBottom) {
    for (let i = headings.length - 1; i >= 0; i--) {
      if (headings[i].getBoundingClientRect().top < window.innerHeight * 0.85) {
        setActiveSlug(links, headings[i].id);
        return;
      }
    }
  }

  let activeHeading = headings[0];
  for (const heading of headings) {
    if (heading.getBoundingClientRect().top <= TOC_ACTIVE_OFFSET) {
      activeHeading = heading;
    } else {
      break;
    }
  }

  setActiveSlug(links, activeHeading.id);
}

/** 初始化单篇文章目录的点击平滑跳转与初始高亮（支持解码中文 URL Hash） */
export function initArticleToc(): void {
  const { links, headings } = collectTocTargets();
  if (links.length === 0 || headings.length === 0) return;

  links.forEach((link) => {
    if (!markElementBound(link)) return;
    link.addEventListener('click', (event) => {
      const slug = link.getAttribute('data-toc-link');
      const heading = slug ? byId(slug) : null;
      if (!heading || !slug) return;

      event.preventDefault();
      expandAncestorCollapse(heading);
      heading.scrollIntoView({ behavior: 'smooth' });
      setActiveSlug(links, slug);
      window.history.replaceState(null, '', `#${encodeURIComponent(slug)}`);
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
      setActiveSlug(links, matched.id);
      return;
    }
  }

  updateActiveTocHeading();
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
        item.classList.toggle('border-[var(--themecolor)]', selected);
        item.classList.toggle('text-[var(--themecolor)]', selected);
        item.classList.toggle('border-transparent', !selected);
        item.classList.toggle('text-[var(--argon-text-muted)]', !selected);
      });

      panels.forEach((panel) => {
        panel.classList.toggle('hidden', panel.getAttribute('data-leftbar-panel') !== target);
      });
    });
  });
}
