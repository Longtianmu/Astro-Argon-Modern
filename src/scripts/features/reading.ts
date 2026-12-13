/** 中西文间距只改变读者看到的正文，不改变 Markdown 源、URL、代码或检索内容。 */
export function spaceCjk(text: string) {
  return text
    .replace(/([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])(?=[\p{Script=Latin}0-9])/gu, '$1 ')
    .replace(/([\p{Script=Latin}0-9])(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}])/gu, '$1 ');
}

function spaceArticle(article: HTMLElement) {
  const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT);
  let previous: Text | undefined;
  const blocks = 'p,li,td,th,div,h1,h2,h3,h4,h5,h6,blockquote,figcaption';
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const parent = node.parentElement!;
    if (parent.closest('pre,code,kbd,samp,script,style,svg,math,textarea,button,rt,.katex,.argon-codeblock,[data-no-pangu],[contenteditable]')) {
      previous = undefined;
      continue;
    }
    if (!node.data) continue;
    node.data = spaceCjk(node.data);
    if (previous && previous.parentElement!.closest(blocks) === parent.closest(blocks) &&
      !parent.previousElementSibling?.matches('br') && node.previousSibling?.nodeName !== 'BR') {
      const boundary = previous.data.slice(-1) + node.data[0];
      if (spaceCjk(boundary) !== boundary) node.before(' ');
    }
    previous = node;
  }
}

let observer: IntersectionObserver | undefined;
export function destroyReading() {
  observer?.disconnect();
  observer = undefined;
}

export function initReading() {
  const article = document.querySelector<HTMLElement>('.post-content.argon-prose');
  if (!article) return;
  const { pangu, lazyThreshold, lazyEffect, lazyPlaceholder } = document.documentElement.dataset;
  if (pangu === 'true') spaceArticle(article);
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
