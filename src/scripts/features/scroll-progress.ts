/**
 * 文章阅读进度百分比计算与回到顶部悬浮按钮控制模块。
 */

import { byId } from '../core/dom';

/** 根据当前滚动位置更新阅读进度百分比与回到顶部按钮显隐状态 */
export function updateScrollProgress(scrollTop: number): void {
  const topBtn = byId('fabtn_back_to_top');
  if (topBtn) {
    topBtn.classList.toggle('fabtn-hidden', scrollTop <= 160);
  }

  const progressEl = byId('fabtn_reading_progress');
  if (!progressEl) return;

  const articleEl = byId('argon-article-body');
  const docHeight = document.documentElement.scrollHeight - window.innerHeight;
  let pct = 0;

  if (articleEl) {
    const rect = articleEl.getBoundingClientRect();
    const articleBottom = rect.top + scrollTop + articleEl.offsetHeight;
    const targetScroll = articleBottom - window.innerHeight;

    if (targetScroll > 0) {
      pct = Math.min(100, Math.max(0, Math.round((scrollTop / targetScroll) * 100)));
    } else {
      pct =
        docHeight > 0 ? Math.min(100, Math.max(0, Math.round((scrollTop / docHeight) * 100))) : 100;
    }
  } else {
    pct =
      docHeight > 0 ? Math.min(100, Math.max(0, Math.round((scrollTop / docHeight) * 100))) : 100;
  }

  progressEl.textContent = `${pct}%`;
}

/** 处理回到顶部悬浮按钮的点击事件 */
export function handleBackToTopClick(target: HTMLElement): boolean {
  if (target.closest('#fabtn_back_to_top')) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return true;
  }
  return false;
}
