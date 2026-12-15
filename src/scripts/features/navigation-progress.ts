/** 顶部进度条和右上角加载圈共用一次导航的生命周期，不参与正文布局。 */

export function initNavigationProgress(): void {
  // 此元素随 ClientRouter 保留，404 直达也能独立运行。
  const indicator = document.getElementById('argon-top-progress');
  if (!indicator || indicator.dataset.bound) return;
  indicator.dataset.bound = 'true';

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

      let loaded = false;
      try {
        await loader();
        loaded = !event.defaultPrevented;
      } finally {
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
