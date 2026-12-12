/** Argon 先打出标题，再显示副标题。多条副标题依次轮播。 */
import type Typed from 'typed.js';

let titleTyping: Typed | undefined;
let subtitleTyping: Typed | undefined;

export function destroyBannerTyping(): void {
  titleTyping?.destroy();
  subtitleTyping?.destroy();
  titleTyping = subtitleTyping = undefined;
}

export async function initBannerTyping(): Promise<void> {
  const title = document.querySelector<HTMLElement>('#banner [data-typed-title]');
  if (!title || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const { default: Typed } = await import('typed.js');
  if (!title.isConnected) return;
  const subtitle = document.querySelector<HTMLElement>('#banner [data-typed-strings]');
  title.textContent = '';
  if (subtitle) subtitle.textContent = '';

  const typing = {
    contentType: 'text',
    typeSpeed: 80,
    cursorChar: '',
    autoInsertCss: false,
  } as const;

  titleTyping = new Typed(title, {
    ...typing,
    strings: [title.dataset.typedTitle!],
    onComplete(instance) {
      instance.cursor.hidden = true;
      if (!subtitle) return;
      const strings: string[] = JSON.parse(subtitle.dataset.typedStrings!);
      subtitleTyping = new Typed(subtitle, {
        ...typing,
        strings,
        backSpeed: 30,
        backDelay: 2200,
        loop: strings.length > 1,
        onComplete(instance) {
          if (strings.length === 1) instance.cursor.hidden = true;
        },
      });
    },
  });
}
