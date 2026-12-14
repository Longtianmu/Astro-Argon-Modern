/** 只平滑页面纵向滚轮，保留触摸板缩放、横向滚动和组件自身的滚动行为。 */
export function initWheelScroll() {
  const mode = document.documentElement.dataset.scroll;
  if (mode !== 'ease' && mode !== 'pulse') return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  let previous = 0;
  let target = 0;
  const locked = () => getComputedStyle(document.documentElement).overflowY === 'hidden';
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };
  function wheel(event: WheelEvent) {
    if (!event.cancelable || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey ||
      reduced.matches || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
      locked()) return stop();
    for (const el of event.composedPath()) {
      if (el === document.body) break;
      if (!(el instanceof HTMLElement)) continue;
      if (el.matches('dialog, input, select, textarea, [contenteditable]')) return stop();
      const style = getComputedStyle(el);
      if (style.overscrollBehaviorY === 'contain' ||
        (el.scrollHeight > el.clientHeight && /auto|scroll/.test(style.overflowY))) return stop();
    }
    const unit = event.deltaMode === 2 ? innerHeight : event.deltaMode === 1 ? 16 : 1;
    const delta = event.deltaY * unit;
    const from = window.scrollY;
    if (!frame || previous !== from || (target - from) * delta < 0) target = from;
    const max = document.documentElement.scrollHeight - innerHeight;
    target = Math.max(0, Math.min(max, target + delta));
    stop();
    if (target === from) return;
    event.preventDefault();
    const start = performance.now();
    previous = from;
    const step = (now: number) => {
      frame = 0;
      if (previous !== window.scrollY || reduced.matches || locked()) return;
      const t = Math.min(1, Math.max(0, (now - start) / (mode === 'pulse' ? 360 : 220)));
      const progress = mode === 'pulse' ? 1 - (1 + 7 * t) * Math.exp(-7 * t) : 1 - (1 - t) ** 3;
      window.scrollTo({ top: t === 1 ? target : from + (target - from) * progress, behavior: 'instant' });
      previous = window.scrollY;
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }
  window.addEventListener('wheel', wheel, { passive: false });
  window.addEventListener('pointerdown', stop);
  window.addEventListener('keydown', stop);
  document.addEventListener('astro:before-preparation', stop);
  window.addEventListener('pagehide', stop);
}
