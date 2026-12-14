/** 脚注悬停与触屏预览浮层，由正文链接模块统一处理跳转。 */
import { t } from '../../utils/i18n.ts';
import { decodeSegment } from '@/utils/url';

// 只重建行内格式和可访问的链接，不把脚注的 ID、事件、隐藏内容或媒体带进浮层。
function previewContent(source: Element) {
  const fragment = document.createDocumentFragment();
  function append(node: Node, parent: ParentNode) {
    if (node.nodeType === Node.TEXT_NODE) {
      parent.append(node.textContent ?? '');
      return;
    }
    if (!(node instanceof HTMLElement) || node.matches(
      'argon-hidden, [hidden], [aria-hidden="true"], [data-argon-ignore], [data-pagefind-ignore], ' +
      '.argon-ref-back, [data-footnote-backref], script, style, template, iframe, button, audio, video, object',
    )) return;
    let inline: HTMLElement | undefined;
    if (node instanceof HTMLAnchorElement && node.hasAttribute('href') && /^(https?:|mailto:|tel:)$/.test(node.protocol)) {
      const link = document.createElement('a');
      link.href = node.getAttribute('href')!;
      if (node.target === '_blank') {
        link.target = '_blank';
        link.rel = 'noopener';
      }
      inline = link;
    } else if (node.matches('strong, em, b, i, u, del, s, code, sub, sup, mark, br')) {
      inline = document.createElement(node.localName);
    }
    if (inline) parent.append(inline);
    for (const child of node.childNodes) append(child, inline ?? parent);
    if (node.matches('p, li, div, blockquote')) parent.append(' ');
  }
  for (const child of source.childNodes) append(child, fragment);
  return fragment;
}

export function initFootnotes(article: HTMLElement, references: HTMLAnchorElement[]) {
  const box = document.createElement('aside');
  box.className = 'argon-card argon-thin-scrollbar';
  box.id = 'argon-note-preview';
  box.setAttribute('aria-label', t('脚注预览'));
  box.hidden = true;
  const content = document.createElement('p');
  const jump = document.createElement('a');
  jump.textContent = t('跳至脚注 ↓');
  jump.className = 'argon-accent-text';
  box.append(content, jump);
  document.body.append(box);

  let current: HTMLAnchorElement | undefined;
  let description: string | null = null;
  let showTimer: number | undefined;
  let hideTimer: number | undefined;
  let touch = false;
  function close() {
    window.clearTimeout(showTimer);
    window.clearTimeout(hideTimer);
    if (description) current?.setAttribute('aria-describedby', description);
    else current?.removeAttribute('aria-describedby');
    current = undefined;
    box.hidden = true;
  }
  function open(link: HTMLAnchorElement) {
    const target = document.getElementById(decodeSegment(link.hash.slice(1)));
    if (!target || !article.contains(target) || target.closest('argon-hidden, [hidden]')) return false;
    const fragment = previewContent(target.querySelector('.argon-reference-text') ?? target);
    if (!fragment.textContent?.trim()) return false;
    close();
    current = link;
    description = link.getAttribute('aria-describedby');
    link.setAttribute('aria-describedby', box.id);
    content.replaceChildren(fragment);
    jump.href = link.hash;
    box.hidden = false;
    box.scrollTop = 0;
    const rect = link.getBoundingClientRect();
    const x = rect.left + (rect.width - box.offsetWidth) / 2;
    const above = rect.top - box.offsetHeight - 9;
    const y = above >= 10 ? above : rect.bottom + 9;
    box.style.left = Math.min(innerWidth - box.offsetWidth - 10, Math.max(10, x)) + 'px';
    box.style.top = Math.max(10, Math.min(y, innerHeight - box.offsetHeight - 10)) + 'px';
    return true;
  }
  const cancelClose = () => window.clearTimeout(hideTimer);
  const delayClose = () => {
    window.clearTimeout(showTimer);
    cancelClose();
    hideTimer = window.setTimeout(close, 250);
  };

  for (const link of references) {
    link.addEventListener('pointerenter', (event) => {
      touch = event.pointerType === 'touch';
      cancelClose();
      window.clearTimeout(showTimer);
      if (!touch && current !== link) showTimer = window.setTimeout(() => open(link), 100);
    });
    link.addEventListener('pointerdown', (event) => { touch = event.pointerType === 'touch'; });
    link.addEventListener('pointerleave', () => { if (!touch) delayClose(); });
    link.addEventListener('focus', () => { if (link.matches(':focus-visible')) open(link); });
    link.addEventListener('blur', () => { if (!touch) delayClose(); });
    link.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab' || event.shiftKey || current !== link) return;
      event.preventDefault();
      box.querySelector('a')?.focus({ preventScroll: true });
    });
  }
  box.addEventListener('pointerenter', cancelClose);
  box.addEventListener('pointerleave', () => { if (!touch) delayClose(); });
  box.addEventListener('focusin', cancelClose);
  box.addEventListener('focusout', delayClose);
  box.addEventListener('keydown', (event) => {
    if (event.key === 'Tab' && event.shiftKey && event.target === box.querySelector('a')) {
      event.preventDefault();
      current?.focus({ preventScroll: true });
    }
  });
  const controller = new AbortController();
  const { signal } = controller;
  document.addEventListener('pointerdown', (event) => {
    const node = event.target as Node;
    if (!box.contains(node) && !current?.contains(node)) close();
  }, { signal });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (box.contains(document.activeElement)) current?.focus({ preventScroll: true });
    close();
  }, { signal });
  window.addEventListener('scroll', close, { signal, passive: true });
  window.addEventListener('resize', close, { signal });
  document.addEventListener('astro:before-swap', () => {
    controller.abort();
    close();
  }, { once: true });
  return {
    jump, close,
    showOnTouch(link: HTMLAnchorElement, event: MouseEvent) {
      return touch && event.detail > 0 && current !== link && references.includes(link) && open(link);
    },
  };
}
