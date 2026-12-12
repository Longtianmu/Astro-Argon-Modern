/** 仅增强正文中独立的图片，保留已有链接和短代码的键盘与点击行为。 */
import { byId, markElementBound, queryAll } from '../core/dom';

export function initImageViewer(): void {
  const dialog = byId<HTMLDialogElement>('argon-image-viewer');
  const preview = dialog?.querySelector('img');
  if (!dialog || !preview || !markElementBound(dialog)) return;

  dialog.addEventListener('click', (event) => {
    if (event.target === dialog || event.target === preview) dialog.close();
  });
  dialog.addEventListener('close', async () => {
    await Promise.allSettled(dialog.getAnimations().map((animation) => animation.finished));
    if (!dialog.open) preview.removeAttribute('src');
  });

  for (const image of queryAll<HTMLImageElement>('#argon-article-body .post-content img')) {
    if (image.closest('a, button, summary, [role="button"]')) continue;
    if (image.matches('[data-no-preview], .argon-friend-avatar')) continue;

    const open = () => {
      preview.src = image.dataset.fullUrl || image.currentSrc || image.src;
      preview.alt = image.alt;
      dialog.showModal();
    };
    image.tabIndex = 0;
    image.setAttribute('role', 'button');
    image.setAttribute('aria-haspopup', 'dialog');
    image.setAttribute('aria-label', image.alt ? '查看大图，' + image.alt : '查看大图');
    image.addEventListener('click', open);
    image.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        open();
      }
    });
  }
}
