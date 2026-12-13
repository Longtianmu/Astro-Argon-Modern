/** 顶部进度条和右上角加载圈共用一次导航的生命周期，不参与正文布局。 */
import { byId } from '../core/dom';

/** 可选的进入文章动画只在当前列表收到真实导航时播放，不等待动画才换页。 */
function animateEntry(source: Element | undefined, signal: AbortSignal) {
  const card = source?.closest('.post-title a, .list-cover')?.closest<HTMLElement>('[data-post-card]');
  const list = card?.closest<HTMLElement>('[data-entry-animation]');
  if (!card || !list || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const rect = card.getBoundingClientRect();
  const origin = list.getBoundingClientRect();
  const dots = document.createElement('div');
  dots.className = 'entry-loading';
  dots.setAttribute('aria-hidden', 'true');
  for (let i = 8; i > 0; i--) {
    const dot = document.createElement('span');
    dot.style.animationDelay = i / 10 + 's';
    dots.append(dot);
  }
  const inset = list.hasAttribute('data-columns') ? 10 : 0;
  card.style.setProperty('--entry-x', origin.left + inset - rect.left + 'px');
  card.style.setProperty('--entry-width', origin.width - 2 * inset + 'px');
  card.style.setProperty('--entry-y', origin.top - rect.top + 'px');
  card.setAttribute('aria-busy', 'true');
  card.append(dots);
  list.setAttribute('data-entering', '');

  const start = performance.now();
  const initial = window.scrollY;
  let previous = initial;
  let frame = 0;
  const step = (time: number) => {
    if (window.scrollY !== previous || !list.isConnected) return;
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
    list.removeAttribute('data-entering');
    dots.remove();
    if (list.isConnected && window.scrollY === previous) {
      window.scrollTo({ top: initial, behavior: 'instant' });
    }
  };
  signal.addEventListener('abort', clear, { once: true });
  document.addEventListener('astro:before-swap', rememberListPosition, { once: true });
  document.addEventListener('astro:after-swap', clear, { once: true });
  window.addEventListener('pagehide', clear, { once: true });
  return clear;
}

export function initNavigationProgress(): void {
  const indicator = byId('argon-top-progress');
  if (!indicator) return;

  let current: AbortSignal | undefined;
  let timer: number | undefined;
  const reset = () => {
    window.clearTimeout(timer);
    current?.removeEventListener('abort', reset);
    current = undefined;
    delete indicator.dataset.state;
  };

  window.addEventListener('pagehide', reset);
  document.addEventListener('astro:before-preparation', (event) => {
    const { loader, signal } = event;
    // Astro 只在导航未被取消时调用 loader，同页锚点和预取不会触发指示器。
    event.loader = async () => {
      if (signal.aborted) return;
      reset();
      current = signal;
      signal.addEventListener('abort', reset, { once: true });
      indicator.dataset.state = 'loading';
      timer = window.setTimeout(() => { indicator.dataset.state = 'waiting'; }, 200);

      const cancelEntry = event.navigationType === 'push' ? animateEntry(event.sourceElement, signal) : undefined;
      let loaded = false;
      try {
        await loader();
        loaded = !event.defaultPrevented;
      } finally {
        if (!loaded && !signal.aborted) cancelEntry?.();
        // 旧请求可能晚于下次点击才返回，不能清掉新请求的加载状态。
        if (current === signal) {
          reset();
          if (loaded) {
            indicator.dataset.state = 'done';
            timer = window.setTimeout(reset, 400);
          }
        }
      }
    };
  });
}
