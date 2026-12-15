/** 瀑布流根据主栏宽度和卡片实际高度排版，兼容异步搜索结果。 */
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
    if (!document.documentElement.dataset.postColumns?.startsWith('masonry')) return;
    this.changes.observe(this, { childList: true });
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
    if (!this.isConnected) return;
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

  disconnectedCallback() {
    this.changes.disconnect();
    this.resize.disconnect();
  }
}

customElements.define('argon-post-list', PostList);
