/**
 * 文章代码块交互控制模块：支持复制代码、切换行号、自动换行、折叠与脱离层叠上下文的全屏查看。
 */

import { markElementBound, queryAll, syncBodyScrollLock } from '../core/dom';

let fullscreenBlock: HTMLElement | null = null;
let fullscreenPlaceholder: Comment | null = null;

/** 全屏时即使原先折叠，代码仍然可见。 */
function syncFoldState(block: HTMLElement): void {
  const expanded = !block.classList.contains('is-folded') || block.classList.contains('is-fullscreen');
  block.querySelector('[data-code-action="fold"]')?.setAttribute('aria-expanded', String(expanded));
}

/** 退出当前处于全屏状态的代码块并精准归还至原 DOM 占位处 */
export function exitFullscreenCodeblock(): void {
  const activeBlock =
    fullscreenBlock ?? document.querySelector<HTMLElement>('.argon-codeblock.is-fullscreen');
  if (!activeBlock) return;

  activeBlock.classList.remove('is-fullscreen');
  syncFoldState(activeBlock);
  activeBlock
    .querySelector<HTMLButtonElement>('[data-code-action="fullscreen"]')
    ?.classList.remove('is-active');

  if (fullscreenPlaceholder?.isConnected) {
    fullscreenPlaceholder.replaceWith(activeBlock);
  } else if (fullscreenBlock && activeBlock.parentNode === document.body) {
    // 原文章已卸载，避免全屏副本留在新页面底部。
    activeBlock.remove();
  }
  fullscreenPlaceholder?.remove();

  fullscreenBlock = null;
  fullscreenPlaceholder = null;
  syncBodyScrollLock();
}

/** 将代码块提升至 document.body 顶层全屏展示，避免受父级层叠上下文或 backdrop-filter 约束 */
function enterFullscreenCodeblock(block: HTMLElement): void {
  exitFullscreenCodeblock();

  const placeholder = document.createComment('argon-codeblock-placeholder');
  block.parentNode?.insertBefore(placeholder, block);
  document.body.appendChild(block);

  block.classList.add('is-fullscreen');
  syncFoldState(block);
  block
    .querySelector<HTMLButtonElement>('[data-code-action="fullscreen"]')
    ?.classList.add('is-active');

  fullscreenBlock = block;
  fullscreenPlaceholder = placeholder;
  syncBodyScrollLock();
}

/** 复制代码块纯文本内容并在按钮上展示短暂激活反馈 */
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

/** 根据按钮动作标识更新对应代码块状态 */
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
      enterFullscreenCodeblock(block);
    }
  }
}

/** 初始化页面内所有 `.argon-codeblock` 代码块的工具栏交互 */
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
