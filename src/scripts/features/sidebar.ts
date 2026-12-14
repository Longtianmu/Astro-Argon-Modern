import { byId, markElementBound, queryAll } from '../core/dom';
import { revealCurrentTocLink } from '../core/sidebar';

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

// 仅原版占位符启用一言。站内切页复用同一条格言，网络失败时仍保持副标题隐藏。
let quotation: Promise<string> | undefined;

export async function initSidebarQuotation() {
  const target = document.querySelector<HTMLElement>('#leftbar_banner [data-hitokoto]');
  if (!target) return;
  quotation ??= fetch('https://v1.hitokoto.cn', {
    credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(5000),
  }).then(async (response) => {
    if (!response.ok) return '';
    const data = await response.json();
    return typeof data?.hitokoto === 'string' ? data.hitokoto.trim() : '';
  }).catch(() => '');
  const text = await quotation;
  if (!target.isConnected || !text) return;
  target.textContent = text;
  target.hidden = false;
}
