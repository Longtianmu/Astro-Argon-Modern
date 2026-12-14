/** 代码块工具栏：复制、行号、换行、折叠与顶层全屏查看。 */

import { t } from '../../utils/i18n.ts';
import { layoutBreakpoints } from '../../utils/viewport.js';
import { markElementBound, queryAll } from '../core/dom';

type CopyFeedback = { originalTitle: string; timer?: number };
const copyFeedback = new WeakMap<HTMLButtonElement, CopyFeedback>();
let narrowScreen: MediaQueryList | undefined;

function setWrap(block: HTMLElement, wrapped: boolean): void {
  block.classList.toggle('wrap-lines', wrapped);
  const button = block.querySelector('[data-code-action="wrap"]');
  button?.classList.toggle('is-active', wrapped);
  button?.setAttribute('aria-pressed', String(wrapped));
}

/** 只监听一次断点变化，页面切换后按当前文档查找尚未手动切换的代码块。 */
function initMobileWrap(block: HTMLElement): void {
  if (!narrowScreen) {
    narrowScreen = window.matchMedia(`(width < ${layoutBreakpoints.tablet}px)`);
    narrowScreen.addEventListener('change', ({ matches }) => {
      for (const current of queryAll('.argon-codeblock[data-wrap-mobile]')) setWrap(current, matches);
    });
  }
  setWrap(block, narrowScreen.matches);
}

/** 全屏时即使原先折叠，代码仍然可见。 */
function syncFoldState(block: HTMLElement): void {
  const expanded = !block.classList.contains('is-folded') || block.classList.contains('is-fullscreen');
  block.querySelector('[data-code-action="fold"]')?.setAttribute('aria-expanded', String(expanded));
}

export function exitFullscreenCodeblock(): void {
  document.querySelector<HTMLDialogElement>('dialog.argon-code-dialog[open]')?.close();
}

/** 原位包裹代码块，借助模态对话框进入顶层并限制焦点。 */
function enterFullscreenCodeblock(block: HTMLElement, button: HTMLButtonElement): void {
  const dialog = document.createElement('dialog');
  const title = button.title;
  dialog.className = 'argon-code-dialog';
  dialog.setAttribute('aria-label', title);
  block.replaceWith(dialog);
  dialog.append(block);

  function setFullscreen(active: boolean): void {
    block.classList.toggle('is-fullscreen', active);
    button.classList.toggle('is-active', active);
    button.title = active ? t('退出全屏') : title;
    button.setAttribute('aria-label', button.title);
    syncFoldState(block);
  }

  dialog.addEventListener('close', () => {
    if (!dialog.isConnected) return;
    dialog.replaceWith(block);
    setFullscreen(false);
    button.focus({ preventScroll: true });
  }, { once: true });

  setFullscreen(true);
  button.autofocus = true;
  dialog.showModal();
  button.autofocus = false;
}

async function copyCodeContent(block: HTMLElement, button: HTMLButtonElement): Promise<void> {
  const codeEl = block.querySelector('pre code') ?? block.querySelector('pre');
  const text = codeEl?.textContent ?? '';
  if (!text) return;

  const previous = copyFeedback.get(button);
  if (previous?.timer !== undefined) window.clearTimeout(previous.timer);
  const request: CopyFeedback = { originalTitle: previous?.originalTitle ?? (button.title || t('复制代码')) };
  copyFeedback.set(button, request);
  const status = block.querySelector('.argon-code-feedback');
  if (status) status.textContent = '';
  button.classList.remove('is-active');
  button.title = request.originalTitle;

  let copied = false;
  try {
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch {
    // 无剪贴板权限时也在当前代码块中提示。
  }
  // 多次点击的剪贴板请求可能乱序完成。
  if (copyFeedback.get(button) !== request) return;
  const message = copied ? t('已复制') : t('复制失败');
  if (copied) button.classList.add('is-active');
  if (status) status.textContent = message;
  button.title = message;
  request.timer = window.setTimeout(() => {
    button.classList.remove('is-active');
    if (status) status.textContent = '';
    button.title = request.originalTitle;
    copyFeedback.delete(button);
  }, 1500);
}

function handleCodeAction(
  block: HTMLElement,
  button: HTMLButtonElement,
  action: string,
): void {
  if (action === 'copy') {
    void copyCodeContent(block, button);
    return;
  }

  if (action === 'linenos') {
    const hidden = block.classList.toggle('hide-line-numbers');
    button.classList.toggle('is-active', !hidden);
    button.setAttribute('aria-pressed', String(!hidden));
    return;
  }

  if (action === 'wrap') {
    delete block.dataset.wrapMobile;
    setWrap(block, !block.classList.contains('wrap-lines'));
    return;
  }

  if (action === 'fold') {
    const folded = block.classList.toggle('is-folded');
    button.classList.toggle('is-active', folded);
    syncFoldState(block);
    return;
  }

  if (action === 'fullscreen') {
    if (block.classList.contains('is-fullscreen')) {
      exitFullscreenCodeblock();
    } else {
      enterFullscreenCodeblock(block, button);
    }
  }
}

export function initCodeblocks(): void {
  const blocks = queryAll<HTMLElement>('.argon-codeblock');
  let nextId = 1;
  for (const block of blocks) {
    if (!markElementBound(block)) continue;
    if (block.dataset.wrapMobile !== undefined) initMobileWrap(block);

    // 先建立读屏提示区，复制完成后再更新文字，让辅助技术能感知状态变化。
    const header = block.querySelector('.argon-code-header-left');
    if (header) {
      const status = document.createElement('span');
      status.className = 'argon-code-feedback';
      status.setAttribute('role', 'status');
      header.append(status);
    }

    const pre = block.querySelector('pre');
    const fold = block.querySelector('[data-code-action="fold"]');
    if (pre && fold) {
      if (!pre.id) {
        while (document.getElementById('argon-code-' + nextId)) nextId++;
        pre.id = 'argon-code-' + nextId++;
      }
      fold.setAttribute('aria-controls', pre.id);
      syncFoldState(block);
    }

    block.addEventListener('click', (event) => {
      const target = event.target as HTMLElement | null;
      const button = target?.closest<HTMLButtonElement>('[data-code-action]');
      if (!button) return;

      const action = button.getAttribute('data-code-action');
      if (action) {
        handleCodeAction(block, button, action);
      }
    });
  }
}
