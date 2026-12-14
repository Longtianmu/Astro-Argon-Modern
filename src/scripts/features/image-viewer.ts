/** 按打开时的可见顺序建立相册，折叠区、其他标签页和未揭开的剧透不进入预览。 */
import { inClosedSection } from './article-visibility';
import { t } from '../../utils/i18n.ts';
import { byId, markElementBound, queryAll } from '../core/dom';

export function initImageViewer(): void {
  const dialog = byId<HTMLDialogElement>('argon-image-viewer');
  if (!dialog || !markElementBound(dialog)) return;
  const stage = dialog.querySelector<HTMLElement>('.viewer-stage')!;
  const preview = stage.querySelector('img')!;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const singleZoom = dialog.dataset.mode === 'zoom';
  const duration = singleZoom ? Number(dialog.dataset.duration) : 366;
  const easing = !singleZoom ? 'ease' : dialog.dataset.easing === 'argon'
    ? 'cubic-bezier(.4,0,0,1)' : dialog.dataset.easing;
  const idleMs = Number(dialog.dataset.idle) * 1000;
  let idleTimer = 0;
  function wake(mouse = false) {
    window.clearTimeout(idleTimer);
    dialog!.removeAttribute('data-controls-hidden');
    if (!mouse || !idleMs || !dialog!.open) return;
    idleTimer = window.setTimeout(() => {
      if (pointers.size || !strip.hidden || dialog!.matches(':hover') && dialog!.querySelector('button:hover')) return;
      dialog!.setAttribute('data-controls-hidden', '');
      dialog!.focus({ preventScroll: true });
    }, idleMs);
  }
  dialog.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') wake(true); });
  dialog.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') wake(true);
    else window.clearTimeout(idleTimer);
  });

  let lastWheel = -Infinity;
  let lastTap = -Infinity;
  let transition: Animation | undefined;
  let outgoing: HTMLImageElement | undefined;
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
  const pointers = new Map<number, PointerEvent>();
  let drag: { onImage: boolean; x: number; y: number; left: number; top: number; axis?: 'x' | 'y' } | undefined;
  let pinch: { distance: number; cx: number; cy: number; scale: number; x: number; y: number } | undefined;
  let swipeX = 0;
  let swipeY = 0;

  const clamp = (offset: number, limit: number) => Math.max(-limit, Math.min(offset, limit));
  function paint() {
    x = clamp(x, Math.max(0, (preview.offsetWidth * scale - stage.clientWidth) / 2));
    y = clamp(y, Math.max(0, (preview.offsetHeight * scale - stage.clientHeight) / 2));
    preview.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    if (scale === 1 && (document.activeElement === control('out') || document.activeElement === control('reset'))) {
      control('in').focus({ preventScroll: true });
    }
    stage.toggleAttribute('data-zoomed', scale > 1);
    control('reset').textContent = Math.round(scale * 100) + '%';
  }

  function stopTransition() {
    transition?.cancel();
    transition = undefined;
    outgoing?.remove();
    outgoing = undefined;
  }

  function originalScale() {
    return Math.max(1, preview.naturalWidth / (preview.offsetWidth || 1));
  }

  function zoom(value: number, focusX = 0, focusY = 0) {
    stopTransition();
    const next = Math.max(1, Math.min(Math.max(8, originalScale()), value));
    x = focusX + (x - focusX) * next / scale;
    y = focusY + (y - focusY) * next / scale;
    scale = next;
    paint();
  }

  // 以正文图片的实际位置为起点。当前图可能在屏幕外，此时仅淡入淡出。
  function thumbnailFrame(): Keyframe {
    const from = gallery[index].getBoundingClientRect();
    const to = preview.getBoundingClientRect();
    if (!from.width || !to.width || !to.height || from.top >= innerHeight || from.bottom <= 0) return { opacity: 0 };
    const dx = from.left + from.width / 2 - to.left - to.width / 2;
    const dy = from.top + from.height / 2 - to.top - to.height / 2;
    return { transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width}, ${from.height / to.height})` };
  }

  function show(position: number, opening = false) {
    if (dialog?.hasAttribute('data-closing') || position < 0 || position >= gallery.length || (!opening && position === index)) return;
    const offset = swipeX;
    resetGesture();
    lastTap = -Infinity;
    const direction = position > index ? 1 : -1;
    const previous = !opening && !reduced.matches && preview.naturalWidth ? preview.cloneNode() as HTMLImageElement : null;
    index = position;
    const image = gallery[index];
    zoom(1);
    if (previous) {
      outgoing = previous;
      previous.setAttribute('aria-hidden', 'true');
      stage.prepend(previous);
      previous.animate([{ translate: offset + 'px' }, { translate: -direction * (stage.clientWidth + 50) + 'px', opacity: 0 }],
        { duration, easing: 'cubic-bezier(0,0,.25,1)', fill: 'forwards' });
    }
    preview.onload = null;
    preview.alt = image.alt;
    preview.src = image.dataset.fullUrl || image.currentSrc || image.src;
    const text = image.closest('figure')?.querySelector('figcaption')?.textContent?.trim();
    caption.textContent = text || '';
    caption.hidden = !text;
    counter.textContent = (index + 1) + ' / ' + gallery.length;
    // 首尾按钮禁用、缩略图收起后焦点仍需留在对话框内，方向键和全屏键才能继续使用。
    if ((index === 0 && document.activeElement === control('prev')) ||
      (index === gallery.length - 1 && document.activeElement === control('next'))) {
      dialog?.focus({ preventScroll: true });
    }
    control('prev').disabled = index === 0;
    control('next').disabled = index === gallery.length - 1;
    strip.querySelector('[aria-current]')?.removeAttribute('aria-current');
    const thumb = strip.children[index];
    thumb?.setAttribute('aria-current', 'true');
    if (!strip.hidden) thumb?.scrollIntoView({ block: 'nearest' });
    if (reduced.matches) return;

    if (opening) {
      const enter = () => {
        if (!dialog!.open || scale !== 1 || gallery[index] !== image || dialog!.hasAttribute('data-closing')) return;
        transition = preview.animate([thumbnailFrame(), { transform: 'none', opacity: 1 }], { duration, easing });
      };
      if (preview.complete) enter();
      else preview.onload = enter;
    } else {
      transition = preview.animate([{ translate: direction * (stage.clientWidth + 50) + offset + 'px', opacity: 0 }, { translate: '0', opacity: 1 }],
        { duration, easing: 'cubic-bezier(0,0,.25,1)' });
      transition.onfinish = () => { previous?.remove(); };
    }
  }

  function toggleThumbs() {
    if (gallery.length < 2) return;
    if (strip.contains(document.activeElement)) control('thumbs').focus({ preventScroll: true });
    strip.hidden = !strip.hidden;
    control('thumbs').setAttribute('aria-expanded', String(!strip.hidden));
    if (!strip.hidden) strip.children[index]?.scrollIntoView({ block: 'nearest' });
  }

  function close(dismiss = false) {
    if (!dialog?.open || dialog.hasAttribute('data-closing')) return;
    if (reduced.matches || !gallery.length) return dialog.close();
    const from = swipeY;
    resetGesture();
    stopTransition();
    dialog.setAttribute('data-closing', '');
    const frames: Keyframe[] = dismiss
      ? [{ translate: '0 ' + from + 'px' }, { translate: '0 ' + Math.sign(from) * stage.clientHeight + 'px', opacity: 0 }]
      : [{}, scale === 1 ? thumbnailFrame() : { opacity: 0 }];
    transition = preview.animate(frames, { duration, easing, fill: 'forwards' });
    transition.onfinish = () => dialog.close();
  }

  function open(image: HTMLImageElement) {
    if (dialog!.open) return;
    gallery = singleZoom ? [image] : images.filter((item) => item === image || (item.getClientRects().length &&
      !inClosedSection(item) && !item.closest('argon-hidden:not([data-revealed="true"])')));
    const single = gallery.length < 2;
    control('prev').hidden = control('next').hidden = control('thumbs').hidden = single;
    lastWheel = -Infinity;
    control('fullscreen').hidden = !document.fullscreenEnabled;
    if (!single) gallery.forEach((item, position) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', t('查看第 {number} 张', { number: position + 1 }));
      const thumb = new Image();
      thumb.alt = '';
      thumb.loading = 'lazy';
      thumb.src = item.currentSrc || item.src;
      button.append(thumb);
      button.addEventListener('click', () => show(position));
      strip.append(button);
    });
    image.focus({ preventScroll: true });
    dialog!.showModal();
    wake(window.matchMedia('(hover:hover) and (pointer:fine)').matches);
    show(gallery.indexOf(image), true);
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
    thumbs: toggleThumbs, close, fullscreen,
  };
  for (const [key, action] of Object.entries(actions)) {
    control(key).addEventListener('click', () => {
      if (!dialog.hasAttribute('data-closing')) action();
    });
  }
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener('keydown', (event) => {
    if (dialog.hasAttribute('data-closing')) return;
    wake();
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const keys: Record<string, string> = {
      ArrowLeft: 'prev', ArrowRight: 'next', '+': 'in', '=': 'in', '-': 'out', '0': 'reset', f: 'fullscreen', g: 'thumbs',
    };
    const action = actions[keys[event.key]];
    if (action) {
      event.preventDefault();
      action();
    }
  });
  stage.addEventListener('wheel', (event) => {
    event.preventDefault();
    if (singleZoom) return close();
    const delta = event.deltaY || event.deltaX;
    if (!delta || dialog.hasAttribute('data-closing')) return;
    // 普通滚轮一次翻一张。保留触控板捏合、组合键和单图场景的缩放。
    if (gallery.length > 1 && dialog.dataset.wheel === 'navigate' && !event.ctrlKey && !event.metaKey) {
      if (performance.now() - lastWheel < 250) return;
      lastWheel = performance.now();
      show(index + Math.sign(delta));
      return;
    }
    const box = stage.getBoundingClientRect();
    zoom(scale * (delta < 0 ? 1.2 : 1 / 1.2),
      event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2);
  }, { passive: false });
  function resetGesture() {
    pointers.clear();
    drag = pinch = undefined;
    swipeX = swipeY = 0;
    preview.style.removeProperty('translate');
  }

  function contacts() {
    const [a, b] = pointers.values();
    const box = stage.getBoundingClientRect();
    return {
      distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)),
      cx: (a.clientX + b.clientX - box.left - box.right) / 2,
      cy: (a.clientY + b.clientY - box.top - box.bottom) / 2,
    };
  }

  stage.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || dialog.hasAttribute('data-closing')) return;
    stage.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, event);
    stopTransition();
    if (pointers.size === 1) {
      drag = { onImage: event.target === preview, x: event.clientX, y: event.clientY, left: x, top: y };
    } else {
      // 多指介入后，本轮所有手指抬起前都不能再触发单指轻触或翻页。
      drag = undefined;
      lastTap = -Infinity;
      swipeX = swipeY = 0;
      preview.style.removeProperty('translate');
      pinch = { ...contacts(), scale, x, y };
    }
  });
  stage.addEventListener('pointermove', (event) => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, event);
    if (pinch && pointers.size === 2) {
      const { distance, cx, cy } = contacts();
      scale = Math.max(1, Math.min(Math.max(8, originalScale()), pinch.scale * distance / pinch.distance));
      x = cx + (pinch.x - pinch.cx) * scale / pinch.scale;
      y = cy + (pinch.y - pinch.cy) * scale / pinch.scale;
      paint();
      return;
    }
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (scale > 1) {
      x = drag.left + dx;
      y = drag.top + dy;
      paint();
      return;
    }
    if (!drag.axis && Math.hypot(dx, dy) > 6) drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    const edge = dx > 0 ? index === 0 : index === gallery.length - 1;
    if (drag.axis === 'x') swipeX = dx * (edge ? .25 : 1);
    if (drag.axis === 'y') swipeY = dy;
    if (!reduced.matches) preview.style.translate = swipeX + 'px ' + swipeY + 'px';
  });

  function finish(event: PointerEvent) {
    if (!pointers.delete(event.pointerId)) return;
    if (pointers.size) {
      pinch = undefined;
      return;
    }
    const start = drag;
    const offset = preview.style.translate;
    if (event.type === 'pointerup' && start) {
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (scale === 1 && start.axis === 'y' && Math.abs(dy) > Math.min(100, stage.clientHeight * .15)) {
        return close(true);
      }
      if (scale === 1 && start.axis === 'x' && Math.abs(dx) > 40) {
        const next = index + (dx > 0 ? -1 : 1);
        if (next >= 0 && next < gallery.length) return show(next);
      }
      if (!start.axis && Math.hypot(dx, dy) < 6) {
        resetGesture();
        if (singleZoom) return close();
        const touch = event.pointerType === 'touch';
        if (touch && performance.now() - lastTap > 300) {
          lastTap = performance.now();
          if (dialog!.toggleAttribute('data-controls-hidden')) dialog!.focus({ preventScroll: true });
          return;
        }
        lastTap = -Infinity;
        wake(!touch);
        if (scale > 1) zoom(1);
        else if (start.onImage || touch) {
          const bounds = stage.getBoundingClientRect();
          zoom(dialog!.dataset.zoom === 'double' ? 2 : originalScale(),
            event.clientX - bounds.x - bounds.width / 2, event.clientY - bounds.y - bounds.height / 2);
        } else close();
        return;
      }
    }
    resetGesture();
    if (offset && !reduced.matches) {
      transition = preview.animate([{ translate: offset }, { translate: '0' }], { duration: 200, easing: 'ease-out' });
    }
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) stage.addEventListener(name, finish);
  preview.addEventListener('load', paint);
  const observer = new ResizeObserver(paint);
  observer.observe(stage);
  const cleanup = () => {
    if (ownsFullscreen && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    ownsFullscreen = false;
    stopTransition();
    preview.onload = null;
    resetGesture();
    window.clearTimeout(idleTimer);
    dialog.removeAttribute('data-closing');
    dialog.removeAttribute('data-controls-hidden');
    strip.hidden = true;
    control('thumbs').setAttribute('aria-expanded', 'false');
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
    image.setAttribute('aria-label', image.alt ? t('查看大图：{alt}', { alt: image.alt }) : t('查看大图'));
    image.addEventListener('click', () => open(image));
    image.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      open(image);
    });
  }
}
