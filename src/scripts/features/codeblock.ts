/** 代码块工具栏：复制、行号、换行、折叠与顶层全屏查看。 */

import { markElementBound, queryAll, syncBodyScrollLock } from '../core/dom';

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
    button.title = active ? '退出全屏' : title;
    button.setAttribute('aria-label', button.title);
    syncFoldState(block);
    syncBodyScrollLock();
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

  try {
    await navigator.clipboard.writeText(text);
    const originalTitle = button.getAttribute('title') || '复制代码';
    button.classList.add('is-active');
    button.setAttribute('title', '已复制');
    window.setTimeout(() => {
      button.classList.remove('is-active');
      button.setAttribute('title', originalTitle);
    }, 1500);
  } catch {
    // 剪贴板权限受限时静默忽略
  }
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
    return;
  }

  if (action === 'wrap') {
    const wrapped = block.classList.toggle('wrap-lines');
    button.classList.toggle('is-active', wrapped);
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
