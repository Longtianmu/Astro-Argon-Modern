/** 按打开时的可见顺序建立相册，折叠区、其他标签页和未揭开的剧透不进入预览。 */
import { byId, markElementBound, queryAll } from '../core/dom';

export function initImageViewer(): void {
  const dialog = byId<HTMLDialogElement>('argon-image-viewer');
  if (!dialog || !markElementBound(dialog)) return;
  const stage = dialog.querySelector<HTMLElement>('.viewer-stage')!;
  const preview = stage.querySelector('img')!;
  const strip = dialog.querySelector<HTMLElement>('[data-thumbnails]')!;
  const counter = dialog.querySelector<HTMLElement>('[data-counter]')!;
  const caption = dialog.querySelector<HTMLElement>('[data-caption]')!;
  const control = (action: string) => dialog.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)!;
  const images = queryAll<HTMLImageElement>('#argon-article-body .post-content img').filter((image) =>
    !image.closest('a, button, summary, [role="button"], [data-no-preview], .argon-friend-avatar'));
  let gallery: HTMLImageElement[] = [];
  let index = 0;
  let scale = 1;
  let x = 0;
  let y = 0;
  let ownsFullscreen = false;
  let drag: { id: number; x: number; y: number; left: number; top: number } | undefined;

  const clamp = (offset: number, limit: number) => Math.max(-limit, Math.min(offset, limit));
  function paint() {
    x = clamp(x, Math.max(0, (preview.offsetWidth * scale - stage.clientWidth) / 2));
    y = clamp(y, Math.max(0, (preview.offsetHeight * scale - stage.clientHeight) / 2));
    preview.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    stage.toggleAttribute('data-zoomed', scale > 1);
    control('reset').textContent = Math.round(scale * 100) + '%';
  }

  function zoom(value: number, focusX = 0, focusY = 0) {
    const next = Math.max(1, Math.min(8, value));
    x = focusX + (x - focusX) * next / scale;
    y = focusY + (y - focusY) * next / scale;
    scale = next;
    paint();
  }

  function show(position: number) {
    drag = undefined;
    index = (position + gallery.length) % gallery.length;
    const image = gallery[index];
    preview.src = image.dataset.fullUrl || image.currentSrc || image.src;
    preview.alt = image.alt;
    caption.textContent = image.closest('figure')?.querySelector('figcaption')?.textContent || image.alt;
    counter.textContent = (index + 1) + ' / ' + gallery.length;
    strip.querySelector('[aria-current]')?.removeAttribute('aria-current');
    const thumb = strip.children[index];
    thumb?.setAttribute('aria-current', 'true');
    thumb?.scrollIntoView({ block: 'nearest', inline: 'center' });
    zoom(1);
  }

  function open(image: HTMLImageElement) {
    gallery = images.filter((item) => item === image || (item.getClientRects().length &&
      !item.closest('[hidden], details:not([open]), argon-collapse[data-open="false"], argon-hidden:not([data-revealed="true"])')));
    const single = gallery.length < 2;
    control('prev').hidden = control('next').hidden = single;
    control('fullscreen').hidden = !document.fullscreenEnabled;
    if (!single) gallery.forEach((item, position) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', '查看第 ' + (position + 1) + ' 张');
      const thumb = new Image();
      thumb.alt = '';
      thumb.loading = 'lazy';
      thumb.src = item.currentSrc || item.src;
      button.append(thumb);
      button.addEventListener('click', () => show(position));
      strip.append(button);
    });
    dialog!.showModal();
    show(gallery.indexOf(image));
  }

  async function fullscreen() {
    if (!document.fullscreenEnabled) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else {
        await document.documentElement.requestFullscreen();
        ownsFullscreen = true;
        if (!dialog!.open) await document.exitFullscreen();
      }
    } catch {
      // 嵌入页可能被宿主禁止进入全屏。
      control('fullscreen').hidden = true;
    }
  }

  const actions: Record<string, () => void> = {
    prev: () => show(index - 1), next: () => show(index + 1),
    in: () => zoom(scale * 1.5), out: () => zoom(scale / 1.5), reset: () => zoom(1),
    close: () => dialog.close(), fullscreen,
  };
  for (const [key, action] of Object.entries(actions)) control(key).addEventListener('click', action);
  dialog.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const keys: Record<string, string> = {
      ArrowLeft: 'prev', ArrowRight: 'next', '+': 'in', '=': 'in', '-': 'out', '0': 'reset', f: 'fullscreen',
    };
    const action = actions[keys[event.key]];
    if (action) {
      event.preventDefault();
      action();
    }
  });
  stage.addEventListener('wheel', (event) => {
    event.preventDefault();
    const box = stage.getBoundingClientRect();
    zoom(scale * (event.deltaY < 0 ? 1.2 : 1 / 1.2),
      event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2);
  }, { passive: false });
  stage.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    stage.setPointerCapture(event.pointerId);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: x, top: y };
  });
  stage.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id || scale === 1) return;
    x = drag.left + event.clientX - drag.x;
    y = drag.top + event.clientY - drag.y;
    paint();
  });
  stage.addEventListener('lostpointercapture', () => { drag = undefined; });
  stage.addEventListener('pointerup', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag = undefined;
    if (scale === 1 && Math.abs(dx) > Math.max(40, Math.abs(dy))) show(index + (dx > 0 ? -1 : 1));
    else if (Math.hypot(dx, dy) < 6) {
      if (scale > 1) zoom(1);
      else dialog.close();
    }
  });
  preview.addEventListener('load', paint);
  const observer = new ResizeObserver(paint);
  observer.observe(stage);
  const cleanup = () => {
    if (ownsFullscreen && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    ownsFullscreen = false;
    strip.replaceChildren();
    preview.removeAttribute('src');
    gallery = [];
  };
  dialog.addEventListener('close', () => { if (!dialog.open) cleanup(); });
  document.addEventListener('astro:before-swap', () => {
    observer.disconnect();
    if (dialog.open) cleanup();
  }, { once: true });

  for (const image of images) {
    image.tabIndex = 0;
    image.setAttribute('role', 'button');
    image.setAttribute('aria-haspopup', 'dialog');
    image.setAttribute('aria-label', image.alt ? '查看大图：' + image.alt : '查看大图');
    image.addEventListener('click', () => open(image));
    image.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      open(image);
    });
  }
}
