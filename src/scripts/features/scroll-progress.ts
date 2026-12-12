/**
 * 文章阅读进度百分比计算与回到顶部悬浮按钮控制模块。
 */

import { byId } from '../core/dom';

/** 根据当前滚动位置更新阅读进度百分比与回到顶部按钮显隐状态 */
export function updateScrollProgress(scrollTop: number): void {
  const topBtn = byId('fabtn_back_to_top');
  if (topBtn) {
    topBtn.classList.toggle('fabtn-hidden', scrollTop <= 400);
  }

  const progressEl = byId('fabtn_reading_progress');
  if (!progressEl) return;

  const article = byId('argon-article-body');
  if (!article) return;

  const { height, top } = article.getBoundingClientRect();
  const distance = height - window.innerHeight;
  progressEl.hidden = distance <= 0 || top > 0;
  if (progressEl.hidden) return;

  const percent = Math.min(100, Math.round((-top / distance) * 100));
  progressEl.textContent = `${percent}%`;
}

/** 处理回到顶部悬浮按钮的点击事件 */
export function handleBackToTopClick(target: HTMLElement): boolean {
  if (target.closest('#fabtn_back_to_top')) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return true;
  }
  return false;
}
