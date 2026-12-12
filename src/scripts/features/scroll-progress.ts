/**
 * 文章阅读进度百分比计算与回到顶部悬浮按钮控制模块。
 */

import { byId } from '../core/dom';

/** 正文未到视口顶部或整篇可见时隐藏进度。 */
export function measureReadingProgress(): number | null {
  const article = byId('argon-article-body');
  if (!article) return null;
  const { height, top } = article.getBoundingClientRect();
  const distance = height - window.innerHeight;
  if (distance <= 0 || top > 0) return null;
  return Math.min(100, Math.round((-top / distance) * 100));
}

export function updateScrollProgress(scrollTop: number, percent: number | null): void {
  byId('fabtn_back_to_top')?.classList.toggle('fabtn-hidden', scrollTop <= 400);
  const progress = byId('fabtn_reading_progress');
  if (!progress) return;
  if (progress.hidden !== (percent === null)) progress.hidden = percent === null;
  if (percent !== null && progress.textContent !== `${percent}%`) {
    progress.textContent = `${percent}%`;
  }
}

/** 处理回到顶部悬浮按钮的点击事件 */
export function handleBackToTopClick(target: HTMLElement): boolean {
  if (target.closest('#fabtn_back_to_top')) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return true;
  }
  return false;
}
