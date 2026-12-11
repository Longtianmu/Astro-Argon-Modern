/**
 * 单篇文章目录（Table of Contents）滚动高亮、平滑跳转与侧边栏标签页切换模块。
 */

import { byId, markElementBound, queryAll } from '../core/dom';

let tocObserver: IntersectionObserver | null = null;

/** 断开并清理当前文章目录的 IntersectionObserver 实例 */
export function destroyArticleToc(): void {
  if (tocObserver) {
    tocObserver.disconnect();
    tocObserver = null;
  }
}

/** 初始化单篇文章目录的激活高亮与平滑滚动跳转 */
export function initArticleToc(): void {
  destroyArticleToc();

  const tocLinks = queryAll<HTMLAnchorElement>('[data-toc-link]');
  if (tocLinks.length === 0) return;

  const setActiveSlug = (slug: string) => {
    tocLinks.forEach((link) => {
      const active = link.getAttribute('data-toc-link') === slug;
      link.classList.toggle('argon-accent-soft', active);
      link.classList.toggle('font-semibold', active);
      link.classList.toggle('text-[var(--themecolor)]', active);
    });
  };

  tocLinks.forEach((link) => {
    if (!markElementBound(link)) return;
    link.addEventListener('click', (event) => {
      const slug = link.getAttribute('data-toc-link');
      const heading = slug ? byId(slug) : null;
      if (!heading) return;

      event.preventDefault();
      heading.scrollIntoView({ behavior: 'smooth' });
      setActiveSlug(slug!);
      window.history.replaceState(null, '', `#${slug}`);
    });
  });

  const headings = tocLinks
    .map((link) => {
      const slug = link.getAttribute('data-toc-link');
      return slug ? byId(slug) : null;
    })
    .filter((el): el is HTMLElement => Boolean(el));

  if (headings.length === 0) return;
  setActiveSlug(headings[0].id);

  tocObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries.find((entry) => entry.isIntersecting);
      if (visible && visible.target.id) {
        setActiveSlug(visible.target.id);
      }
    },
    { rootMargin: '-80px 0px -68% 0px', threshold: 0.05 },
  );

  headings.forEach((heading) => tocObserver?.observe(heading));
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
