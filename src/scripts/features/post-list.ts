/** 排版与入场动画共用当前列表的布局状态，按页面加载。 */
import { masonryColumns } from '../../utils/layout.js';

class PostList extends HTMLElement {
  private heights = new WeakMap<Element, number>();
  private resize = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const size = entry.borderBoxSize[0];
      if (size && entry.target !== this) this.heights.set(entry.target, size.blockSize);
    }
    this.layout();
  });
  private changes = new MutationObserver(() => this.observeCards());
  private cards: HTMLElement[] = [];

  connectedCallback() {
    if (this.hasAttribute('data-entry-animation')) this.addEventListener('argon:entry', this.animateEntry);
    if (!import.meta.env.DEV_SERVER && !document.documentElement.dataset.postColumns?.startsWith('masonry')) return;
    this.changes.observe(this, { childList: true });
    if (import.meta.env.DEV_SERVER) {
      this.changes.observe(document.documentElement, { attributes: true, attributeFilter: ['data-post-columns'] });
    }
    this.observeCards();
  }

  private observeCards() {
    this.resize.disconnect();
    this.cards = Array.from(this.querySelectorAll<HTMLElement>(':scope > [data-post-card]'));
    this.resize.observe(this);
    for (const card of this.cards) this.resize.observe(card, { box: 'border-box' });
    this.layout();
  }

  private layout() {
    if (!this.isConnected || this.hasAttribute('data-entering')) return;
    const padding = parseFloat(getComputedStyle(this).getPropertyValue('--list-padding'));
    const width = this.parentElement!.clientWidth + 2 * padding;
    const count = masonryColumns(document.documentElement.dataset.postColumns, width, this.cards.length);
    if (count === 1) {
      delete this.dataset.columns;
      return;
    }
    if (this.dataset.columns !== String(count)) {
      this.dataset.columns = String(count);
      this.heights = new WeakMap();
    }
    // 先读取全部高度再写样式，文章在 DOM 和键盘导航中始终按发布时间排列。
    // 入场 scale 会改变 getBoundingClientRect 的数值，但不改变布局所需的实际高度。
    const heights = this.cards.map((card) => this.heights.get(card) ?? card.offsetHeight);
    const gap = parseFloat(getComputedStyle(this).columnGap);
    const columns: number[] = Array(count).fill(0);
    this.cards.forEach((card, index) => {
      const column = columns.indexOf(Math.min(...columns));
      card.style.setProperty('--post-position', '1 / ' + (column + 1));
      card.style.setProperty('--post-offset', columns[column] + 'px');
      columns[column] += heights[index] + gap;
    });
  }

  /** 可选的进入文章动画只在当前列表收到真实导航时播放，不等待动画才换页。 */
  private animateEntry = ({ target, detail: signal }: CustomEvent<AbortSignal>) => {
    if (!(target instanceof Element) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const card = target.closest('.post-title a, .list-cover')?.closest<HTMLElement>('[data-post-card]');
    if (!card || card.parentElement !== this) return;
    const rect = card.getBoundingClientRect();
    const origin = this.getBoundingClientRect();
    const dots = document.createElement('div');
    dots.className = 'entry-loading';
    dots.setAttribute('aria-hidden', 'true');
    for (let i = 8; i > 0; i--) {
      const dot = document.createElement('span');
      dot.style.animationDelay = i / 10 + 's';
      dots.append(dot);
    }
    const inset = parseFloat(getComputedStyle(this).getPropertyValue('--entry-inset')) || 0;
    card.style.setProperty('--entry-x', origin.left + inset - rect.left + 'px');
    card.style.setProperty('--entry-width', origin.width - 2 * inset + 'px');
    card.style.setProperty('--entry-y', origin.top - rect.top + 'px');
    card.setAttribute('aria-busy', 'true');
    card.append(dots);
    this.setAttribute('data-entering', '');

    const start = performance.now();
    const initial = window.scrollY;
    let previous = initial;
    let frame = 0;
    const step = (time: number) => {
      if (window.scrollY !== previous || !this.isConnected) return;
      const t = Math.max(0, Math.min(1, (time - start) / 450));
      window.scrollTo({ top: initial * (1 + Math.cos(Math.PI * t)) / 2, behavior: 'instant' });
      previous = window.scrollY;
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    // Astro 会在滚动停止时更新当前历史项。回顶只用于过渡，后退应回到点击前的位置。
    const rememberListPosition = () => {
      if (window.scrollY === previous && history.state && history.state.scrollY !== initial) {
        history.replaceState({ ...history.state, scrollY: initial }, '');
      }
    };
    const clear = () => {
      cancelAnimationFrame(frame);
      signal.removeEventListener('abort', clear);
      document.removeEventListener('astro:before-swap', rememberListPosition);
      document.removeEventListener('astro:after-swap', clear);
      window.removeEventListener('pagehide', clear);
      card.removeAttribute('aria-busy');
      for (const name of ['--entry-x', '--entry-y', '--entry-width']) card.style.removeProperty(name);
      this.removeAttribute('data-entering');
      dots.remove();
      if (this.cards.length) this.layout();
      if (this.isConnected && window.scrollY === previous) {
        window.scrollTo({ top: initial, behavior: 'instant' });
      }
    };
    signal.addEventListener('abort', clear, { once: true });
    document.addEventListener('astro:before-swap', rememberListPosition, { once: true });
    document.addEventListener('astro:after-swap', clear, { once: true });
    window.addEventListener('pagehide', clear, { once: true });
  };

  disconnectedCallback() {
    this.removeEventListener('argon:entry', this.animateEntry);
    this.changes.disconnect();
    this.resize.disconnect();
  }
}

customElements.define('argon-post-list', PostList);
