/** 阅读进度悬浮徽章与回到顶部按钮控制。 */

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

/** 脚注和回顶使用原版的 easeOutExpo。新跳转、用户滚动或页面切换均中止上一段动画。 */
export function scrollToReadingPosition(top: number, duration: number): void {
  if (animation !== undefined) window.cancelAnimationFrame(animation);
  animation = undefined;
  const startY = window.scrollY;
  const end = Math.max(0, Math.min(top, document.documentElement.scrollHeight - window.innerHeight));
  if (startY === end || document.documentElement.dataset.scroll === 'instant' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.scrollTo({ top: end, behavior: 'instant' });
    return;
  }
  const page = document.body;
  const start = performance.now();
  let previous = startY;
  function step() {
    animation = undefined;
    if (document.body !== page || window.scrollY !== previous) return;
    const elapsed = (performance.now() - start) / duration;
    const top = elapsed >= 1 ? end : end + (startY - end) * 2 ** (-10 * elapsed);
    window.scrollTo({ top, behavior: 'instant' });
    previous = window.scrollY;
    if (elapsed < 1 && previous !== end) animation = window.requestAnimationFrame(step);
  }
  animation = window.requestAnimationFrame(step);
}

let animation: number | undefined;

export function handleBackToTopClick(target: HTMLElement): boolean {
  if (!target.closest('#fabtn_back_to_top')) return false;
  scrollToReadingPosition(0, 800);
  return true;
}
