/**
 * 文章阅读进度百分比计算与回到顶部悬浮按钮控制模块。
 */

import { byId } from '../core/dom';

/** 按 Argon 的顶栏偏移和文末留白计算，离开阅读区后隐藏进度。 */
export function measureReadingProgress(): number | null {
  const article = byId('argon-article-body');
  if (!article) return null;
  const { height, top } = article.getBoundingClientRect();
  const distance = height + 50 - window.innerHeight;
  const offset = 80 - top;
  if (distance <= 0 || offset < 0 || offset > distance) return null;
  return Math.round((offset / distance) * 100);
}

export function updateScrollProgress(scrollTop: number, percent: number | null): void {
  byId('fabtn_back_to_top')?.classList.toggle('fabtn-hidden', scrollTop < 400);
  const progress = byId('fabtn_reading_progress');
  if (!progress) return;
  progress.classList.toggle('fabtn-hidden', percent === null);
  if (percent !== null && progress.textContent !== `${percent}%`) {
    progress.textContent = `${percent}%`;
    progress.style.setProperty('--reading-progress', `${percent}%`);
    progress.setAttribute('aria-valuenow', String(percent));
  }
}

/** 沿用 Argon 的 800ms easeOutExpo，访客重新滚动时立即交还控制。 */
export function handleBackToTopClick(target: HTMLElement): boolean {
  if (!target.closest('#fabtn_back_to_top')) return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.scrollTo({ top: 0, behavior: 'instant' });
    return true;
  }

  const start = performance.now();
  const from = window.scrollY;
  let previous = from;
  function step(): void {
    if (window.scrollY !== previous) return;
    const elapsed = (performance.now() - start) / 800;
    const top = elapsed >= 1 ? 0 : from * 2 ** (-10 * elapsed);
    window.scrollTo({ top, behavior: 'instant' });
    previous = window.scrollY;
    if (elapsed < 1 && previous > 0) window.requestAnimationFrame(step);
  }
  window.requestAnimationFrame(step);
  return true;
}
