let observer: IntersectionObserver | undefined;
export function destroyReading() {
  observer?.disconnect();
  observer = undefined;
}

export function initReading() {
  const article = document.querySelector<HTMLElement>('.post-content.argon-prose');
  if (!article) return;
  const { lazyThreshold, lazyEffect, lazyPlaceholder } = document.documentElement.dataset;
  const images = article.querySelectorAll<HTMLImageElement>('img[loading="lazy"]:not([data-no-preview])');
  if (!images.length) return;
  // 保留原生 loading 和 src。浏览器可以更早预取，无脚本或观察器不可用时仍能加载。
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver((entries, current) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const image = entry.target as HTMLImageElement;
        current.unobserve(image);
        if (!image.complete) image.loading = 'eager';
      }
    }, { rootMargin: (Number(lazyThreshold) || 0) + 'px 0px' });
  }
  for (const image of images) {
    if (image.complete) continue;
    image.dataset.placeholder = lazyPlaceholder;
    const done = () => {
      observer?.unobserve(image);
      delete image.dataset.placeholder;
      if (image.naturalWidth > 0) {
        if (lazyEffect === 'fade') image.classList.add('argon-image-loaded');
        if (lazyEffect === 'slideDown') image.classList.add('argon-image-slide');
      }
      image.removeEventListener('load', done);
      image.removeEventListener('error', done);
    };
    image.addEventListener('load', done);
    image.addEventListener('error', done);
    observer?.observe(image);
  }
}
